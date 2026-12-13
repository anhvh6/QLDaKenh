import {all,db,notification,put} from './store.mjs';
import {reply} from './domain.mjs';
import {deliverLearnerReminder,reminderCandidates,renewalWindow} from './learner-automation.mjs';

let running=false;
export async function planRenewalTick({
 time=Date.now(),actorId=process.env.PLAN_AUTOMATION_USER_ID,send=reply,
 expiring=process.env.PLAN_EXPIRING_TEXT,expired=process.env.PLAN_EXPIRED_TEXT,days=renewalWindow({fallback:5,max:30})
}={}){
 if(running||(!expiring&&!expired))return;
 const user=actorId&&db.prepare('SELECT id,role FROM users WHERE id=? AND active=1').get(actorId);
 if(!user||!['owner','manager'].includes(user.role)||!Number.isInteger(days)||days<1||days>30)return;
 running=true;
 try{
  for(const row of reminderCandidates(user,{time,days})){
   // Keep the worker's existing expiry cutoff. Manual review uses the full window.
   const end=Date.parse(row.endDate+'T23:59:59.999+07:00');
   if(!row.scheduled||!row.canSend||time<end-days*86400000||time>end+86400000)continue;
   const text=String((row.type==='expired'?expired:expiring)||'').trim().replaceAll('{end_date}',row.endDate);
   if(!text||text.length>1800)continue;
   if(await deliverLearnerReminder(user,row,{send,time,days,text,scheduledOnly:true})==='review')
    notification('Cần kiểm tra tin nhắc gia hạn',row.name,'students');
  }
 }finally{running=false;}
}

export function recoverPlanRenewals(){
 for(const receipt of all('plan_renewal_deliveries').filter(r=>r.status==='sending')){
  put('plan_renewal_deliveries',{...receipt,status:'unknown'});
  notification('Cần đối soát tin nhắc gia hạn sau khi khởi động lại','Mở hội thoại trước khi gửi lại.','students',{conversationId:receipt.conversationId});
 }
}
