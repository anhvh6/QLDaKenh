import {learnerDayKey} from '../public/learner-cycle-model.js';
import {createHash} from 'node:crypto';
import {all,audit,get,now,put,transaction} from './store.mjs';
import {fail,permission,reply} from './domain.mjs';
import {assertChannel,assertCustomer,normalizePhone} from './taophacdo.mjs';
import {calendarDayKey} from '../public/calendar-model.js';
import {studyPlanStatus} from './plan-access.mjs';
import {cachedDirectoryLearners,directoryCanonicalLinks} from './learner-directory-source.mjs';
import {deletedLearner,heldEndDate} from '../public/learner-progress.js';

const dayMs=86400000;
function reminderCandidates(user,time=Date.now(),claimedId=null,eligibility=null){
 permission(user,'customers');
 permission(user,'inbox');
 const today=calendarDayKey(new Date(time).toISOString());
 const customers=all('customers',{readonly:true}).filter(row=>!row.deletedAt&&!row.mergedInto&&!row.purgePending);
 const planRows=all('study_plans',{readonly:true});
 const plans=new Map(planRows.map(row=>[row.customerId,row]));
 const facts=new Map(all('learner_source_facts',{readonly:true}).map(row=>[row.id,row]));
 const source=process.env.PLAN_REMOTE_CATALOG==='0'?null:cachedDirectoryLearners();
 const sourceRows=source?.rows||[];
 const canonicalIds=new Set(sourceRows.map(row=>String(row.customer_id)));
 const links=directoryCanonicalLinks(customers,planRows,canonicalIds);
 const remoteByCustomer=new Map(sourceRows.filter(row=>links.has(String(row.customer_id)))
  .map(row=>[links.get(String(row.customer_id)),row]));
 const channels=new Map(all('connections',{readonly:true}).map(row=>[row.id,row]));
 const phones=new Map();
 for(const customer of customers){
  const phone=normalizePhone(customer.phone);
  if(phone)phones.set(phone,(phones.get(phone)||0)+1);
 }
 const chats=new Map();
 for(const chat of all('conversations',{readonly:true})){
  const channel=channels.get(chat.connectionId);
  if(chat.deletedAt||chat.kind==='comment'||Number(chat.threadType)===1||
     !['facebook','zalo','zalo_personal'].includes(channel?.provider)||channel.status!=='connected')continue;
  const rows=chats.get(chat.customerId)||[];
  rows.push(chat);
  chats.set(chat.customerId,rows);
 }
 const windowDays=value=>(Date.parse(learnerDayKey(value))-Date.parse(today))/dayMs;
 const inWindow=days=>Number.isInteger(days)&&days>=-7&&days<=7;
 const exclude=reason=>{if(eligibility)eligibility[reason]++;return [];};
 if(eligibility)eligibility.unlinked=sourceRows.filter(row=>!links.has(String(row.customer_id))&&
  ['ACTIVE','1'].includes(String(row.status).toUpperCase())&&!deletedLearner(row)&&
  (row.video_date||row.is_customized)&&inWindow(windowDays(row.end_date))).length;
 return customers.flatMap(customer=>{
  const plan=plans.get(customer.id),fact=facts.get(customer.id),remote=remoteByCustomer.get(customer.id);
  const recent=remote&&(!fact||Date.parse(remote.updated_at)>(Date.parse(fact.sourceUpdatedAt)||0))?remote:fact;
  const endDate=learnerDayKey(recent?.end_date||plan?.customer?.end_date);
  const planStatus=plan&&studyPlanStatus(plan,get('orders',plan.lastOrderId));
  const status=planStatus==='REVOKED'?planStatus:recent?.status||planStatus;
  const hasRemotePlan=remote?.video_date||remote?.is_customized;
  if(!['ACTIVE','1'].includes(String(status).toUpperCase())||deletedLearner(recent)||customer.learnerHold||
     plan?.registrationOnly&&!fact?.hasEffectivePlan&&!hasRemotePlan||!endDate||endDate===heldEndDate||
     !plan&&!fact?.hasEffectivePlan&&!hasRemotePlan)return [];
  const days=windowDays(endDate);
  if(!inWindow(days))return [];
  try{assertCustomer(user,customer.id);}catch{return [];}
  const choices=chats.get(customer.id)||[];
  const phone=normalizePhone(customer.phone);
  if(!phone||phones.get(phone)!==1)return exclude('phone');
  if(choices.length!==1)return exclude('chat');
  const chat=choices[0];
  try{assertChannel(user,chat.connectionId);}catch{return [];}
  const type=days<0?'expired':'expiring';
  const id='renewal:'+createHash('sha256').update(JSON.stringify([customer.id,chat.id,endDate,type])).digest('hex').slice(0,32);
  if(id!==claimedId&&get('learner_automation',id))return exclude('reviewed');
  const label=endDate.split('-').reverse().join('/');
  const text=days<0
   ? 'Thời hạn học của bạn đã kết thúc ngày '+label+'. Bạn có thể nhắn lại nếu muốn được hỗ trợ gia hạn.'
   : 'Thời hạn học của bạn kết thúc ngày '+label+'. Bạn có thể nhắn lại nếu muốn được hỗ trợ gia hạn.';
  return [{id,customerId:customer.id,name:customer.name,conversationId:chat.id,
   channel:channels.get(chat.connectionId).name,endDate,days,type,text,version:chat.version}];
 }).sort((a,b)=>a.days-b.days||a.id.localeCompare(b.id));
}

export async function learnerAutomationRoute(path,method,input,user){
 if(path!=='/api/care/learner-reminders')return undefined;
 if(!['owner','manager'].includes(user.role))fail('Cần quyền quản lý.',403);
 if(method==='GET'){
  const today=calendarDayKey(now());
  const renewed=all('learner_renewals',{readonly:true}).filter(row=>calendarDayKey(row.createdAt)===today);
  const dailyRenewals={count:renewed.length,amount:renewed.reduce((sum,row)=>sum+(Number(row.amount)||0),0)};
  const eligibility={unlinked:0,phone:0,chat:0,reviewed:0};
  const rows=reminderCandidates(user,Date.now(),null,eligibility);
  const source=cachedDirectoryLearners();
  const sourceWarning=process.env.PLAN_REMOTE_CATALOG!=='0'&&(!source||source.stale||source.refreshFailed)
   ?'Nguồn học viên chưa cập nhật. Kết quả dựa trên hồ sơ đã có trong hệ thống.':'';
  return {rows:rows.slice(0,50),eligibleCount:rows.length,eligibility,sourceWarning,updatedAt:now(),dailyRenewals};
 }
 if(method!=='POST')return undefined;
 if(!Array.isArray(input.ids)||!input.ids.length||input.ids.length>20||input.ids.some(id=>typeof id!=='string'))fail('Chọn từ 1 đến 20 lời nhắc.');
 const ids=[...new Set(input.ids)];
 let sent=0,skipped=0,review=0;
 for(const id of ids){
  const row=reminderCandidates(user).find(row=>row.id===id);
  const chat=row&&get('conversations',row.conversationId);
  if(!chat||chat.version!==row.version||get('learner_automation',id)){skipped++;continue;}
  const receipt=put('learner_automation',{id,customerId:row.customerId,conversationId:chat.id,actor:user.id,type:row.type,status:'sending',endDate:row.endDate});
  try{
   const message=await reply(user,chat.id,{version:chat.version,text:row.text},{
    beforeSend(){
     const live=reminderCandidates(user,Date.now(),id).find(candidate=>candidate.id===id);
     if(!live||live.version!==row.version||get('learner_automation',id)?.status!=='sending')
      fail('Hồ sơ hoặc hội thoại đã thay đổi.',409);
    }
   });
   transaction(()=>{
    put('learner_automation',{...receipt,status:'sent',messageId:message.id,sentAt:now()});
    audit(user.id,'learner_reminder_sent',row.customerId,{reminderId:id,messageId:message.id});
   });
   sent++;
  }catch(error){
   put('learner_automation',{...receipt,status:error.unknown?'unknown':'failed'});
   audit(user.id,'learner_reminder_review',row.customerId,{reminderId:id});
   review++;
  }
 }
 return {sent,skipped,review};
}

export function learnerAutomationHistory(customerId){
 const reminders=all('learner_automation',{readonly:true}).filter(row=>row.customerId===customerId);
 const plans=all('plan_handoffs',{readonly:true}).filter(row=>row.customerId===customerId&&row.deliveryStatus).map(row=>({
  type:'plan_delivery',status:row.deliveryStatus,createdAt:row.deliveredAt||row.deliveryAttemptAt
 }));
 const renewals=all('learner_renewals',{readonly:true}).filter(row=>row.customerId===customerId).map(row=>({
  type:'renewal',status:'completed',endDate:row.endDate,amount:row.amount,createdAt:row.createdAt
 }));
 return [...reminders,...plans,...renewals].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,50)
  .map(({type,status,endDate,amount,createdAt})=>({type,status,endDate,amount,createdAt}));
}
