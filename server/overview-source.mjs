import {learnerCycleSummary,learnerOpenedToday} from '../public/learner-cycle-model.js';
import {deletedLearner} from '../public/learner-progress.js';
import {calendarDayKey} from '../public/calendar-model.js';
export async function computeLearnerOverview(readPage,products,time=Date.now(),readAttendance){
 const rows=[];for(let offset=0;offset<100000;offset+=500){
  const batch=await readPage(offset,500);if(!Array.isArray(batch))throw Error('Nguồn số liệu chưa trả danh sách hợp lệ.');
  rows.push(...batch);
  if(batch.length<500){
   return summarizeLearnerOverview(rows,products,time,readAttendance);
  }
 }
 throw Error('Chưa tổng hợp hết dữ liệu; giữ kết quả lần cập nhật trước.');
}
export async function summarizeLearnerOverview(rows,products,time,readAttendance){
 const data=rows.map(c=>({...c,is_customized:c.is_customized===1||c.is_customized===true,
  raw_backup:{video_open_dates:c.video_open_dates,last_video_open_time:c.last_video_open_time}}));
 let attended,attendanceWarning;
 if(readAttendance){
  try{attended=await readAttendance(calendarDayKey(new Date(time).toISOString()));}
  catch{attendanceWarning='Chưa đọc được bảng chuyên cần. Chỉ tính lượt mở đã ghi trong dữ liệu cũ.';}
 }
 const result=learnerCycleSummary(data,products,time,attended);
 const openedLearnerIds=data.filter(row=>!deletedLearner(row)&&learnerOpenedToday(row,result.today,attended)).map(row=>row.customer_id).filter(Boolean);
 return {...result,openedLearnerIds,sourceRows:rows.length,learnerCount:result.stats.total,...(attendanceWarning?{attendanceWarning}:{})};
}
