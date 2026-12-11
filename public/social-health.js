import {socialOperations,socialOperationLabels,socialOperationNotes} from './social-capabilities.js';
import {connectionInProgress,connectionState,currentHealthReport} from './connection-health-model.js';
import {connectionErrorMessage,facebookPermissionMessage,googleReconnectMessage} from './connection-errors.js';
const stamp=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('vi-VN'):'';
const escape=value=>String(value||'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export function connectionNeedsReconnect(c){
 if(c.mode!=='api'||c.status==='disconnected'||connectionInProgress(c))return false;
 if(c.provider==='zalo_personal')return c.status==='error'||c.status==='connected'&&c.listenerState!=='listening';
 const {status}=connectionState(c);
 return status==='auth_required'||c.provider==='facebook'&&status==='permission_required';
}
export function connectionHealthBadge(c){
 if(c.status==='disconnected')return '<span class="badge disconnected">Đã ngắt</span>';
 if(c.mode==='demo')return '<span class="badge demo">Dữ liệu mẫu</span>';
 if(c.mode==='assisted')return '<span class="badge assisted">Hỗ trợ thủ công</span>';
 if(connectionInProgress(c))return '<span class="badge pending">Đang kết nối</span>';
 const state=connectionState(c);
 if(c.status==='connected'||connectionNeedsReconnect(c))return `<span class="badge ${state.tone}">${escape(state.label)}</span>`;
 return '<span class="badge configured">Chưa xác thực</span>';
}
export function connectionHealthSummary(c){
 if(c.mode!=='api'||c.status==='disconnected')return '';
 const {status,check}=connectionState(c),profile=c.connectionCheck,publishing=c.publishingCheck;
 let message='';
 if(status==='auth_required'){
  message=['youtube','blogger'].includes(c.provider)?googleReconnectMessage:'Phiên truy cập không còn hợp lệ. Hãy kết nối lại kênh để cấp quyền.';
 }else if(c.provider==='facebook'&&status==='permission_required'){
  message=facebookPermissionMessage;
 }else if(status){
  message=connectionErrorMessage(c.provider,check);
 }
 const webhook=currentHealthReport(c)&&c.health.checks?.find(item=>item.key==='webhook'&&item.severity==='warning');
 const posting=tiktokPostingNotice(c);
 return `<div class="channel-health-summary">${posting?`<span>${escape(posting)}</span>`:''}${webhook?'<span>Webhook lỗi tạm thời · Hệ thống vẫn có đường đọc định kỳ.</span>':''}${profile?.checkedAt?`<span>Kiểm tra kết nối: ${escape(stamp(profile.checkedAt))}</span>`:''}${profile?.lastSuccessAt&&profile.status!=='ok'?`<span>Thành công gần nhất: ${escape(stamp(profile.lastSuccessAt))}</span>`:''}${message?`<p class="channel-health-error">${escape(message)}</p>`:''}${publishing?`<span>Lần đăng qua API gần nhất · ${escape(stamp(publishing.dispatchedAt||publishing.checkedAt))} · ${publishing.status==='ok'?'Đã xác nhận':publishing.unknown?'Chưa rõ kết quả':'Chưa thành công'}</span>`:''}</div>`;
}
function tiktokPostingNotice(c){
 if(c.provider!=='tiktok'||c.status!=='connected')return '';
 if(c.tiktokSandbox)return 'TikTok Sandbox · Chỉ kiểm thử với tài khoản riêng tư và video “Chỉ mình tôi”.';
 const access=currentHealthReport(c)&&c.health?.checks?.find(item=>item.key==='publish_access'||item.key==='publish'&&item.status==='error');
 return access?.message||'Đăng công khai cần ứng dụng được TikTok duyệt Direct Post.';
}

export function channelSyncHTML(c){
 if(c.provider==='tiktok')return '<p class="help-text">Lần đồng bộ gần nhất · Chưa có. Kết nối TikTok hiện đọc hồ sơ khi kiểm tra kết nối. Hệ thống chưa có chức năng đồng bộ video hoặc bình luận TikTok.</p>';
 if(c.mode!=='api'||c.status!=='connected')return '';
 const sync=c.syncStatus||c.zaloSync;
 if(!sync)return socialOperations[c.provider]?.comments?'<p class="help-text">Chưa có lần đồng bộ bình luận.</p>':'';
 const time=sync.syncedAt||sync.finishedAt||sync.startedAt;
 const status=({running:'Đang đồng bộ',complete:'Đã đồng bộ',partial:'Đồng bộ một phần',ready:'Đã đồng bộ',failed:'Đồng bộ thất bại',error:'Đồng bộ thất bại',warning:'Lần đồng bộ gặp lỗi tạm thời'})[sync.status];
 return `<p class="help-text">Lần đồng bộ gần nhất · ${escape(stamp(time))} · ${escape(status||'Đang chờ')}${sync.error?` · ${escape(sync.error)}`:''}${sync.lastSuccessAt&&['error','warning'].includes(sync.status)?`<br>Đồng bộ thành công gần nhất · ${escape(stamp(sync.lastSuccessAt))}`:''}</p>`;
}
const checkLabels={profile:'Hồ sơ',publish:'Kiểm tra khả năng đăng video',publish_access:'Quyền đăng',webhook:'Webhook',comments:'Đọc bình luận',chat:'Đọc hội thoại',sync:'Đồng bộ',metrics:'Số liệu bài viết',request:'Lần kiểm tra'};
export function socialHealthHTML(c,attemptError){
 if(attemptError&&attemptError.authSessionAt!==c.authSessionAt)attemptError=null;
 const health=c.health,operations=socialOperations[c.provider]||{},fresh=currentHealthReport(c)&&!attemptError;
 const checks=health?.checks||[];
 const rows=checks.map(item=>{
  const result=item.status==='ok'?'Đọc API thành công':item.status==='waiting'?'Chờ xác minh':item.severity==='warning'?'Cảnh báo tạm thời':'Lỗi';
  return `<p>${escape(checkLabels[item.key]||item.key)} · ${escape([result,item.message&&connectionErrorMessage(c.provider,item)].filter(Boolean).join(' · '))}</p>`;
 }).join('');
 const errors=fresh?checks.filter(x=>x.status==='error'&&x.severity!=='warning').length:0;
 return `<details class="social-health" data-health-channel="${escape(c.id)}">
  <summary>Chức năng & kiểm tra API${errors?` · ${errors} lỗi`:''}</summary>
  <p>${Object.entries(socialOperationLabels).map(([key,label])=>`${escape(label)} · ${escape(operations[key]?socialOperationNotes[c.provider]?.[key]||'Đã triển khai':'Chưa hỗ trợ')}`).join('<br>')}</p>
  <p>Kiểm tra API đọc dữ liệu và quyền truy cập. Thao tác ghi được xác minh khi thực hiện.</p>
  ${attemptError?`<p role="alert">Lần kiểm tra · ${escape(stamp(attemptError.checkedAt))} · ${escape(attemptError.message)}</p>`:''}
  ${health?`<p>${fresh?'Đã kiểm tra':'Kết quả cũ'} · ${escape(stamp(health.checkedAt)||'Không rõ thời điểm')}</p>${rows}`:'<p>Chưa kiểm tra chức năng API của phiên hiện tại.</p>'}
 </details>`;
}
