import {db,get,put,now,uid,transaction} from './store.mjs';
import {fail,permission} from './domain.mjs';
import {assertChannel,assertCustomer} from './taophacdo.mjs';

const templates={
  created:['Tạo đơn','Shop đã tạo đơn {ma_don} cho bạn.'],
  confirmed:['Đã xác nhận','Shop đã xác nhận đơn {ma_don} của bạn.'],
  in_transit:['Bàn giao vận chuyển','Shop đã bàn giao đơn {ma_don} cho đơn vị vận chuyển.'],
  delivered:['Giao thành công','Đơn {ma_don} của bạn đã được giao thành công.'],
  delivery_failed:['Giao thất bại','Đơn {ma_don} chưa giao được. Bạn có thể nhắn lại để shop hỗ trợ.'],
  returning:['Đang hoàn','Đơn {ma_don} đang được chuyển hoàn về shop.'],
  returned:['Đã hoàn','Hàng của đơn {ma_don} đã được hoàn về shop.'],
  partially_returned:['Hoàn một phần','Shop đã ghi nhận hoàn một phần hàng của đơn {ma_don}.'],
  cancelled:['Đã hủy','Đơn {ma_don} của bạn đã được hủy.']
};

const orderStages={
  draft:'created',confirmed:'confirmed',shipping:'in_transit',fulfilling:'in_transit',
  delivered:'delivered',returning:'returning',return_pending_check:'returned',returned:'returned',
  partially_returned:'partially_returned',cancelled:'cancelled'
};

function drafts(orderId,limit){
  const prefix=encodeURIComponent(orderId)+':';
  return db.prepare(`SELECT id FROM records WHERE kind='order_status_messages' AND id>=? AND id<?
    ORDER BY rowid DESC LIMIT ?`).all(prefix,prefix+'~',limit).map(row=>get('order_status_messages',row.id));
}

export function recordOrderStatusMessage(order,previous,{shipment,previousShipment,stage}={}){
  if(!order||order.deletedAt||!order.items?.length)return;
  if(!stage){
    const orderStage=order.status!==previous?.status?orderStages[order.status]:null;
    const carrierStage=shipment?.status==='return_pending_check'?'returned':shipment?.status;
    const carrierChanged=shipment?.status!==previousShipment?.status&&
      carrierStage!=='cancelled'&&Object.hasOwn(templates,carrierStage);
    stage=orderStage==='cancelled'?orderStage:carrierChanged?carrierStage:orderStage;
  }
  if(stage==='delivered'&&order.requiresShipping===false)return;
  if(!Object.hasOwn(templates,stage)||drafts(order.id,1)[0]?.stage===stage)return;

  const recipient=get('customers',order.customerId)?.name||order.receiverName||'bạn';
  const variables={
    ten:recipient,ma_don:order.code||order.id,ma_van_don:shipment?.tracking||order.posTracking||
      (order.shipmentId&&get('shipments',order.shipmentId)?.tracking)||'Chưa có',
    tong_tien:order.total==null?'Chưa xác định':Number(order.total).toLocaleString('vi-VN')+' ₫'
  };
  const [label,body]=templates[stage];
  const text=('Chào {ten}, '+body+' Mã vận đơn: {ma_van_don}. Tổng tiền: {tong_tien}.')
    .replace(/\{(\w+)\}/g,(_,key)=>variables[key]);
  return put('order_status_messages',{id:encodeURIComponent(order.id)+':'+uid('status'),
    orderId:order.id,customerId:order.customerId,conversationId:order.conversationId||null,
    stage,label,recipient,text,state:'pending_review'});
}

export function orderStatusMessageRoute(path,method,input,user){
  const match=path.match(/^\/api\/orders\/([^/]+)\/status-messages$/);
  if(!match||!['GET','POST'].includes(method))return;
  permission(user,'orders');
  permission(user,'inbox');
  let id;
  try{id=decodeURIComponent(match[1]);}catch{fail('Mã đơn hàng không hợp lệ.');}
  const order=get('orders',id);
  if(!order||order.deletedAt)fail('Không tìm thấy đơn hàng.',404);
  assertCustomer(user,order.customerId);
  const conversation=order.conversationId&&get('conversations',order.conversationId);
  const privateChat=conversation&&!conversation.deletedAt&&!conversation.purgePending&&conversation.customerId===order.customerId&&
    conversation.kind!=='comment'&&Number(conversation.threadType)!==1;
  const connectionId=conversation?.connectionId||order.connectionId;
  if(connectionId)assertChannel(user,connectionId);
  const channel=privateChat&&get('connections',conversation.connectionId);
  const canSimulate=channel?.mode==='demo'&&(!order.connectionId||order.connectionId===channel.id);
  if(method==='GET')return {
    messages:drafts(order.id,50).filter(draft=>draft.customerId===order.customerId&&
      draft.conversationId===(order.conversationId||null)),
    channel:channel?.name||'',canSimulate
  };
  if(!canSimulate)fail('Duyệt giả lập cần hội thoại riêng trên kênh mô phỏng.',409);
  return transaction(()=>{
    const draft=drafts(order.id,1)[0];
    if(input.approved!==true||!draft||draft.id!==input.id||draft.version!==input.version||
       draft.state!=='pending_review'||draft.conversationId!==conversation.id||draft.customerId!==order.customerId){
      fail('Mở lại bản xem trước và duyệt nội dung mới nhất.',409);
    }
    const message=put('messages',{conversationId:conversation.id,orderId:order.id,
      direction:'outgoing',senderType:'staff',status:'demo',actor:user.id,text:draft.text});
    put('conversations',{...conversation,lastMessage:message.text,lastAt:message.createdAt,unread:false},conversation.version);
    return put('order_status_messages',{...draft,state:'simulated',messageId:message.id,
      approvedBy:user.id,approvedAt:now()},draft.version);
  });
}
