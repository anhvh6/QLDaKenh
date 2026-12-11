import {createHash} from 'node:crypto';
import {all,audit,get,now,put,transaction} from './store.mjs';
import {fail,permission,reply} from './domain.mjs';
import {assertChannel,assertCustomer,normalizePhone} from './taophacdo.mjs';
import {calendarDayKey} from '../public/calendar-model.js';
import {studyPlanStatus} from './plan-access.mjs';

const dayMs=86400000;
function reminderCandidates(user,time=Date.now()){
 permission(user,'customers');
 permission(user,'inbox');
 const today=calendarDayKey(new Date(time).toISOString());
 const customers=all('customers',{readonly:true}).filter(row=>!row.deletedAt&&!row.mergedInto&&!row.purgePending);
 const plans=new Map(all('study_plans',{readonly:true}).map(row=>[row.customerId,row]));
 const facts=new Map(all('learner_source_facts',{readonly:true}).map(row=>[row.id,row]));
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
 return customers.flatMap(customer=>{
  const plan=plans.get(customer.id),fact=facts.get(customer.id);
  const endDate=fact?.end_date||plan?.customer?.end_date;
  const status=plan?studyPlanStatus(plan,get('orders',plan.lastOrderId)):fact?.status;
  if(!['ACTIVE','1'].includes(String(status).toUpperCase())||fact?.learnerDeleted||customer.learnerHold||
     plan?.registrationOnly&&!fact?.hasEffectivePlan||!endDate)return [];
  const days=(Date.parse(endDate)-Date.parse(today))/dayMs;
  if(!Number.isInteger(days)||days>7||days< -7)return [];
  const choices=chats.get(customer.id)||[];
  const phone=normalizePhone(customer.phone);
  if(choices.length!==1||!phone||phones.get(phone)!==1)return [];
  const chat=choices[0];
  try{assertCustomer(user,customer.id);assertChannel(user,chat.connectionId);}catch{return [];}
  const type=days<0?'expired':'expiring';
  const id='renewal:'+createHash('sha256').update(JSON.stringify([customer.id,chat.id,endDate,type])).digest('hex').slice(0,32);
  if(get('learner_automation',id))return [];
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
  return {rows:reminderCandidates(user).slice(0,50),updatedAt:now(),dailyRenewals};
 }
 if(method!=='POST')return undefined;
 if(!Array.isArray(input.ids)||!input.ids.length||input.ids.length>20||input.ids.some(id=>typeof id!=='string'))fail('Chọn từ 1 đến 20 lời nhắc.');
 const candidates=new Map(reminderCandidates(user).map(row=>[row.id,row]));
 const ids=[...new Set(input.ids)];
 let sent=0,skipped=0,review=0;
 for(const id of ids){
  const row=candidates.get(id);
  const chat=row&&get('conversations',row.conversationId);
  if(!chat||chat.version!==row.version||get('learner_automation',id)){skipped++;continue;}
  const receipt=put('learner_automation',{id,customerId:row.customerId,conversationId:chat.id,actor:user.id,type:row.type,status:'sending',endDate:row.endDate});
  try{
   const message=await reply(user,chat.id,{version:chat.version,text:row.text},{
    beforeSend(){
     const live=get('conversations',chat.id),customer=get('customers',row.customerId);
     const facts=get('learner_source_facts',row.customerId),plan=get('study_plans',customer?.planCustomerId||customer?.customer_id);
     if(live?.customerId!==row.customerId||!customer||customer.deletedAt||customer.mergedInto||customer.learnerHold||
        (facts?.end_date||plan?.customer?.end_date)!==row.endDate)fail('Hồ sơ hoặc hội thoại đã thay đổi.',409);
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
