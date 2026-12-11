import {socialOperations,socialOperationLabels} from './social-capabilities.js';
import {connectionInProgress,connectionState} from './connection-health-model.js';
import {connectionErrorMessage,facebookPermissionMessage,googleReconnectMessage} from './connection-errors.js';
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
 if(c.provider==='zalo_personal'){
  if(c.status==='connected'&&c.listenerState==='listening')return '<span class="badge connected">Đang nhận tin</span>';
  return '<span class="badge failed">Phiên chưa hoạt động</span>';
 }
 const state=connectionState(c);
 if(c.status==='connected'||connectionNeedsReconnect(c))return `<span class="badge ${state.tone}">${escape(state.label)}</span>`;
 return '<span class="badge configured">Chưa xác thực</span>';
}
export function connectionHealthSummary(c){
 if(c.mode!=='api'||c.provider==='zalo_personal'||c.status==='disconnected')return '';
 const {status,check}=connectionState(c),profile=c.connectionCheck,publishing=c.publishingCheck;
 const stamp=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('vi-VN'):'';
 let message='';
 if(status==='auth_required'){
  message=['youtube','blogger'].includes(c.provider)?googleReconnectMessage:'Phiên truy cập không còn hợp lệ. Hãy kết nối lại kênh để cấp quyền.';
 }else if(c.provider==='facebook'&&status==='permission_required'){
  message=facebookPermissionMessage;
 }else if(status){
  message=connectionErrorMessage(c.provider,check);
 }
 return `<div class="channel-health-summary">${profile?.checkedAt?`<span>Kiểm tra kết nối: ${escape(stamp(profile.checkedAt))}</span>`:''}${profile?.lastSuccessAt&&profile.status!=='ok'?`<span>Thành công gần nhất: ${escape(stamp(profile.lastSuccessAt))}</span>`:''}${message?`<p class="channel-health-error">${escape(message)}</p>`:''}${publishing?`<span>Lần đăng qua API gần nhất · ${escape(stamp(publishing.dispatchedAt||publishing.checkedAt))} · ${publishing.status==='ok'?'Đã xác nhận':publishing.unknown?'Chưa rõ kết quả':'Chưa thành công'}</span>`:''}</div>`;
}
export function socialHealthHTML(c){
 const health=c.health,operations=socialOperations[c.provider]||{},errors=(health?.checks||[]).filter(x=>x.status==='error');
 return `${errors.length?`<p role="alert" style="color:var(--danger,#a52b39);font-size:12px">API cần kiểm tra: ${escape(connectionErrorMessage(c.provider,errors[0]))}</p>`:''}<details class="social-health" data-health-channel="${escape(c.id)}" style="margin-top:12px;font-size:12px"><summary>Chức năng & kiểm tra API${errors.length?` · ${errors.length} lỗi`:''}</summary><p>${Object.entries(socialOperationLabels).map(([key,label])=>`${label}: ${operations[key]?'đã triển khai':'chưa hỗ trợ trong hệ thống'}`).map(escape).join('<br>')}</p>${['threads','reddit'].includes(c.provider)?`<p>${c.provider==='threads'?'Hashtag: gắn hashtag đầu tiên hợp lệ thành một chủ đề (topic_tag); các hashtag còn lại giữ trong nội dung. Chat và thao tác Like chưa có cổng API chính thức được tích hợp; đọc số Like khác với bấm Like.':'Reddit dùng Upvote và điểm (score), không phải số Like. #tag giữ dạng văn bản; không đổi sang @ vì đó không phải hashtag. Chat và Crosspost chưa tích hợp. Cần ứng dụng Reddit API được chấp thuận và kết nối OAuth thật.'}</p>`:''}<p>Đăng bài, trả lời, Like và chia sẻ chỉ được xác minh gửi thực tế khi bạn thực hiện thao tác. Kiểm tra bên dưới không tự đăng hoặc gửi tin.</p>${health?`<p>Kiểm tra: ${escape(new Date(health.checkedAt).toLocaleString('vi-VN'))}</p>${health.checks.map(item=>`<p>${escape(({profile:'Hồ sơ',publish:'API đăng video',publish_access:'Quyền đăng',webhook:'Webhook',comments:'Đọc bình luận',chat:'Đọc hội thoại',sync:'Đồng bộ',metrics:'Số liệu bài viết'})[item.key]||item.key)}: ${item.status==='ok'?'đọc API thành công':escape(connectionErrorMessage(c.provider,item)||item.status)}</p>`).join('')}`:'<p>Chưa kiểm tra khả năng API của phiên hiện tại.</p>'}</details>`;
}
