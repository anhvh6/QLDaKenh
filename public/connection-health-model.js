import {facebookPermissionMessage,isFacebookPermission,isInvalidGrant} from './connection-errors.js';

const labels={
 auth_required:['Cần kết nối lại','failed'],
 permission_required:['Thiếu quyền API','blocked'],
 rate_limited:['Đang giới hạn API','blocked'],
 temporary_error:['Lỗi kết nối tạm thời','blocked'],
 error:['Kiểm tra API thất bại','failed']
};
export const connectionInProgress=c=>['connecting','reconnecting'].includes(c.status)||['connecting','reconnecting','waiting_key','waiting_qr'].includes(c.listenerState);

export function connectionState(c,at=Date.now()){
 const profile=c.connectionCheck;
 const publishing=c.publishingCheck;
 const newerPublish=!profile||Date.parse(publishing?.checkedAt)>=Date.parse(profile.checkedAt);
 const facebookPermission=c.provider==='facebook'&&[profile,c.oauthError,...(c.health?.checks||[]).filter(x=>x.status==='error')].some(error=>error&&(isFacebookPermission(error)||error.message===facebookPermissionMessage));
 let status,check=profile;
 if(profile?.status==='auth_required'||isInvalidGrant(profile)||isInvalidGrant(c.oauthError)||/đã hết hạn|expired|revoked/i.test(c.oauthError||''))status='auth_required';
 else if(newerPublish&&(publishing?.status==='auth_required'||isInvalidGrant(publishing))){status='auth_required';check=publishing;}
 else if(facebookPermission)status='permission_required';
 else if(profile&&profile.status!=='ok')status=profile.status;
 if(status){
  const [label,tone]=labels[status]||labels.error;
  return {label,tone,check,status};
 }
 if(c.health?.checks?.some(x=>x.status==='error'))return {label:'Một số chức năng bị lỗi',tone:'blocked',check};
 if(profile?.status==='ok'&&at-Date.parse(profile.checkedAt)<86400000)return {label:'API hoạt động',tone:'connected',check};
 return {label:'Chưa kiểm tra gần đây',tone:'pending',check};
}
