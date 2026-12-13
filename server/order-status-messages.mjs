import {db,get,put,now,uid,transaction} from './store.mjs';
import {fail,permission,reply} from './domain.mjs';
import {assertChannel,assertCustomer} from './taophacdo.mjs';
import {assertCareConversation} from './student-care.mjs';
import {hasAccess} from './access-control.mjs';
import {providers} from './connectors.mjs';
import {communicationLock,withPlatformSend} from './communication-send-guard.mjs';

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

const disabledReason='Đã tắt tự gửi tin theo trạng thái đơn.';
const interruptedReason='Máy chủ khởi động lại khi đang gửi. Kiểm tra tin trong hội thoại.';
const enabled=()=>get('settings','general')?.orderStatusAutoSend!==false;
const supportsPrivateMessages=provider=>providers[provider]?.message===true||['mastodon','bluesky'].includes(provider);

function privateConversation(order){
  const chat=order?.conversationId&&get('conversations',order.conversationId);
  if(chat&&!chat.deletedAt&&!chat.purgePending&&chat.customerId===order.customerId&&
     (!chat.kind||chat.kind==='message')&&Number(chat.threadType)!==1&&
     (!order.connectionId||order.connectionId===chat.connectionId))return chat;
}

function sendTarget(chat,channel){
  return {connectionId:chat.connectionId,provider:channel.provider,accountId:channel.accountId||null,
    externalUserId:chat.externalUserId||null,socialThreadId:chat.socialThreadId||null,
    socialPeerHandle:chat.socialPeerHandle||null};
}

function jobs(state,limit=-1){
  return db.prepare(`SELECT id FROM records WHERE kind='order_status_messages' AND json_extract(data,'$.state')=?
    ORDER BY rowid LIMIT ?`).all(state,limit);
}

export function cancelQueuedOrderStatusMessages(){
  for(const {id} of jobs('queued')){
    const draft=get('order_status_messages',id);
    put('order_status_messages',{...draft,state:'skipped',error:disabledReason},draft.version);
  }
}

export function recordOrderStatusMessage(order,previous,{shipment,previousShipment,stage,user}={}){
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
  const chat=privateConversation(order);
  const channel=chat&&get('connections',chat.connectionId);
  // Mastodon uses mentions as recipients for direct statuses.
  const text=('Chào {ten}, '+body+' Mã vận đơn: {ma_van_don}. Tổng tiền: {tong_tien}.')
    .replace(/\{(\w+)\}/g,(_,key)=>channel?.provider==='mastodon'&&channel.mode==='api'
      ?String(variables[key]).replaceAll('@','＠'):variables[key]);
  let delivery={state:'pending_review'};
  if(channel?.mode==='api'&&channel.status!=='demo'&&chat.mode!=='demo'&&!channel.deletedAt){
    if(!enabled())delivery={state:'skipped',error:disabledReason};
    else if(shipment?.carrier==='demo'||shipment?.environment==='sandbox'){
      delivery={state:'skipped',error:'Vận đơn thử nghiệm.'};
    }else if(!supportsPrivateMessages(channel.provider)){
      delivery={state:'skipped',error:'Kênh chưa hỗ trợ gửi tin nhắn riêng.'};
    }else delivery={state:'queued',target:sendTarget(chat,channel),actor:user?.id||null};
  }
  return put('order_status_messages',{id:encodeURIComponent(order.id)+':'+uid('status'),
    orderId:order.id,customerId:order.customerId,conversationId:order.conversationId||null,
    stage,label,recipient,text,...delivery});
}

function deliveryContext(draft,user){
  const order=get('orders',draft.orderId);
  const chat=privateConversation(order);
  const channel=chat&&get('connections',chat.connectionId);
  if(!order||order.deletedAt||order.customerId!==draft.customerId||!chat||chat.id!==draft.conversationId||
     channel?.mode!=='api'||channel.deletedAt||chat.mode==='demo'||channel.status==='demo'||
     JSON.stringify(sendTarget(chat,channel))!==JSON.stringify(draft.target)){
    fail('Đơn hoặc hội thoại riêng của khách đã thay đổi.',409);
  }
  if(!supportsPrivateMessages(channel.provider))fail('Kênh chưa hỗ trợ gửi tin nhắn riêng.',409);
  if(channel.status!=='connected')fail('Kênh chưa được kết nối thực tế.',409);
  if(!chat.externalUserId||chat.privateReplyCommentId&&!chat.lastInboundAt){
    fail('Cần hội thoại riêng đã có định danh khách hàng và được phép gửi tin.',409);
  }
  if(!hasAccess(user,'menu.inbox'))fail('Bạn không có quyền gửi tin trong Chat.',403);
  assertCustomer(user,draft.customerId);
  assertChannel(user,channel.id);
  assertCareConversation(user,chat);
  return chat;
}

export async function orderStatusMessageTick(){
  for(const {id} of jobs('queued',20)){
    const queued=get('order_status_messages',id);
    if(queued?.state==='queued')await withPlatformSend(queued.target.provider,()=>deliverOrderStatusMessage(id));
  }
}

async function deliverOrderStatusMessage(id){
  const draft=transaction(()=>{
    const queued=get('order_status_messages',id);
    if(queued?.state!=='queued')return;
    if(!enabled()){
      put('order_status_messages',{...queued,state:'skipped',error:disabledReason},queued.version);
      return;
    }
    return put('order_status_messages',{...queued,state:'sending'},queued.version);
  });
  if(!draft)return;
  let message;
  try{
    const user=draft.actor?db.prepare('SELECT id,role,active FROM users WHERE id=?').get(draft.actor)
      :{id:'system',role:'owner',active:true};
    if(!user?.active)fail('Tài khoản thực hiện thay đổi không còn hoạt động.',403);
    const chat=deliveryContext(draft,user);
    message=await reply({...user,[communicationLock]:true},chat.id,{text:draft.text,version:chat.version},
      {orderStatusDraft:draft});
  }catch(error){
    put('order_status_messages',{...draft,state:'failed',
      error:String(error.message||'Gửi tin thất bại.').slice(0,700),
      ...(error.messageId?{messageId:error.messageId}:{})},draft.version);
    return;
  }
  put('order_status_messages',{...draft,state:'sent',messageId:message.id,sentAt:now()},draft.version);
}

export function recoverOrderStatusMessages(){
  for(const {id} of jobs('sending')){
    const draft=get('order_status_messages',id);
    const row=db.prepare(`SELECT id FROM records WHERE kind='messages'
      AND json_extract(data,'$.conversationId')=? AND json_extract(data,'$.orderStatusDraftId')=?`).get(draft.conversationId,id);
    const message=row&&get('messages',row.id);
    const sent=['accepted','sent','delivered','read'].includes(message?.status);
    put('order_status_messages',{...draft,...(sent
      ?{state:'sent',sentAt:message.updatedAt}
      :{state:'failed',error:message?.error||interruptedReason}),
      ...(message?{messageId:message.id}:{})},draft.version);
  }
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
