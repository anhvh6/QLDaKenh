import {deletedLearner,heldEndDate} from './learner-progress.js';
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'});
export const learnerDayKey=value=>{if(!value)return '';const s=String(value);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m)return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');const d=new Date(value);return Number.isFinite(d.getTime())?dayFormat.format(d):'';};
const dayNumber=value=>Date.parse(learnerDayKey(value)+'T00:00:00+07:00')/86400000;
const parsed=value=>{if(typeof value==='string')try{return JSON.parse(value);}catch{return null;}return value;};
const normalize=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
export function learnerOverviewStatus(row,today){
 if(deletedLearner(row))return 'deleted';
 if(row.end_date===heldEndDate)return 'hold';
 const hasPlan=row.is_customized===true||!!String(row.video_date||row.Video_date||'').trim();
 const eligible=['ACTIVE','1',''].includes(String(row.status??'').toUpperCase());
 const start=dayNumber(row.start_date),end=dayNumber(row.end_date),current=Number.isFinite(start)?Math.floor(dayNumber(today)-start)+1:1;
 const left=Number.isFinite(end)?Math.ceil(end-dayNumber(today)):(Number(row.duration_days)||30)-Math.max(0,current);
 if(eligible&&hasPlan&&current>=1&&left>5)return 'active';
 if(row.is_consultation)return 'consultation';
 if(row.is_deposit)return 'deposit';
 if(!hasPlan)return 'noPlan';
 if(!eligible)return 'other';
 if(current<1)return 'notStarted';
 if(left<0)return 'expired';
 return 'expiring';
}
export function learnerOpenedToday(row,today,attended){
 const raw=parsed(row.raw_backup)||{};
 return !!(attended?.has(row.customer_id)||(Array.isArray(raw.video_open_dates)&&raw.video_open_dates.includes(today))||
  raw.last_video_open_time&&learnerDayKey(raw.last_video_open_time)===today);
}
export function learnerCycleSummary(customers,products,time=Date.now(),attended=new Set()){
 const today=learnerDayKey(time),[year,month,day]=today.split('-').map(Number),start=new Date(Date.UTC(year,month-1-(day<15?1:0),15)),end=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,14));const from=start.toISOString().slice(0,10),to=end.toISOString().slice(0,10),stats={new:0,noPlan:0,consultation:0,deposit:0,active:0,expiring:0,total:0,opened:0,profit:0};
 const map=new Map();for(const p of products){if(p.id_sp)map.set(String(p.id_sp).trim(),p);if(p.ten_sp)map.set('NAME:'+normalize(p.ten_sp),p);}
 for(const c of customers){
  const status=learnerOverviewStatus(c,today);
  if(status==='deleted')continue;
  stats.total++;
  const created=learnerDayKey(c.created_at),inCycle=created>=from&&created<=to;
  if(created===today)stats.new++;
  if(['active','expiring'].includes(status)||inCycle&&['consultation','deposit','noPlan'].includes(status))stats[status]++;
  if(learnerOpenedToday(c,today,attended))stats.opened++;
  if(inCycle){let cost=0,revenue=0;for(const i of (Array.isArray(parsed(c.san_pham))?parsed(c.san_pham):[])){const qty=Number(i.so_luong)||0;if(qty<=0)continue;const p=map.get(String(i.id_sp||'').trim())||map.get('NAME:'+normalize(i.ten_sp));cost+=(Number(i.gia_nhap??p?.gia_nhap)||0)*qty;revenue+=(Number(i.don_gia??i.gia_ban??p?.gia_ban)||0)*qty;}stats.profit+=((Number(c.gia_tien)||0)>0?Number(c.gia_tien):revenue)+(c.is_deposit?Number(c.deposit_amount)||0:0)-cost;}
 }return {stats,from,to,today};
}
