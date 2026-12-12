import {learnerDayKey,learnerOverviewStatus} from '../learner-cycle-model.js';
import {deletedLearner} from '../learner-progress.js';

const normalize=value=>String(value??'').toLowerCase().normalize('NFD')
 .replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
export const planSearch=(value,query)=>normalize(value).replace(/đ/g,'d').replace(/ /g,'')
 .includes(normalize(query).replace(/đ/g,'d').replace(/ /g,''));
const blank=value=>!String(value??'').trim();

export function planProductsByKey(products){
 const map=new Map();
 for(const product of products||[]){
  if(product?.id_sp)map.set(String(product.id_sp).trim(),product);
  if(product?.ten_sp)map.set('NAME:'+normalize(product.ten_sp),product);
 }
 return map;
}
export function planLearnerFinance(row,products,map=planProductsByKey(products)){
 let cost=0,revenue=0;
 for(const item of Array.isArray(row?.san_pham)?row.san_pham:[]){
  const quantity=Number(item.so_luong)||0;
  if(quantity<=0)continue;
  const product=map.get(String(item.id_sp||'').trim())||map.get('NAME:'+normalize(item.ten_sp));
  cost+=(Number(item.gia_nhap??product?.gia_nhap)||0)*quantity;
  revenue+=(Number(item.don_gia??item.gia_ban??product?.gia_ban)||0)*quantity;
 }
 revenue=(Number(row?.gia_tien)>0?Number(row.gia_tien):revenue)+(row?.is_deposit?Number(row.deposit_amount)||0:0);
 return {revenue,cost,profit:revenue-cost,hasVon:cost>0};
}
export function planUnassigned(row){
 if(!row||typeof row!=='object')return String(row??'')==='0'||normalize(row).includes('chua gan');
 const assigned=String(row.trang_thai??'');
 return assigned==='0'||assigned!=='1'&&normalize(row.trang_thai_gan).includes('chua gan');
}
export function planLearnerColor(row,cost){
 const status=String(row.trang_thai??'');
 if(status==='0')return blank(row.email)?'orange':'green';
 if(status==='1'&&cost){
  if(blank(row.dia_chi))return 'gray';
  if(blank(row.ma_vd))return 'brown';
 }
 return null;
}
export function normalizeRosterRow(row){
 let products=row.san_pham;
 if(typeof products==='string'){
  try{products=JSON.parse(products);}catch{products=[];}
 }
 return {...row,trang_thai:Number(row.trang_thai||0),is_customized:row.is_customized===1||row.is_customized===true,
  customer_name:String(row.customer_name||'').toUpperCase(),email:String(row.email||'').trim().toLowerCase(),
  san_pham:Array.isArray(products)?products.filter(item=>item&&typeof item==='object'):[],creator_email:row.creator_email||''};
}

export function managementRoster(rows,products,{search,from,to,filter,today}){
 const stats={total:0,notAssigned:0,missingMVD:0,noPlan:0,profit:0};
 const colors={orange:0,green:0,gray:0,brown:0};
 const map=planProductsByKey(products),matches=[];
 for(const row of rows){
  if(deletedLearner(row))continue;
  if(search&&![row.customer_name,row.ma_vd,row.sdt,row.email,row.customer_id].some(value=>planSearch(value,search)))continue;
  const date=learnerDayKey(row.created_at);
  if((from||to)&&(!date||from&&date<from||to&&date>to))continue;
  const finance=planLearnerFinance(row,products,map),color=planLearnerColor(row,finance.cost);
  const unassigned=planUnassigned(row),noPlan=learnerOverviewStatus(row,today)==='noPlan';
  stats.total++;
  stats.notAssigned+=Number(unassigned);
  stats.missingMVD+=Number(row.san_pham.length>0&&blank(row.ma_vd));
  stats.noPlan+=Number(noPlan);
  stats.profit+=finance.profit;
  if(color)colors[color]++;
  const selected={
   color_orange:color==='orange',color_green:color==='green',color_gray:color==='gray',color_brown:color==='brown',
   chua_gan:unassigned,phac_do:noPlan,email:blank(row.email),sdt:blank(row.sdt),dia_chi:blank(row.dia_chi),
   ma_vd:blank(row.ma_vd),missing_mvd:row.san_pham.length>0&&blank(row.ma_vd),
   co_dc_chua_mvd:!blank(row.dia_chi)&&blank(row.ma_vd),co_mail_chua_gan:!blank(row.email)&&unassigned
  };
  if(!Object.hasOwn(selected,filter)||selected[filter])matches.push(row);
 }
 matches.sort((a,b)=>(Date.parse(b.start_date)||Date.parse(b.created_at)||0)-
  (Date.parse(a.start_date)||Date.parse(a.created_at)||0)||String(a.customer_id).localeCompare(String(b.customer_id)));
 return {rows:matches,stats,colors};
}
