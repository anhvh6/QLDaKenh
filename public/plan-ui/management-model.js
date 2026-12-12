import {learnerDayKey,learnerOverviewStatus,learnerOpenedToday} from '../learner-cycle-model.js';
import {deletedLearner} from '../learner-progress.js';

const groupNames={
 newToday:'Mới tạo hôm nay', consultation:'Chưa tư vấn', deposit:'Đặt cọc', noPlan:'Chưa có phác đồ',
 expiring:'Sắp hết hạn', active:'Hoạt động', notStarted:'Chưa bắt đầu', expired:'Đã kết thúc',
 hold:'Bảo lưu', other:'Trạng thái khác', deleted:'Đã xóa'
};
const statusFilters={new:'newToday',noPlan:'noPlan',consultation:'consultation',deposit:'deposit',active:'active',expiring:'expiring'};
const inRange=(value,from,to)=>(!from&&!to)||!!value&&(!from||value>=from)&&(!to||value<=to);
const matches=(left,right)=>{
 const normalize=value=>String(value??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/\s+/g,'');
 return normalize(left).includes(normalize(right));
};

export function dashboardGroups(rows,{search,creator,filter,opened,openedIds,from,to,dates,today,cycle,sortCreated}){
 const groups=Object.fromEntries(Object.keys(groupNames).map(key=>[key,[]]));
 const selected=statusFilters[filter];
 for(const row of rows){
  if(search&&![row.customer_name,row.customer_id,row.ma_vd,row.sdt,row.email].some(value=>matches(value,search)))continue;
  if(creator&&row.creator_email!==creator)continue;
  if(opened&&(deletedLearner(row)||!learnerOpenedToday(row,today,openedIds)))continue;
  const created=learnerDayKey(row.created_at);
  if(!inRange(created,from,to))continue;
  const status=learnerOverviewStatus(row,today);
  if(created===today&&status!=='deleted'&&(!selected||selected==='newToday'))groups.newToday.push(row);
  if(selected&&status!==selected)continue;
  if(selected&&cycle&&['consultation','deposit','noPlan'].includes(status)&&!inRange(created,cycle.from,cycle.to))continue;
  const date=status==='deleted'?row.updated_at||row.created_at:['active','notStarted'].includes(status)?row.start_date:row.end_date;
  const range=dates[status];
  if(range&&!inRange(learnerDayKey(date),range.from,range.to))continue;
  groups[status].push(row);
 }
 for(const [key,list] of Object.entries(groups)){
  if(['active','notStarted','expiring','expired'].includes(key)){
   const date=row=>learnerDayKey(key==='notStarted'?row.start_date:row.end_date);
   list.sort((a,b)=>key==='expired'?date(b).localeCompare(date(a)):date(a).localeCompare(date(b)));
  }else list.sort((a,b)=>sortCreated(b)-sortCreated(a));
 }
 return groups;
}

export function progressLabel(row,currentDay){
 const start=learnerDayKey(row.start_date),end=learnerDayKey(row.end_date);
 const derived=start&&end?Math.round((Date.parse(end)-Date.parse(start))/86400000):0;
 const duration=Number(row.duration_days)>0?Number(row.duration_days):derived;
 if(!start||!Number.isFinite(currentDay)||duration<=0||row.end_date==='1970-01-01')return '—';
 return `${Math.min(duration,Math.max(0,currentDay))}/${duration} ngày`;
}

export async function readPlanPages(query){
 const rows=[];
 for(let offset=0;offset<20000;){
  const {data,error}=await query().range(offset,offset+499);
  if(error)throw error;
  if(!Array.isArray(data))throw Error('Nguồn phác đồ trả dữ liệu không hợp lệ.');
  if(!data.length)return rows;
  rows.push(...data);
  offset+=data.length;
 }
 throw Error('Danh sách vượt giới hạn tải dữ liệu.');
}

export function createPlanPagination(React,jsx){
 function Pager({count,page,size,change,label}){
  const last=Math.max(0,Math.ceil(count/size)-1);
  if(!last)return null;
  return jsx.jsxs('nav',{className:'plan-pagination','aria-label':label,children:[
   jsx.jsx('button',{type:'button',className:'btn',disabled:page===0,onClick:()=>change(page-1),children:'Trước'}),
   jsx.jsx('span',{'aria-live':'polite',children:`${page*size+1}–${Math.min(count,(page+1)*size)} / ${count}`}),
   jsx.jsx('button',{type:'button',className:'btn',disabled:page===last,onClick:()=>change(page+1),children:'Sau'})
  ]});
 }
 function Cards({rows,render,label}){
  const [page,change]=React.useState(0);
  const size=24,index=Math.min(page,Math.max(0,Math.ceil(rows.length/size)-1));
  return jsx.jsxs(jsx.Fragment,{children:[
   rows.slice(index*size,(index+1)*size).map(render),
   jsx.jsx(Pager,{count:rows.length,page:index,size,change,label:`Phân trang ${label}`})
  ]});
 }
 return {Pager,Cards};
}

export function planWorkspaceNav(jsx,current,go,can){
 const entries=[
  ['dashboard','Tổng quan'],['management','Học viên','view_students'],['plan-editor','Tạo phác đồ','add_student'],
  ['video-groups','PĐ mẫu','save_template'],['products','Sản phẩm','view_products'],
  ['analytics','Phân tích','view_financials'],['permissions','Phân quyền','manage_admins'],
  ['ad-campaigns','Chiến dịch QC','system_settings']
 ];
 return jsx.jsx('nav',{className:'plan-workspace-nav','aria-label':'QL Phác đồ',children:entries
  .filter(([key,,permission])=>key===current||!permission||can(permission))
  .map(([key,label])=>jsx.jsx('button',{type:'button',className:'btn',onClick:()=>go(key),'aria-current':key===current?'page':undefined,children:label},key))});
}

export function planSourceError(jsx,message,retry){
 return jsx.jsxs('div',{className:'plan-source-status',role:'alert',children:[
  jsx.jsx('span',{children:message}),
  jsx.jsx('button',{type:'button',className:'btn',onClick:retry,children:'Thử lại'})
 ]});
}

export const overviewEntry=()=>new URLSearchParams(location.search).get('overview');

let catalogPending;
export async function readMasterCatalog(){
 if(catalogPending)return catalogPending;
 catalogPending=(async()=>{
  const response=await fetch('/api/plans/catalog',{cache:'no-store',signal:AbortSignal.timeout(20000)});
  const data=await response.json();
  if(!response.ok||!Array.isArray(data.tasks)||data.warning)
   throw Error(data.warning||data.error||'Chưa tải được nhóm video.');
  return data.tasks.filter(row=>!row.is_deleted&&row.video_date);
 })().finally(()=>{catalogPending=null;});
 return catalogPending;
}

export function openWorkspaceLearner(id){
 if(window.parent!==window)window.parent.postMessage({type:'qld:learner-profile',id},location.origin);
}
