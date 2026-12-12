import {createHmac,randomInt,timingSafeEqual} from 'node:crypto';
import {all,audit,db,get,now,transaction} from './store.mjs';
import {fail,permission} from './domain.mjs';
import {assertAccess} from './access-control.mjs';
import {assertCustomer} from './taophacdo.mjs';
import {calendarDayKey} from '../public/calendar-model.js';

const identifier=/^[\w.-]{1,200}$/;
const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const windowMs=10*60000;
db.exec(`CREATE TABLE IF NOT EXISTS learner_approval_challenges(
 customer_id TEXT PRIMARY KEY, operation TEXT NOT NULL, target TEXT NOT NULL,
 digest TEXT, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
)`);

function approvalDigest(id,type,target,code){
 const key=process.env.PLAN_APPROVAL_KEY;
 if(!key||key.length<32)fail('Chưa cấu hình khóa cấp mã xác thực học viên.',503);
 return createHmac('sha256',key).update(JSON.stringify([id,type,target,code])).digest();
}
function approvalFields(input){
 const type=input?.type;
 const target=type==='email'?String(input.new_email||'').trim().toLowerCase():String(input?.device_id||'');
 if(type==='email'?target.length>200||!email.test(target):type!=='device'||!identifier.test(target))fail('Thông tin phê duyệt không hợp lệ.');
 return {type,target};
}
export function issueLearnerApproval(user,id,input,time=Date.now()){
 permission(user,'customers');
 assertCustomer(user,id);
 const customer=get('customers',id),canonical=customer?.planCustomerId||customer?.customer_id;
 if(!canonical||!identifier.test(canonical)||!customer||customer.deletedAt||customer.mergedInto)fail('Hồ sơ chưa liên kết phác đồ.',409);
 const {type,target}=approvalFields(input);
 assertAccess(user,type==='email'?'plan.approve_email':'plan.approve_device');
 const code=String(randomInt(10000)).padStart(4,'0');
 const expires=time+windowMs;
 transaction(()=>{
 db.prepare(`INSERT INTO learner_approval_challenges(customer_id,operation,target,digest,expires,attempts)
 VALUES(?,?,?,?,?,0) ON CONFLICT(customer_id) DO UPDATE SET operation=excluded.operation,target=excluded.target,
 digest=excluded.digest,expires=excluded.expires,attempts=0`).run(canonical,type,target,approvalDigest(canonical,type,target,code).toString('hex'),expires);
 audit(user.id,'learner_approval_issued',id,{type});
 });
 return {code,expiresAt:new Date(expires).toISOString()};
}
async function authenticateLearner(input,remote){
 const id=String(input?.customer_id||''),token=String(input?.token||'');
 if(!identifier.test(id)||!token||token.length>512)fail('Xác thực học viên không hợp lệ.',401);
 // Filter by canonical ID and compare the credential locally, keeping it out of upstream URLs.
 const result=await remote('customers',{select:'customer_id,token,status,start_date,end_date,updated_at,pending_email',customer_id:'eq.'+id,limit:2});
 const row=Array.isArray(result)&&result.length===1?result[0]:null,stored=Buffer.from(String(row?.token||''));
 const provided=Buffer.from(token);
 if(!row||stored.length!==provided.length||!timingSafeEqual(stored,provided)||String(row.status).toUpperCase()==='DELETED')fail('Xác thực học viên không hợp lệ.',401);
 return row;
}
export async function redeemLearnerApproval(input,remote,time=Date.now()){
 const {type,target}=approvalFields(input),code=String(input.code||'');
 if(!/^\d{4}$/.test(code))fail('Nhập mã xác thực 4 số.');
 const id=String(input.customer_id||'');
 const row=db.prepare('SELECT * FROM learner_approval_challenges WHERE customer_id=?').get(id);
 if(!row?.digest||row.expires<=time)fail('Mã chưa được cấp hoặc đã hết hạn.',409);
 if(row.attempts>=5)fail('Đã hết số lần thử. Liên hệ nhân viên để cấp lại mã.',429);
 const customer=await authenticateLearner(input,remote);
 // Only the holder of the learner credential can consume attempts.
 const updated=db.prepare('UPDATE learner_approval_challenges SET attempts=attempts+1 WHERE customer_id=? AND digest=? AND expires=? AND attempts<5').run(id,row.digest,row.expires);
 if(!updated.changes)fail('Đã hết số lần thử.',429);
 const valid=timingSafeEqual(Buffer.from(row.digest,'hex'),approvalDigest(id,type,target,code));
 audit('learner',valid?'learner_approval_code_checked':'learner_approval_rejected',id,{type});
 if(!valid||row.operation!==type||row.target!==target)fail('Mã xác thực không đúng.',403);
 if(type==='email'&&(!customer.updated_at||customer.pending_email&&String(customer.pending_email).trim().toLowerCase()!==target))
  fail('Yêu cầu đổi email đã thay đổi. Liên hệ nhân viên để xác minh lại.',409);
 const deviceFilter={customer_id:'eq.'+id,device_id:'eq.'+target,is_approved:'eq.false'};
 let device;
 if(type==='device'){
  const devices=await remote('customer_devices',{...deviceFilter,select:'id',limit:2});
  if(devices?.length!==1||!devices[0].id)fail('Thiết bị chưa được đăng ký duy nhất hoặc đã được duyệt.',409);
  device=devices[0];
 }
 const used=db.prepare('UPDATE learner_approval_challenges SET digest=NULL WHERE customer_id=? AND digest=? AND expires=? AND expires>?').run(id,row.digest,row.expires,Math.max(Date.now(),time));
 if(!used.changes)fail('Mã đã được dùng hoặc đã hết hạn.',409);
 if(type==='email'){
  const saved=await remote('customers',{select:'customer_id',customer_id:'eq.'+id,updated_at:'eq.'+customer.updated_at},'PATCH',
   {email:target,pending_email:null,updated_at:now()},'return=representation');
  if(saved?.length!==1)fail('Hồ sơ đã thay đổi. Liên hệ nhân viên để cấp lại mã.',409);
 }else{
  const saved=await remote('customer_devices',{...deviceFilter,select:'id',id:'eq.'+device.id},'PATCH',
   {is_approved:true,approved_at:now()},'return=representation');
  if(saved?.length!==1)fail('Thiết bị chưa được đăng ký hoặc đã được duyệt.',409);
 }
 audit('learner','learner_approval_completed',id,{type});
 return {success:true,type,message:'Tự phê duyệt thành công.'};
}

export async function logLearnerVideo(input,remote,time=Date.now()){
 const customer=await authenticateLearner(input,remote),date=calendarDayKey(new Date(time).toISOString());
 const plan=get('study_plans',customer.customer_id);
 const handoff=plan?.handoffId?get('plan_handoffs',plan.handoffId):
  all('plan_handoffs',{readonly:true}).find(row=>row.canonicalId===customer.customer_id&&row.lessonStartsAt&&row.status!=='payment_review');
 if(!['ACTIVE','1'].includes(String(customer.status).toUpperCase())||!customer.start_date||
     date<customer.start_date||(customer.end_date&&date>customer.end_date)||
     (handoff?.status==='payment_review'||handoff?.lessonStartsAt&&time<Date.parse(handoff.lessonStartsAt)))fail('Hồ sơ hiện ngoài thời gian học.',403);
 await remote('attendance_logs',{on_conflict:'customer_id,access_date'},'POST',
  {customer_id:customer.customer_id,access_date:date},'resolution=ignore-duplicates,return=minimal').catch(error=>{
   if(error.schemaMissing)fail('Chưa cài bảng chuyên cần. Lượt mở video chưa được ghi nhận.',503);
   throw error;
  });
 return {success:true};
}
