import {learnerCycleSummary} from '../public/learner-cycle-model.js';
import {calendarDayKey} from '../public/calendar-model.js';
export async function computeLearnerOverview(readPage,products,time=Date.now(),readAttendance){
 const rows=[];for(let offset=0;offset<100000;offset+=500){
  const batch=await readPage(offset,500);if(!Array.isArray(batch))throw Error('Nguồn số liệu chưa trả danh sách hợp lệ.');
  rows.push(...batch);
  if(batch.length<500){
   const data=rows.map(c=>({...c,raw_backup:{video_open_dates:c.video_open_dates,last_video_open_time:c.last_video_open_time}}));
   let attended,attendanceWarning;
   if(readAttendance){
    try{attended=await readAttendance(calendarDayKey(new Date(time).toISOString()));}
    catch{attendanceWarning='Chưa đồng bộ được nhật ký mở video mới.';}
   }
   const result=learnerCycleSummary(data,products,time,attended);
   return {...result,sourceRows:rows.length,learnerCount:result.stats.total,...(attendanceWarning?{attendanceWarning}:{})};
  }
 }
 throw Error('Chưa tổng hợp hết dữ liệu; giữ kết quả lần cập nhật trước.');
}
export const learnerOverviewColumns='customer_id,status,created_at,start_date,end_date,duration_days,video_date,is_consultation,is_deposit,deposit_amount,san_pham,gia_tien,raw_backup->video_open_dates,raw_backup->last_video_open_time';
