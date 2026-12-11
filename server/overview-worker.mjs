import {getSupabaseHeaders,SUPABASE_URL,all} from './store.mjs';
import {planProducts} from './product-catalog.mjs';
import {computeLearnerOverview,learnerOverviewColumns} from './overview-source.mjs';
import {planServiceRequest} from './plan-service-request.mjs';

async function openedToday(date){
 const read=planServiceRequest(),customers=new Set();
 for(let offset=0;offset<20000;offset+=500){
  const rows=await read('attendance_logs',{select:'customer_id',access_date:'eq.'+date,order:'customer_id.asc',offset,limit:500});
  for(const row of rows)customers.add(row.customer_id);
  if(rows.length<500)return customers;
 }
 throw Error('Chưa đọc hết nhật ký xem video.');
}
export async function refreshLearnerOverview(store){
 if(process.env.PLAN_REMOTE_CATALOG==='0')return;
 const prior=store.failure('learners:v1');
 if(prior?.last_error&&Date.now()-prior.last_attempt_at<60000)return store.read('learners:v1');
 return store.refresh('learners:v1',async()=>{
  const headers=await getSupabaseHeaders();
  return computeLearnerOverview(async(offset,limit)=>{
   const response=await fetch(SUPABASE_URL+'/rest/v1/customers?select='+learnerOverviewColumns+'&order=customer_id.asc&offset='+offset+'&limit='+limit,{headers,signal:AbortSignal.timeout(20000)});
   if(!response.ok)throw Error('Nguồn số liệu học viên HTTP '+response.status);return response.json();
  },planProducts(all('products'),{includeInactive:true}),Date.now(),openedToday);
 },{minInterval:60000}).catch(()=>store.read('learners:v1'));
}
