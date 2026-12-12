import {all,getSupabaseHeaders,SUPABASE_URL} from './store.mjs';
import {planProducts} from './product-catalog.mjs';
import {summarizeLearnerOverview} from './overview-source.mjs';
import {learnerDirectoryTtl,refreshDirectoryLearners} from './learner-directory-source.mjs';
import {planActionRequest,planServiceRequest} from './plan-service-request.mjs';

async function openedToday(date){
 const read=process.env.SUPABASE_SERVICE_ROLE_KEY?planServiceRequest():planActionRequest(SUPABASE_URL,await getSupabaseHeaders());
 const customers=new Set();
 for(let offset=0;offset<20000;offset+=500){
  const rows=await read('attendance_logs',{select:'customer_id',access_date:'eq.'+date,order:'customer_id.asc',offset,limit:500});
  for(const row of rows)customers.add(row.customer_id);
  if(rows.length<500)return customers;
 }
 throw Error('Chưa đọc hết nhật ký xem video.');
}
export async function refreshLearnerOverview(store,{retry=false,source:provided}={}){
 if(process.env.PLAN_REMOTE_CATALOG==='0')return;
 const key='learners:v1',prior=store.failure(key),interval=retry?10000:learnerDirectoryTtl;
 if(prior?.last_error&&Date.now()-prior.last_attempt_at<interval)return store.read(key);
 const source=provided||await refreshDirectoryLearners({minInterval:interval});
 return store.refresh(key,async()=>{
  if(!source||source.refreshFailed||source.stale)throw Error('Không kết nối được nguồn học viên Supabase.');
  return summarizeLearnerOverview(source.rows,planProducts(all('products'),{includeInactive:true}),Date.now(),openedToday);
 },{revision:source?.updatedAt||'',minInterval:interval}).catch(()=>store.read(key));
}
