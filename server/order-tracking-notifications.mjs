import {all,get,put,now} from './store.mjs';
import {fail,permission,reply} from './domain.mjs';
import {assertChannel,assertCustomer} from './taophacdo.mjs';

export function trackingMessage(order,shipment){
 const payment=Number(shipment.payment);
 const shipping=payment===1?' Shop chi trả cước vận chuyển.':payment===4?' Quý khách thanh toán cước vận chuyển cho Viettel Post khi nhận hàng.':'';
 return 'Đơn hàng '+order.code+' đã được tạo thành công. Mã vận đơn Viettel Post: '+shipment.tracking+'.'+
  (shipment.cod===0?' Viettel Post không thu hộ tiền hàng.':'')+shipping;
}

export function recoverTrackingNotifications(){
 for(const job of all('tracking_notifications').filter(job=>job.state==='sending')){
  put('tracking_notifications',{...job,state:'unknown'});
 }
}

function trackingContext(user,id){
 permission(user,'orders');
 permission(user,'inbox');
 const shipment=get('shipments',id),order=shipment&&get('orders',shipment.orderId);
 if(!order||order.deletedAt)fail('Không tìm thấy đơn hàng.',404);
 assertCustomer(user,order.customerId);
 if(shipment.carrier!=='viettelpost'||!shipment.tracking||['creating','unknown','cancelled'].includes(shipment.status)||order.status==='cancelled'){
  fail('Cần mã vận đơn Viettel Post đang hoạt động để báo khách.',409);
 }
 const conversation=get('conversations',order.conversationId||'');
 if(!conversation||conversation.deletedAt||conversation.customerId!==order.customerId||conversation.kind==='comment'||Number(conversation.threadType)===1){
  fail('Đơn cần liên kết với hội thoại riêng của khách.',409);
 }
 assertChannel(user,conversation.connectionId);
 const channel=get('connections',conversation.connectionId);
 return {order,shipment,conversation,channel,review:{
  text:trackingMessage(order,shipment),recipient:get('customers',order.customerId)?.name||order.receiverName,
  channel:channel?.name||'',conversationId:conversation.id,conversationVersion:conversation.version,
  tracking:shipment.tracking
 }};
}

export async function trackingNotificationRoute(path,method,input,user,send=reply){
 const match=path.match(/^\/api\/shipping\/shipments\/([^/]+)\/customer-message$/);
 if(!match||!['GET','POST'].includes(method))return;
 const id=match[1],{order,shipment,conversation,channel,review}=trackingContext(user,id);
 const jobId='tracking:'+order.id+':'+shipment.tracking;
 const previous=get('tracking_notifications',jobId);
 const sandbox=(shipment.environment||get('shipping_accounts',shipment.accountId)?.environment)!=='production';
 const canSend=!sandbox&&channel?.mode==='api'&&channel.status==='connected';
 if(method==='GET')return {...review,state:previous?.state||'ready',canSend,blockedReason:sandbox?'Vận đơn thử nghiệm chỉ dùng để xem trước.':'Kênh chat chưa kết nối để gửi tin.'};
 if(previous&&previous.state!=='failed')fail('Tin đã gửi hoặc đang chờ đối soát trong hội thoại.',409);
 if(!canSend)fail('Vận đơn hoặc kênh chat chưa đủ điều kiện gửi tin thật.',409);
 if(input.approved!==true||input.text!==review.text||input.tracking!==review.tracking||
    input.conversationId!==conversation.id||input.conversationVersion!==conversation.version){
  fail('Mở lại bản xem trước và duyệt nội dung hiện tại trước khi gửi.',409);
 }
 const job=put('tracking_notifications',{id:jobId,orderId:order.id,conversationId:conversation.id,
  tracking:shipment.tracking,text:review.text,actor:user.id,state:'sending',startedAt:now()});
 let started=false;
 try{
  const message=await send(user,conversation.id,{text:review.text,version:conversation.version},{beforeSend:()=>{
   const latest=trackingContext(user,id);
   if(latest.review.text!==review.text||latest.conversation.id!==conversation.id||
      latest.channel?.status!=='connected'||latest.channel.mode!=='api'){
    fail('Đơn, vận đơn hoặc hội thoại đã thay đổi. Duyệt lại trước khi gửi.',409);
   }
   started=true;
  }});
  put('tracking_notifications',{...job,state:'sent',messageId:message.id,sentAt:now()});
  return {state:'sent',messageId:message.id};
 }catch(error){
  put('tracking_notifications',{...job,state:error.unknown||error.externalMessages?.length||started&&(!error.status||error.status>=500)?'unknown':'failed'});
  throw error;
 }
}
