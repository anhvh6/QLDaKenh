import {calendarDayKey} from '../public/calendar-model.js';
import {all,audit,db,get,now,put,transaction,notification} from './store.mjs';
import {reply} from './domain.mjs';
import {savePlan,applyConsultationToHandoff} from './plan-bridge.mjs';
import {readPlanCatalog} from './supabase.mjs';
import {studyPlanStatus} from './plan-access.mjs';
import {heldEndDate} from '../public/learner-progress.js';
import {checkPlanRecipient} from './plan-fulfillment-rules.mjs';

function exception(handoff, reason) {
 transaction(()=>{
  const current=get('plan_handoffs',handoff.id);
  if (!current || current.status==='payment_review' || current.fulfillmentIssue) return;
  put('plan_handoffs',{...current,fulfillmentIssue:reason,fulfillmentCheckedAt:now()});
  audit('system','plan_fulfillment_review',current.id,{reason});
  notification('Việc cần xử lý · Phác đồ',current.orderCode+' · '+reason,'phacdo');
 });
}

function verifiedRecipient(order, customer, conversation, renewalLink) {
 const channel=conversation&&get('connections',conversation.connectionId);
 return channel?.status==='connected'&&checkPlanRecipient(order,customer,conversation,
  all('identities',{readonly:true}),all('customers',{readonly:true}),channel.provider,renewalLink);
}

export {verifiedRecipient};

let running=false;
export async function fulfillPaidPlans({
 time=Date.now(),group=process.env.PLAN_DEFAULT_VIDEO_GROUP,
 actorId=process.env.PLAN_AUTOMATION_USER_ID,catalog=readPlanCatalog,publish,send=reply,
 duration=Number(process.env.PLAN_DEFAULT_DURATION_DAYS||60), instructions=process.env.PLAN_INSTRUCTIONS_TEXT
}={}) {
 if (running) return;
 const user=actorId&&db.prepare('SELECT id,role,email FROM users WHERE id=? AND active=1').get(actorId);
 const enabled=group&&user&&['owner','manager'].includes(user.role)&&Number.isInteger(duration)&&duration>0&&duration<=3650;
 running=true;
 try {
  const completedCalls=new Set(all('chat_reminders',{readonly:true}).filter(r=>r.consultationOutcome&&r.status!=='cancelled').map(r=>r.conversationId));
  const handoffs=all('plan_handoffs',{readonly:true}).filter(h=>h.lessonStartsAt&&
    !h.fulfillmentIssue&&['ready','saved_local'].includes(h.status)&&h.deliveryStatus!=='sent'&&
    (!h.consultationRequired||h.consultationConfirmedAt||completedCalls.has(h.conversationId))&&
    (Date.parse(h.lessonStartsAt)<=time || (!enabled||h.status==='ready')&&Date.parse(h.staffDueAt)<=time))
    .sort((a,b)=>Date.parse(a.lessonStartsAt)-Date.parse(b.lessonStartsAt));
  let master;
  for (const queued of handoffs.slice(0,20)) {
   let h=get('plan_handoffs',queued.id);
   if (!h || h.status==='payment_review' || h.fulfillmentIssue || h.deliveryStatus==='sent') continue;
   h=applyConsultationToHandoff(h);
   if(h.consultationRequired&&!h.consultationConfirmedAt)continue;
   if (!enabled) {
    exception(h,'Chưa cấu hình nhóm phác đồ chuẩn hoặc tài khoản xử lý tự động.');
    continue;
   }
   if (h.status==='ready') {
    const order=get('orders',h.orderId),customer=get('customers',h.customerId);
    if (!order || order.deletedAt || order.status==='cancelled' || order.total<=0 || order.paid<order.total) continue;
    if (!customer || customer.origin==='taophacdo' || customer.mergedInto || get('study_plans',h.canonicalId) || get('plan_drafts',h.customerId)) {
     exception(h,'Kiểm tra hồ sơ hoặc phác đồ đã tồn tại.');continue;
    }
    if(h.conversationId&&!verifiedRecipient(order,customer,get('conversations',h.conversationId))){
     exception(h,'Cần xác minh người nhận phác đồ qua SĐT hoặc Zalo ID.');continue;
    }
    master??=await catalog().catch(()=>({warning:true}));
    if (master.warning) { if(Date.parse(h.staffDueAt)<=time)exception(h,'Nguồn bài học chưa sẵn sàng.');continue; }
    const date=master.tasks.filter(t=>t.nhom===group&&!t.is_deleted&&t.day===1&&/^\d{4}-\d{2}-\d{2}$/.test(t.video_date)).map(t=>t.video_date).sort().at(-1);
    if (!date) { exception(h,'Chưa có đợt video cho nhóm phác đồ chuẩn.');continue; }
    // T4 uses a day-only start date. Provisioning before 06:00 could expose day 1 early.
    if (Date.parse(h.lessonStartsAt)>time) continue;
    try {
     await savePlan(user,h.id,{version:0,customer:{start_date:calendarDayKey(h.lessonStartsAt),duration_days:duration,video_date:date,ma_vd:group,is_customized:false},tasks:[]},master.tasks,publish,{time});
    } catch (error) {
     if (error.status===409 || time-Date.parse(h.lessonStartsAt)>=3600000) exception(h,'Kiểm tra dữ liệu và phiên bản phác đồ trước khi lưu.');
     continue;
    }
    h=get('plan_handoffs',h.id);
   }
   if (h?.status!=='saved_local'||Date.parse(h.lessonStartsAt)>time) continue;
   if (h.deliveryStatus==='sending') { exception(h,'Kiểm tra tin gửi dở dang trong hội thoại.');continue; }
   const order=get('orders',h.orderId),plan=get('study_plans',h.canonicalId);
   if (!plan?.publishedAt || !plan.customer?.link || !order || order.deletedAt || order.status==='cancelled' ||
       order.paid<(plan.accessPaymentFloor??order.total) || plan.customer.end_date===heldEndDate ||
       !['ACTIVE','1'].includes(String(studyPlanStatus(plan,order)).toUpperCase())) continue;
   if (plan.handoffId!==h.id || plan.lastOrderId!==order.id || plan.customerId!==h.customerId) {
    exception(h,'Phác đồ hiện tại thuộc lượt bàn giao khác.');continue;
   }
   const conversation=h.conversationId&&get('conversations',h.conversationId);
   const customer=get('customers',h.customerId);
   if (!verifiedRecipient(order,customer,conversation)) {
    exception(h,'Cần nhân viên xác minh người nhận qua SĐT hoặc Zalo ID.');continue;
   }
   const text=String(instructions||'').trim();
   if(!text.includes('{link}')||text.length>1500)continue;
   const claimed=transaction(()=>{
    const live=get('plan_handoffs',h.id);
    if(!live||live.version!==h.version||live.deliveryStatus||live.fulfillmentIssue)return false;
    put('plan_handoffs',{...live,deliveryStatus:'sending',deliveryAttemptAt:now()},live.version);
    return true;
   });
   if(!claimed)continue;
   try {
    const message=await send(user,conversation.id,{version:conversation.version,text:text.replaceAll('{link}',plan.customer.link)},{
     beforeSend(){
      const live=get('orders',order.id);
      const handoff=get('plan_handoffs',h.id);
      if (!live || live.version!==order.version || handoff?.status!=='saved_local' || handoff.deliveryStatus!=='sending' ||
          Date.parse(handoff.lessonStartsAt)>time || get('study_plans',plan.id)?.version!==plan.version ||
          !verifiedRecipient(live,get('customers',customer.id),get('conversations',conversation.id))) {
       throw Error('Người nhận hoặc đơn hàng đã thay đổi.');
      }
     }
    });
    transaction(()=>{
     put('plan_handoffs',{...get('plan_handoffs',h.id),deliveryStatus:'sent',deliveryMessageId:message.id,deliveredAt:now()});
     audit('system','plan_link_sent',h.id,{messageId:message.id});
    });
   } catch(error) {
    put('plan_handoffs',{...get('plan_handoffs',h.id),deliveryStatus:error.unknown?'unknown':'failed',
     ...(error.messageId?{deliveryMessageId:error.messageId}:{})});
    exception(h,'Kiểm tra kết quả gửi link trong hội thoại.');
   }
  }
 } finally { running=false; }
}
