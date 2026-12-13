import {createHash} from 'node:crypto';
import {learnerDayKey} from '../public/learner-cycle-model.js';
import {defaultNameSettings} from '../public/chat-names.js';
import {all,audit,get,now,put,transaction} from './store.mjs';
import {fail,permission,reply} from './domain.mjs';
import {assertChannel,assertCustomer,normalizePhone} from './taophacdo.mjs';
import {calendarDayKey} from '../public/calendar-model.js';
import {studyPlanStatus} from './plan-access.mjs';
import {cachedDirectoryLearners,directoryCanonicalLinks,directoryLearnerSource} from './learner-directory-source.mjs';
import {deletedLearner,heldEndDate} from '../public/learner-progress.js';
import {learnerContactIndex,planChatOrigin,resolveLearnerLink} from './learner-contact-links.mjs';
import {verifiedRecipient} from './plan-fulfillment.mjs';

const dayMs=86400000;
const active=status=>['ACTIVE','1'].includes(String(status).toUpperCase());
export function renewalWindow({fallback=defaultNameSettings.expiringDays,max=90}={}){
 const days=Number(process.env.PLAN_RENEWAL_WINDOW_DAYS??get('settings','chat-names')?.expiringDays??fallback);
 return Number.isInteger(days)&&days>=1&&days<=max?days:fallback;
}
const receiptId=(id,endDate,type,channel)=>JSON.stringify([id,endDate,type,channel]);
const statusLabels={sent:'Đã gửi',sending:'Đang gửi',unknown:'Chưa rõ kết quả gửi · cần đối soát',failed:'Gửi thất bại · cần kiểm tra',review:'Cần kiểm tra lần gửi trước'};

export function reminderCandidates(user,{time=Date.now(),claimedId=null,days=renewalWindow(),eligibility=null}={}){
 permission(user,'customers');
 permission(user,'inbox');
 const today=calendarDayKey(new Date(time).toISOString());
 const index=learnerContactIndex(),customers=[...index.customers.values()];
 const phones=new Map();
 for(const customer of customers){
  const phone=normalizePhone(customer.phone);
  if(phone)phones.set(phone,(phones.get(phone)||0)+1);
 }
 const planRows=all('study_plans',{readonly:true});
 const plans=new Map(planRows.map(row=>[row.customerId,row]));
 const facts=new Map(all('learner_source_facts',{readonly:true}).map(row=>[row.id,row]));
 const source=process.env.PLAN_REMOTE_CATALOG==='0'?null:cachedDirectoryLearners();
 const sourceRows=source?.rows||[];
 const remoteById=new Map(sourceRows.map(row=>[String(row.customer_id),row]));
 const canonicalLinks=directoryCanonicalLinks(customers,planRows,new Set(remoteById.keys()));
 if(eligibility)eligibility.unlinked=sourceRows.filter(row=>!canonicalLinks.has(String(row.customer_id))&&
  active(row.status)&&!deletedLearner(row)&&(row.video_date||row.is_customized)&&
  Number.isInteger((Date.parse(learnerDayKey(row.end_date))-Date.parse(today))/dayMs)&&
  Math.abs((Date.parse(learnerDayKey(row.end_date))-Date.parse(today))/dayMs)<=days).length;
 const receipts=all('plan_renewal_deliveries',{readonly:true});
 const deliveryById=new Map(receipts.map(row=>[row.id,row]));
 const oldReview=new Map();
 for(const row of all('learner_automation',{readonly:true})){
  if(row.endDate&&row.type&&row.customerId)oldReview.set(JSON.stringify([row.customerId,row.endDate,row.type]),row);
 }
 const learners=new Map(sourceRows.map(row=>{
  const id=String(row.customer_id);
  return [id,{customer:index.customers.get(canonicalLinks.get(id)),remote:row}];
 }));
 const represented=new Set(canonicalLinks.values());
 for(const customer of customers){
  if(represented.has(customer.id))continue;
  const plan=plans.get(customer.id),id=plan?.id||customer.planCustomerId||customer.customer_id||customer.id;
  if(!learners.has(id))learners.set(id,{customer});
 }
 return [...learners].flatMap(([id,{customer,remote}])=>{
  const plan=plans.get(customer?.id),fact=facts.get(customer?.id);
  const recent=remote&&(!fact||Date.parse(remote.updated_at)>=(Date.parse(fact.sourceUpdatedAt)||0))?remote:fact;
  const order=plan&&get('orders',plan.lastOrderId),handoff=plan&&get('plan_handoffs',plan.handoffId);
  const planStatus=plan&&studyPlanStatus(plan,order),status=['REVOKED','DELETED'].includes(planStatus)?planStatus:recent?.status||planStatus;
  const endDate=learnerDayKey(recent?.end_date??plan?.customer?.end_date);
  const effective=recent===remote&&remote?remote.video_date||remote.is_customized:
   fact?.hasEffectivePlan??(plan&&!plan.registrationOnly);
  if(!active(status)||deletedLearner(remote)||deletedLearner(recent)||customer?.learnerHold||customer?.learnerDeleted||
     !effective||!endDate||endDate===heldEndDate)return [];
  const distance=(Date.parse(endDate)-Date.parse(today))/dayMs;
  if(!Number.isInteger(distance)||Math.abs(distance)>days)return [];
  try{if(customer)assertCustomer(user,customer.id);}catch{return [];}
  const name=remote?.customer_name||plan?.customer?.customer_name||customer?.name||id;
  const link=resolveLearnerLink(index,id,customer,planChatOrigin(plan,handoff,customer?.id));
  const chat=link.chats.length===1?link.chats[0]:null;
  const type=distance<0?'expired':'expiring';
  const label=endDate.split('-').reverse().join('/');
  const text=(type==='expired'?'Thời hạn học của bạn đã kết thúc ngày ':'Thời hạn học của bạn kết thúc ngày ')+
   label+'. Bạn có thể nhắn lại nếu muốn được hỗ trợ gia hạn.';
  let channel='none',channelName='',reason='Không có đoạn chat — không gửi nhắc',canSend=false,visibleChat;
  if(link.chats.length){
   channel='chat';channelName='Chat';
   if(link.chats.length>1)reason='Có nhiều hội thoại riêng · cần xác minh';
   else {
    try{assertCustomer(user,link.target.id);assertChannel(user,chat.connectionId);visibleChat=chat;}catch{}
    if(!visibleChat)reason='Bạn chưa có quyền gửi qua hội thoại đã liên kết';
    else {
     channelName='Chat · '+(index.channels.get(chat.connectionId)?.name||'Hội thoại riêng');
     const phone=normalizePhone(link.target?.phone);
     if(verifiedRecipient(order,link.target,chat)||
       verifiedRecipient(null,link.target,chat,{explicit:link.explicit||link.fromChat,name,
        singleChat:true,uniquePhone:!!phone&&phones.get(phone)===1})){
      canSend=true;reason='Sẵn sàng duyệt gửi';
     }else reason='Chưa xác minh được người nhận chat';
    }
   }
  }
  // Shared by the review and scheduled worker. Old receipts used either a
  // plan ID without a channel or a contact ID plus a specific conversation.
  const key=receiptId(id,endDate,type,'chat');
  const legacyId=JSON.stringify([plan?.id||id,endDate,type]);
  const legacyReview=oldReview.get(JSON.stringify([customer?.id||link.target?.id,endDate,type]));
  const receipt=deliveryById.get(key)||deliveryById.get(legacyId)||legacyReview;
  if(receipt?.status&&key!==claimedId){
   canSend=false;
   if(channel==='chat')reason=statusLabels[receipt.status]||'Đã ghi nhận lượt nhắc';
  }
  if(eligibility){
   if(receipt?.status&&key!==claimedId)eligibility.reviewed++;
   else if(channel==='none'||reason==='Có nhiều hội thoại riêng · cần xác minh')eligibility.chat++;
   else if(reason==='Chưa xác minh được người nhận chat')eligibility.phone++;
  }
  const reviewId='renewal:'+createHash('sha256').update(JSON.stringify([
   key,visibleChat?.id,visibleChat?.connectionId,visibleChat?.externalUserId
  ])).digest('hex').slice(0,32);
  return [{id:reviewId,deliveryId:key,learnerId:id,customerId:customer?.id,name,endDate,days:distance,type,text,channel,channelName,reason,canSend,
   conversationId:visibleChat?.id,version:visibleChat?.version,
   scheduled:!!(plan?.publishedAt&&active(planStatus)&&handoff?.deliveryStatus==='sent'&&handoff.status==='saved_local'&&
    order&&!order.deletedAt&&order.id===handoff.orderId&&plan.customer.end_date===endDate&&
    (!fact?.end_date||fact.end_date===endDate)&&!['DELETED','INACTIVE','REVOKED'].includes(String(fact?.status).toUpperCase())) }];
 }).sort((a,b)=>a.days-b.days||a.name.localeCompare(b.name,'vi')||a.id.localeCompare(b.id));
}

export async function deliverLearnerReminder(user,row,{send=reply,time,days,text=row.text,scheduledOnly=false}={}){
 const current=reminderCandidates(user,{time,days}).find(candidate=>candidate.id===row.id);
 if(!current?.canSend||current.channel!=='chat'||current.conversationId!==row.conversationId||
    current.version!==row.version||scheduledOnly&&!current.scheduled||get('plan_renewal_deliveries',row.deliveryId))return 'skipped';
 const receipt=put('plan_renewal_deliveries',{id:row.deliveryId,planId:row.learnerId,customerId:row.customerId,
  phase:row.type,endDate:row.endDate,channel:'chat',conversationId:row.conversationId,actorId:user.id,status:'sending'});
 try{
  const message=await send(user,row.conversationId,{version:row.version,text},{
   beforeSend(){
    const live=reminderCandidates(user,{time,days,claimedId:row.deliveryId}).find(candidate=>candidate.id===row.id);
    if(!live?.canSend||live.conversationId!==row.conversationId||live.version!==row.version||scheduledOnly&&!live.scheduled||
       get('plan_renewal_deliveries',row.deliveryId)?.status!=='sending')fail('Hồ sơ hoặc hội thoại đã thay đổi.',409);
   }
  });
  transaction(()=>{
   put('plan_renewal_deliveries',{...receipt,status:'sent',messageId:message.id,sentAt:now()});
   audit(scheduledOnly?'system':user.id,scheduledOnly?'plan_renewal_sent':'learner_reminder_sent',row.learnerId,
    {reminderId:receipt.id,messageId:message.id,phase:row.type});
  });
  return 'sent';
 }catch(error){
  put('plan_renewal_deliveries',{...receipt,status:error.unknown?'unknown':'failed',messageId:error.messageId});
  audit(user.id,'learner_reminder_review',row.learnerId,{reminderId:receipt.id});
  return 'review';
 }
}

export async function learnerAutomationRoute(path,method,input,user){
 if(path!=='/api/care/learner-reminders')return undefined;
 if(!['owner','manager'].includes(user.role))fail('Cần quyền quản lý.',403);
 if(method==='GET'){
  const source=await directoryLearnerSource();
  const today=calendarDayKey(now());
  const renewed=all('learner_renewals',{readonly:true}).filter(row=>calendarDayKey(row.createdAt)===today);
  const dailyRenewals={count:renewed.length,amount:renewed.reduce((sum,row)=>sum+(Number(row.amount)||0),0)};
  const windowDays=renewalWindow(),eligibility={unlinked:0,phone:0,chat:0,reviewed:0};
  const rows=reminderCandidates(user,{days:windowDays,eligibility});
  return {rows,windowDays,eligibleCount:rows.filter(row=>row.canSend).length,eligibility,sourceWarning:source.error||'',updatedAt:now(),dailyRenewals};
 }
 if(method!=='POST')return undefined;
 if(!Array.isArray(input.ids)||!input.ids.length||input.ids.length>20||input.ids.some(id=>typeof id!=='string'))fail('Chọn từ 1 đến 20 lời nhắc.');
 await directoryLearnerSource();
 const result={sent:0,skipped:0,review:0};
 for(const id of new Set(input.ids)){
  const row=reminderCandidates(user).find(row=>row.id===id);
  result[row?await deliverLearnerReminder(user,row):'skipped']++;
 }
 return result;
}

export function learnerAutomationHistory(customerId){
 const reminders=all('learner_automation',{readonly:true}).filter(row=>row.customerId===customerId);
 const deliveries=all('plan_renewal_deliveries',{readonly:true}).filter(row=>(row.customerId||get('study_plans',row.planId)?.customerId)===customerId)
  .map(row=>({...row,type:row.phase}));
 const plans=all('plan_handoffs',{readonly:true}).filter(row=>row.customerId===customerId&&row.deliveryStatus).map(row=>({
  type:'plan_delivery',status:row.deliveryStatus,createdAt:row.deliveredAt||row.deliveryAttemptAt
 }));
 const renewals=all('learner_renewals',{readonly:true}).filter(row=>row.customerId===customerId).map(row=>({
  type:'renewal',status:'completed',endDate:row.endDate,amount:row.amount,createdAt:row.createdAt
 }));
 return [...reminders,...deliveries,...plans,...renewals].sort((a,b)=>String(b.createdAt).localeCompare(a.createdAt)).slice(0,50)
  .map(({type,status,endDate,amount,createdAt})=>({type,status,endDate,amount,createdAt}));
}
