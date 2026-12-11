import {facebookPermissionMessage,isFacebookPermission,isInvalidGrant} from './connection-errors.js';

const labels={
 auth_required:['Cần kết nối lại','failed'],
 permission_required:['Thiếu quyền API','blocked'],
 quota_exhausted:['Hết credits API','blocked'],
 rate_limited:['Đang giới hạn API','blocked'],
 temporary_error:['Lỗi kết nối tạm thời','blocked'],
 error:['Kiểm tra API thất bại','failed']
};
export const connectionInProgress=c=>['connecting','reconnecting'].includes(c.status)||['connecting','reconnecting','waiting_key','waiting_qr'].includes(c.listenerState);

const freshnessMs=24*60*60*1000;
export function currentHealthReport(c,at=Date.now()){
 const checkedAt=Date.parse(c.health?.checkedAt);
 return c.mode==='api'&&(c.status==='connected'||c.provider==='zalo_personal'&&c.status==='error')&&
  Number.isFinite(checkedAt)&&at-checkedAt<freshnessMs&&
  (!c.authSessionAt||checkedAt>=Date.parse(c.authSessionAt));
}

export function connectionState(c,at=Date.now()){
 const profile=c.connectionCheck,publishing=c.publishingCheck;
 const checks=currentHealthReport(c,at)?c.health.checks||[]:[];
 const failures=checks.filter(item=>item.status==='error'&&item.severity!=='warning'&&item.key!=='profile'&&item.key!=='sync');
 const newerPublish=!profile||Date.parse(publishing?.checkedAt)>=Date.parse(profile.checkedAt);
 const facebookPermission=c.provider==='facebook'&&[profile,c.oauthError].some(error=>error&&(isFacebookPermission(error)||error.message===facebookPermissionMessage));
 let status,check=profile;
 const profileFailure=checks.find(item=>item.key==='profile'&&item.status==='error');
 if(profile?.status==='auth_required'||isInvalidGrant(profile)||isInvalidGrant(c.oauthError)||/đã hết hạn|expired|revoked/i.test(c.oauthError||''))status='auth_required';
 else if(newerPublish&&(publishing?.status==='auth_required'||isInvalidGrant(publishing))){status='auth_required';check=publishing;}
 else if(facebookPermission)status='permission_required';
 else if(profile&&profile.status!=='ok')status=profile.status;
 else if(c.provider==='zalo_personal'&&c.listenerState==='listening')return {label:'Đang nhận tin',tone:'connected',check};
 else if(c.provider==='zalo_personal')return {label:'Phiên chưa hoạt động',tone:'failed',check};
 else if(!profile&&profileFailure){status=profileFailure.failure||'error';check=profileFailure;}
 else if(failures.some(item=>item.failure==='quota_exhausted')){
  status='quota_exhausted';check=failures.find(item=>item.failure===status);
 }
 if(status){
  const [label,tone]=labels[status]||labels.error;
  return {label,tone,check,status};
 }
 if(failures.length)return {label:'Một số chức năng bị lỗi',tone:'blocked',check};
 if(profile?.status==='ok'&&at-Date.parse(profile.checkedAt)<freshnessMs)return {label:'API hoạt động',tone:'connected',check};
 return {label:'Chưa kiểm tra gần đây',tone:'pending',check};
}
