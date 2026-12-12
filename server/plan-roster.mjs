import {learnerDayKey} from '../public/learner-cycle-model.js';
import {dashboardGroups} from '../public/plan-ui/management-model.js';
import {managementRoster,normalizeRosterRow} from '../public/plan-ui/roster-model.js';
import {all,kindsRevision} from './store.mjs';
import {planProducts} from './product-catalog.mjs';
import {cachedDirectoryLearners,learnerDirectoryTtl,refreshDirectoryLearners} from './learner-directory-source.mjs';
import {refreshLearnerOverview} from './overview-worker.mjs';
import {summarizeLearnerOverview} from './overview-source.mjs';
import {fail} from './domain.mjs';

const cardSize=24,tableSize=50;
const listFields='id,customer_id,customer_name,sdt,email,dia_chi,ma_vd,trang_thai,trang_thai_gan,status,start_date,end_date,duration_days,video_date,is_customized,created_at,updated_at,is_deposit,deposit_amount,is_consultation,gia_tien,creator_email'.split(',');
const itemFields='id_sp,ten_sp,so_luong,don_gia,gia_ban,gia_nhap,thanh_tien'.split(',');
const project=(row,fields)=>Object.fromEntries(fields.filter(field=>row[field]!==undefined).map(field=>[field,row[field]]));
const projectRow=row=>({...project(row,listFields),san_pham:row.san_pham.map(item=>project(item,itemFields))});
let prepared;
let writeRevision=0,refreshedRevision=0,writeRefresh;
let retryWriteAt=0;

export function planRosterChanged(){
 writeRevision++;
 retryWriteAt=0;
}

async function refreshWrittenSnapshot(){
 while(refreshedRevision!==writeRevision&&Date.now()>=retryWriteAt){
  if(!writeRefresh){
   const revision=writeRevision;
   writeRefresh=refreshDirectoryLearners({force:true}).then(source=>{
    if(source&&!source.refreshFailed&&!source.stale)refreshedRevision=revision;
    else if(revision===writeRevision)retryWriteAt=Date.now()+2000;
    return source;
   }).finally(()=>{writeRefresh=null;});
  }
  const source=await writeRefresh;
  if(!source||source.refreshFailed||source.stale)break;
 }
}

async function readSnapshot(store,retry){
 if(process.env.PLAN_REMOTE_CATALOG==='0')return {rows:[],today:learnerDayKey(Date.now()),...await summarizeLearnerOverview([],[],Date.now())};
 const refreshingWrite=refreshedRevision!==writeRevision;
 if(refreshingWrite)await refreshWrittenSnapshot();
 const cached=cachedDirectoryLearners();
 const source=!cached||retry?await refreshDirectoryLearners({minInterval:retry?10000:learnerDirectoryTtl}):cached;
 if(!source?.rows)fail('Không tải được danh sách học viên từ Supabase.',503);
 const today=learnerDayKey(Date.now());
 const existing=store.read('learners:v1');
 const refresh=()=>refreshLearnerOverview(store,{retry,source});
 const current=existing?.sourceRevision===String(source.updatedAt)&&existing.today===today;
 const waitForRefresh=refreshingWrite&&!source.refreshFailed||retry||!existing;
 const aggregate=current?existing:waitForRefresh?await refresh():existing;
 if(!current&&!waitForRefresh)void refresh().catch(()=>{});
 if(cached&&!retry&&Date.now()-cached.updatedAt>=learnerDirectoryTtl&&refreshedRevision===writeRevision){
  void refreshDirectoryLearners().then(next=>next&&refreshLearnerOverview(store,{source:next})).catch(()=>{});
 }
 const validAggregate=aggregate?.today===today&&aggregate.sourceRevision===String(source.updatedAt);
 const revision=[source.updatedAt,today,aggregate?.today===today?aggregate.updatedAt:0,kindsRevision(['products'])].join('|');
 if(prepared?.revision!==revision){
  const products=planProducts(all('products'),{includeInactive:true});
  const rows=source.rows.map(normalizeRosterRow);
  const attendance=new Set(aggregate?.today===today?aggregate.openedLearnerIds:[]);
  const summary=await summarizeLearnerOverview(rows,products,Date.now(),()=>attendance);
  prepared={revision,rows,products,stats:summary.stats,openedIds:new Set(summary.openedLearnerIds)};
 }
 return {...prepared,today,stale:source.stale||source.refreshFailed||refreshedRevision!==writeRevision,
  attendanceWarning:validAggregate?aggregate.attendanceWarning:aggregate?.attendanceWarning||'Số lượt mở bài đang dùng dữ liệu gần nhất.'};
}
function page(rows,index,size){
 const current=Math.min(index,Math.max(0,Math.ceil(rows.length/size)-1));
 return {rows:rows.slice(current*size,(current+1)*size).map(projectRow),page:current,count:rows.length};
}
function ranges(params){
 const date=key=>learnerDayKey(params.get(key)).slice(0,10);
 return {from:date('from'),to:date('to')};
}
export async function readPlanRoster(store,params,canViewFinance){
 const snapshot=await readSnapshot(store,params.get('retry')==='1');
 const {rows,stats={},products=[],today,stale,attendanceWarning,openedIds}=snapshot;
 const index=Math.max(0,Math.min(10000,parseInt(params.get('page'),10)||0));
 const search=(params.get('search')||'').slice(0,200),filter=params.get('filter')||'';
 const dates=Object.fromEntries(['expiring','active','notStarted','expired','deleted'].map(group=>[group,{
  from:learnerDayKey(params.get(group+'From')),to:learnerDayKey(params.get(group+'To'))
 }]));
 if(params.get('view')==='management'){
  const result=managementRoster(rows,products,{search,filter,today,...ranges(params)});
  return {...page(result.rows,index,tableSize),stats:{...result.stats,profit:canViewFinance?result.stats.profit:0},colors:result.colors,stale};
 }
 const groups=dashboardGroups(rows,{...ranges(params),search,filter,creator:params.get('creator'),
  opened:params.get('opened')==='1',openedIds,dates,today,sortCreated:row=>Date.parse(row.created_at)||0});
 const group=params.get('group');
 if(group&&Object.hasOwn(groups,group))return page(groups[group],index,cardSize);
 return {stats:{...stats,profit:canViewFinance?stats.profit:0},stale,attendanceWarning,
  groups:Object.fromEntries(Object.entries(groups).map(([key,list])=>[key,
   ['expired','deleted'].includes(key)?{rows:[],page:0,count:list.length}:page(list,0,cardSize)]))};
}

export function planCatalogGroups(tasks,source){
 const active=new Map(),groups=new Map();
 for(const row of source?.rows||[]){
  const date=learnerDayKey(row.video_date);
  if(row.status==='ACTIVE'&&date)active.set(date,(active.get(date)||0)+1);
 }
 for(const task of tasks){
  if(!task.video_date||task.day>30)continue;
  const date=task.video_date;
  if(!groups.has(date))groups.set(date,{video_date:date,video_date_key:date,nhom:task.nhom||'',
   total_tasks:0,mandatory_tasks:0,optional_tasks:0,active_students:source?active.get(date)||0:null,days:new Set()});
  const group=groups.get(date);
  group.total_tasks++;
  group.days.add(task.day);
  if(/bắt buộc|bat buoc/i.test(task.type))group.mandatory_tasks++;
  else group.optional_tasks++;
 }
 return [...groups.values()].map(({days,...group})=>({...group,total_days:days.size}))
  .sort((a,b)=>a.video_date_key.localeCompare(b.video_date_key));
}
