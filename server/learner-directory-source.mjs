import {planServiceRequest} from './plan-service-request.mjs';
import {deletedLearner} from '../public/learner-progress.js';
import {createHash} from 'node:crypto';
import {db,getSupabaseHeaders,SUPABASE_URL,all,get,put,kindsRevision} from './store.mjs';
import {createAggregateStore} from './overview-cache.mjs';
const aggregates=createAggregateStore(db),key='customer-directory:learners:v2',previousKey='customer-directory:learners:v1';
export const learnerDirectoryTtl=30000;
let attemptedAt=0,lastError='',pending=null;
let journeyCache;
export const learnerDirectoryColumns='id,customer_id,customer_name,sdt,email,pending_email,dia_chi,status,is_deposit,deposit_amount,is_consultation,start_date,end_date,duration_days,video_date,is_customized,gia_tien,san_pham,created_at,updated_at,ma_vd,trang_thai,trang_thai_gan';
const backupFields=['video_open_dates','last_video_open_time','creator_email'];
const storedColumns=[...learnerDirectoryColumns.split(','),...backupFields];
export const learnerDirectoryId=id=>'learner_'+createHash('sha256').update(String(id)).digest('hex').slice(0,32);
export async function readAllDirectoryLearners(readPage){
 const rows=[],ids=new Set();let offset=0;
 while(offset<100000){
  const batch=await readPage(offset,500);
  if(!Array.isArray(batch))throw Error('Nguồn học viên chưa trả danh sách hợp lệ.');
  if(!batch.length)return rows;
  for(const row of batch){if(!row.customer_id||ids.has(row.customer_id))throw Error('Mã học viên bị thiếu hoặc trùng; giữ bản đồng bộ đầy đủ trước đó.');ids.add(row.customer_id);rows.push(Object.fromEntries(storedColumns.filter(k=>row[k]!==undefined).map(k=>[k,row[k]])));}
  offset+=batch.length;
 }
 throw Error('Chưa đọc hết nguồn học viên; không thay thế dữ liệu đầy đủ.');
}
async function sourcePages(){
 const select=[learnerDirectoryColumns,...backupFields.map(field=>'raw_backup->'+field)].join(','),order='customer_id.asc,id.asc';
 if(process.env.SUPABASE_SERVICE_ROLE_KEY){
  const request=planServiceRequest();
  return (offset,limit)=>request('customers',{select,order,offset,limit});
 }
 const headers=await getSupabaseHeaders();
 return async (offset,limit)=>{
  const url=SUPABASE_URL+'/rest/v1/customers?'+new URLSearchParams({select,order,offset,limit});
  const response=await fetch(url,{headers,signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Nguồn học viên HTTP '+response.status);
  return response.json();
 };
}
export function cachedDirectoryLearners(){
 const current=aggregates.read(key);
 if(current)return current;
 const previous=aggregates.read(previousKey);
 return previous&&{...previous,stale:true,refreshFailed:!!lastError};
}
export async function refreshDirectoryLearners({readPage,force=false,minInterval=learnerDirectoryTtl}={}){
 if(process.env.PLAN_REMOTE_CATALOG==='0'&&!readPage)return null;
 if(pending){
  if(!force)return pending;
  await pending;
  return refreshDirectoryLearners({readPage,force,minInterval});
 }
 if(!force&&Date.now()-attemptedAt<minInterval)return cachedDirectoryLearners();
 attemptedAt=Date.now();
 pending=aggregates.refresh(key,async()=>{
  const rows=await readAllDirectoryLearners(readPage||await sourcePages());
  if(!rows.length&&cachedDirectoryLearners()?.sourceRows)throw Error('Nguồn học viên trả rỗng; giữ bản đầy đủ.');
  lastError='';return {rows,sourceRows:rows.length,learnerCount:rows.filter(r=>!deletedLearner(r)).length};
 },{minInterval:force?0:minInterval}).catch(()=>{lastError='Chưa cập nhật được nguồn QL Phác đồ. Đang giữ dữ liệu đồng bộ gần nhất.';return cachedDirectoryLearners();}).finally(()=>pending=null);
 return pending;
}
export async function directoryLearnerSource(){
 if(process.env.PLAN_REMOTE_CATALOG==='0')return {rows:[],disabled:true,ready:true,learnerCount:0,updatedAt:null};
 const cached=cachedDirectoryLearners();if(cached){void refreshDirectoryLearners();return {...cached,ready:true,error:lastError|| (cached.refreshFailed?'Chưa cập nhật được nguồn QL Phác đồ. Đang giữ bản đồng bộ gần nhất.':'')};}
 const result=await refreshDirectoryLearners();return result?{...result,ready:true,error:lastError}:{rows:[],ready:false,learnerCount:0,error:lastError||'Chưa đồng bộ được dữ liệu QL Phác đồ.'};
}
export function mapDirectoryLearner(row,id,previous={}){
 return {...previous,id,customer_id:row.customer_id,planCustomerId:row.customer_id,origin:'taophacdo',name:row.customer_name||previous.name||row.customer_id,phone:previous.phone||row.sdt||'',email:previous.email||row.email||'',address:previous.address||row.dia_chi||'',status:row.status,learnerDeleted:false,learnerHold:row.end_date==='1970-01-01',is_deposit:row.is_deposit,deposit_amount:row.deposit_amount,is_consultation:row.is_consultation,start_date:row.start_date,end_date:row.end_date,duration_days:row.duration_days,video_date:row.video_date,is_customized:row.is_customized,gia_tien:row.gia_tien,san_pham:row.san_pham,remoteUpdatedAt:row.updated_at,tags:previous.tags||[]};
}
export function directoryCanonicalLinks(customers,plans=[],canonicalIds=null){
 const links=new Map(),assigned=new Map(),validIds=new Set(customers.filter(c=>!c.mergedInto&&!c.deletedAt&&!c.purgePending).map(c=>c.id));
 const assign=(canonical,id)=>{if(!canonical||canonicalIds&&!canonicalIds.has(String(canonical))||links.has(String(canonical))||assigned.has(id)&&assigned.get(id)!==String(canonical))return;links.set(String(canonical),id);assigned.set(id,String(canonical));};
 for(const c of customers){if(!validIds.has(c.id))continue;for(const id of [c.planCustomerId,c.customer_id])assign(id,c.id);}
 for(const p of plans)if(p.customerId&&validIds.has(p.customerId))for(const id of [p.customer?.customer_id,p.id])assign(id,p.customerId);
 return links;
}

export function mergeDirectoryLearners(source,remoteRows){
 const links=directoryCanonicalLinks(source.customers,source.study_plans,new Set(remoteRows.map(r=>String(r.customer_id)))),customers=new Map(source.customers.map(c=>[c.id,c])),represented=new Set();
 for(const row of remoteRows){if(deletedLearner(row)){const id=links.get(String(row.customer_id));if(id&&customers.has(id))customers.set(id,{...customers.get(id),status:'DELETED',learnerDeleted:true});continue;}const id=links.get(String(row.customer_id))||learnerDirectoryId(row.customer_id),previous=customers.get(id);if(previous?.mergedInto||previous?.purgePending)continue;customers.set(id,mapDirectoryLearner(row,id,previous));represented.add(id);}
 return {...source,customers:[...customers.values()],remoteLearnerIds:represented,chatPlanSummaries:[...(source.chatPlanSummaries||[]),...[...represented].map(id=>customers.get(id)).filter(c=>c.video_date||c.is_customized).map(c=>({customerId:c.id,startDate:c.start_date,endDate:c.end_date,status:c.status}))]};
}
// Opening a verified source-only learner creates a lightweight local identity on demand.
// It does not copy all 898 learners into every chat snapshot or create conversations.
export function materializeDirectoryLearner(user,id){
 if(!/^learner_[a-f0-9]{32}$/.test(id)||!['owner','manager'].includes(user.role))return null;
 const row=cachedDirectoryLearners()?.rows?.find(r=>!deletedLearner(r)&&learnerDirectoryId(r.customer_id)===id);if(!row)return null;
 const links=directoryCanonicalLinks(all('customers'),all('study_plans'),new Set(cachedDirectoryLearners().rows.map(r=>String(r.customer_id)))),existing=links.get(String(row.customer_id));if(existing)return get('customers',existing);
 return put('customers',mapDirectoryLearner(row,id,{createdBy:user.id}));
}

export async function journeyLearnerSource(user){
 if(!['owner','manager'].includes(user.role))return null;
 const source=await directoryLearnerSource();
 const revision=[source.updatedAt,kindsRevision(['customers','study_plans'])].join('|');
 if(journeyCache?.revision!==revision){
  const merged=mergeDirectoryLearners({customers:all('customers',{readonly:true}),study_plans:all('study_plans',{readonly:true})},source.rows);
  const fields=['id','customer_id','name','phone','origin','status','is_deposit','deposit_amount','is_consultation','start_date','end_date','video_date','is_customized','learnerHold','learnerDeleted'];
  const learners=merged.customers.filter(c=>merged.remoteLearnerIds.has(c.id)||c.learnerDeleted&&c.status==='DELETED')
   .map(c=>Object.fromEntries(fields.filter(key=>c[key]!==undefined).map(key=>[key,c[key]])));
  journeyCache={revision,learners};
 }
 return {learners:journeyCache.learners,ready:source.ready,disabled:!!source.disabled,learnerCount:source.ready?source.learnerCount:null,
  updatedAt:source.updatedAt||null,error:source.error||'',stale:!!source.stale};
}
