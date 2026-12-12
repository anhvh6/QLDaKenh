import {all,audit,db,get,notification,now,put,transaction} from './store.mjs';
import {reply} from './domain.mjs';
import {studyPlanStatus} from './plan-access.mjs';
import {verifiedRecipient} from './plan-fulfillment.mjs';
import {heldEndDate} from '../public/learner-progress.js';

const dayMs = 86400000;
const endOfPlan = date => Date.parse(date+'T23:59:59.999+07:00');

function renewalContext(plan) {
 const h=get('plan_handoffs',plan.handoffId), order=get('orders',plan.lastOrderId);
 const customer=get('customers',plan.customerId);
 const conversation=h?.conversationId&&get('conversations',h.conversationId);
 if(!plan.publishedAt||!plan.customer?.end_date||plan.customer.end_date===heldEndDate||
    !h||h.deliveryStatus!=='sent'||h.status!=='saved_local'||h.orderId!==order?.id||
    !customer||customer.learnerHold||customer.learnerDeleted||order.deletedAt||
    !['ACTIVE','1'].includes(String(studyPlanStatus(plan,order)).toUpperCase()))return null;
 const facts=get('learner_source_facts',customer.id);
 if(facts&&(facts.end_date===heldEndDate||
   facts.end_date&&facts.end_date!==plan.customer.end_date||
   ['DELETED','INACTIVE','REVOKED'].includes(String(facts.status||'').toUpperCase())))return null;
 return {order,customer,conversation};
}

let running=false;
export async function planRenewalTick({
 time=Date.now(),actorId=process.env.PLAN_AUTOMATION_USER_ID,send=reply,
 expiring=process.env.PLAN_EXPIRING_TEXT,expired=process.env.PLAN_EXPIRED_TEXT,
 days=Number(get('settings','chat-names')?.expiringDays||5)
}={}) {
 if(running)return;
 const user=actorId&&db.prepare('SELECT id,role FROM users WHERE id=? AND active=1').get(actorId);
 if(!user||!['owner','manager'].includes(user.role)||!Number.isInteger(days)||days<1||days>30)return;
 running=true;
 try{
  for(const plan of all('study_plans',{readonly:true})){
   const endDate=plan.customer?.end_date,end=endOfPlan(endDate);
   if(!Number.isFinite(end)||time<end-days*dayMs||time>end+dayMs)continue;
   const context=renewalContext(plan);
   if(!context)continue;
   const phase=time>end?'expired':'expiring',text=String(phase==='expired'?expired||'':expiring||'').trim().replaceAll('{end_date}',endDate);
   if(!text||text.length>1800)continue;
   const {order,customer,conversation}=context;
   const id=JSON.stringify([plan.id,endDate,phase]);
   if(get('plan_renewal_deliveries',id))continue;
   const verified=verifiedRecipient(order,customer,conversation);
   put('plan_renewal_deliveries',{id,planId:plan.id,phase,endDate,conversationId:conversation?.id,status:verified?'sending':'review'});
   if(!verified){notification('Cần xác minh người nhận nhắc gia hạn',customer.name,'students');continue;}
   try{
    const message=await send(user,conversation.id,{text,version:conversation.version},{beforeSend(){
     const current=get('study_plans',plan.id),live=current&&renewalContext(current);
     if(current?.version!==plan.version||!live||!verifiedRecipient(live.order,live.customer,live.conversation))
      throw Error('Phác đồ hoặc người nhận đã thay đổi.');
    }});
    transaction(()=>{
     put('plan_renewal_deliveries',{...get('plan_renewal_deliveries',id),status:'sent',messageId:message.id,sentAt:now()});
     audit('system','plan_renewal_sent',plan.id,{phase,messageId:message.id});
    });
   }catch(error){
    put('plan_renewal_deliveries',{...get('plan_renewal_deliveries',id),status:error.unknown?'unknown':'failed',messageId:error.messageId});
    notification('Cần kiểm tra tin nhắc gia hạn',customer.name,'students');
   }
  }
 }finally{running=false;}
}

export function recoverPlanRenewals(){
 for(const receipt of all('plan_renewal_deliveries').filter(r=>r.status==='sending')){
  put('plan_renewal_deliveries',{...receipt,status:'unknown'});
  notification('Cần đối soát tin nhắc gia hạn sau khi khởi động lại','Mở hội thoại trước khi gửi lại.','students',{conversationId:receipt.conversationId});
 }
}
