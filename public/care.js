import {normalizeCommentSearch} from './comment-presentation.js';
import {deletedLearner} from './learner-progress.js';
import {prepareStudentOverview,studentOverview} from './student-overview.js';
import {learnerStages} from './learner-progress.js';
import {sortedTags} from './conversation-tags.js';
import {initLearnerProfile,showLearnerProfile} from './learner-profile-ui.js';
let H,stream,streamRoute='',sideTab='profile',cart=[],cartConv=null;
const stages={MOI:'Khách mới',DA_CALL:'Đã call tư vấn',DONG_TIEN:'Đã đóng đủ tiền',DANG_HOC:'Đang tham gia học',SAP_HET_HAN:'Sắp hết hạn học',HET_HAN:'Đã hết hạn học',DA_XONG:'Đã học xong'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>Number(v||0).toLocaleString('vi-VN')+' ₫';
const button=(text,action,id='',cls='')=>`<button type="button" class="btn ${cls}" data-care="${action}" data-id="${esc(id)}">${text}</button>`;
const field=(label,name,value='',type='text',extra='')=>`<label class="care-field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const select=(label,name,opts,value='')=>`<label class="care-field">${label}<select name="${name}">${opts.map(([v,t])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const form=(kind,body,save='Lưu',id='')=>`<form data-care-form="${kind}" data-id="${esc(id)}"><div class="form-error"></div>${body}<button class="btn primary" type="submit">${save}</button></form>`;
const customer=id=>H.state.customers.find(c=>c.id===id);
const journey=id=>H.state.journeys.find(j=>j.customerId===id);
const days=j=>j?.endDate?Math.ceil((Date.parse(j.endDate+'T23:59:59+07:00')-Date.now())/86400000):null;
const heading=(t,d,a='')=>`<div class="page-head"><div><h1>${t}</h1><p>${d}</p></div><div class="row wrap">${a}</div></div>`;
function profile(c){const j=journey(c.id),r=studentOverview(H.state,c);return `<div class="care-profile"><div class="care-avatar">${esc(c.name?.slice(0,1))}</div><h3>${esc(c.name)}</h3><p>${esc(c.phone||'Chưa có SĐT')}</p><span class="badge">${esc(r.stageName)}</span><dl><dt>Mã taophacdo</dt><dd>${esc(c.customer_id||'Chưa liên kết')}</dd><dt>Email</dt><dd>${esc(c.email||'—')}</dd><dt>Người phụ trách</dt><dd>${esc(H.state.users.find(u=>u.id===j?.assignee)?.name||'Chưa phân công')}</dd><dt>Thời hạn học</dt><dd>${esc(r.startDate||'—')} → ${esc(r.endDate||'—')}${r.days!==null?'<br>'+(r.days>=0?'Còn '+r.days+' ngày':'Đã hết hạn'):''}</dd></dl><div class="row wrap">${button('Hành trình','journey',c.id)}<button type="button" class="btn" data-plan="customer" data-id="${esc(c.id)}">Tạo phác đồ</button>${button('Phác đồ đã nhập','plan',c.id)}${button('Hồ sơ 360°','profile',c.id)}</div></div>`;}
let studentPage=0,studentStage='all',studentSearch='',studentCache,journeyPending,journeySource,journeyFetchedAt=0;
const studentPageSize=50;
function studentRows(){
 const state=H.state;
 const time=Date.now();
 if(studentCache?.state!==state||time-studentCache.updatedAt>=60000){
  const customers=new Map(state.customers.map(c=>[c.id,c]));
  if(journeySource?.userId===state.user.id&&['owner','manager'].includes(state.user.role)){
   for(const row of journeySource.learners||[]){
    const local=customers.get(row.id);
    customers.set(row.id,{...local,...row,phone:row.phone||local?.phone});
   }
  }
  const model={...state,customers:[...customers.values()]};
  const index=prepareStudentOverview(model);
  const rows=model.customers.filter(c=>!c.mergedInto&&!c.deletedAt&&!c.purgePending&&(!deletedLearner(c)||!c.origin&&c.status!=='DELETED')).map(c=>({customer:c,...studentOverview(model,c,time,index)}));
  studentCache={state,rows,updatedAt:time};
 }
 return studentCache.rows;
}
function studentResults(rows){
 const query=normalizeCommentSearch(studentSearch.trim());
 const filtered=rows.filter(({customer:c,stage})=>(studentStage==='all'||stage===studentStage)&&normalizeCommentSearch([c.name,c.phone,c.customer_id].join(' ')).includes(query));
 studentPage=Math.max(0,Math.min(studentPage,Math.ceil(filtered.length/studentPageSize)-1));
 const start=studentPage*studentPageSize;
 const entries=filtered.slice(start,start+studentPageSize);
 return `<div class="panel table-wrap"><table><thead><tr><th>KHÁCH HÀNG / HỌC VIÊN</th><th>TIẾN TRÌNH</th><th>KHÓA HỌC / PHÁC ĐỒ</th><th>THỜI HẠN</th><th>LỊCH SỬ CHAT</th><th></th></tr></thead><tbody>${entries.map(r=>{const c=r.customer;return `<tr><td><strong>${esc(c.name)}</strong><div class="muted">${esc(c.phone||'')} · ${esc(c.customer_id||'Local')}</div></td><td><span class="badge">${esc(r.stageName)}</span></td><td>${r.courseNames.map(esc).join('<br>')||(r.hasPlan?'Có phác đồ học tập':'—')}</td><td>${r.stage==='HOLD'?'Đang bảo lưu':r.endDate?esc(r.endDate)+(r.days!==null?'<br><small>'+(r.days>=0?'Còn '+r.days+' ngày':'Đã hết hạn')+'</small>':''):'Chưa có thời hạn học'}</td><td>${r.hasHistory?'Có tin nhắn được lưu':'Chưa có tin nhắn được lưu'}</td><td>${button('Hồ sơ 360°','profile',c.id,'small')}</td></tr>`; }).join('')||'<tr><td colspan="6">Không tìm thấy hồ sơ phù hợp.</td></tr>'}</tbody></table></div>
 <nav class="row wrap" aria-label="Phân trang học viên">${studentPage>0?button('Trang trước','student-page','-1'):''}
 <span>${entries.length?start+1+'–'+(start+entries.length):'0'} / ${filtered.length} hồ sơ</span>
 ${start+entries.length<filtered.length?button('Trang sau','student-page','1'):''}</nav>`;
}
function paintStudentResults(){
 const counts=new Map();
 for(const {stage} of studentRows())counts.set(stage,(counts.get(stage)||0)+1);
 document.querySelectorAll('.journey-step').forEach(el=>{el.querySelector('strong').textContent=counts.get(el.dataset.id)||0;});
 const target=document.getElementById('journey-student-results');
 if(target)target.innerHTML=studentResults(studentRows());
 document.querySelectorAll('[data-care=stage-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===studentStage)));
}
async function journeyLearnerSource(retry=false){
 const target=document.getElementById('journey-learner-source'),user=H.state?.user;
 if(!target||!['owner','manager'].includes(user?.role))return;
 if(retry||journeySource?.userId!==user.id||Date.now()-journeyFetchedAt>=60000){
  target.textContent='Đang tải nguồn học viên…';
  journeyPending??=H.api('/care/learners/journey'+(retry?'?retry=1':''),{signal:AbortSignal.timeout(25000)}).finally(()=>journeyPending=null);
  try{
   const source=await journeyPending;
   if(H.state?.user?.id!==user.id)return;
   journeySource={...source,userId:user.id};
  }catch(error){
   if(H.state?.user?.id!==user.id)return;
   journeySource={...(journeySource?.userId===user.id?journeySource:{}),userId:user.id,error:error.message};
  }
  journeyFetchedAt=Date.now();
  studentCache=null;
  if(!target.isConnected)return;
  paintStudentResults();
 }
 const {disabled,learnerCount,updatedAt,error,stale}=journeySource;
 const summary=disabled?'Nguồn QL Phác đồ đang tắt.':learnerCount!=null?
  `Nguồn QL Phác đồ · ${learnerCount} học viên · Cập nhật ${new Date(updatedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}`:'';
 target.innerHTML=(summary?`<p class="help-text">${esc(summary)}</p>`:'')+
  (error||stale?`<p class="notice">${esc(error||'Đang hiển thị lần đồng bộ thành công gần nhất.')}</p>${button('Thử lại','retry-learner-source')}`:'');
}
export function carePage(route){if(!H?.state)return '';const S=H.state;
 if(route==='students'){
 const rows=studentRows();
 return heading('Hành trình học viên','Tiến trình và lịch sử chat theo hồ sơ đang được phép xem.',`<button class="btn primary" data-action="new-customer">+ Thêm khách hàng</button>`)+
  '<div id="journey-learner-source" aria-live="polite"></div>'+
  `<div class="journey-overview">${Object.entries(learnerStages).map(([k,v])=>`<button class="journey-step" data-care="stage-filter" data-id="${k}" aria-pressed="${studentStage===k}"><strong>${rows.filter(r=>r.stage===k).length}</strong><span>${esc(v.name)}</span></button>`).join('')}</div>
  <div class="care-toolbar"><input id="care-student-search" class="input" value="${esc(studentSearch)}" placeholder="Tìm tên, SĐT, mã khách hàng…" aria-label="Tìm học viên">${button('Tất cả','stage-filter','all')}</div>
  <div id="journey-student-results">${studentResults(rows)}</div>`;
 }

 if(route==='integration')return integrationPage(S);
 if(route==='care-admin')return heading('Đội ngũ & chăm sóc','Phân công kênh theo nhóm, thiết lập SLA và nhãn dùng chung.')+`<div class="care-cards"><section class="panel panel-body"><h2>Thời gian phản hồi</h2>${form('config',field('SLA (phút)','slaMinutes',S.careSettings.slaMinutes,'number','min="1" max="120" required'))}<p class="help-text">Cảnh báo bắt đầu từ tin khách chưa được trả lời. Ghi chú nội bộ không kết thúc bộ đếm.</p></section><section class="panel panel-body"><h2>Thêm nhãn</h2>${form('tag',field('Tên nhãn','name','','text','required maxlength="40"')+field('Màu','color','#dcebdc','color')+select('Hàng hiển thị','row',[['1','Hàng 1'],['2','Hàng 2']],'1'))}</section><section class="panel panel-body"><h2>Nhóm làm việc</h2>${form('team',field('Tên nhóm','name','','text','required')+'<h4>Thành viên</h4>'+S.users.filter(u=>u.active).map(u=>`<label class="check-label"><input type="checkbox" name="userIds" value="${esc(u.id)}">${esc(u.name)} · ${esc(u.role)}</label>`).join('')+'<h4>Kênh được truy cập</h4>'+S.connections.map(c=>`<label class="check-label"><input type="checkbox" name="connectionIds" value="${esc(c.id)}">${esc(c.name)}</label>`).join(''),'Tạo nhóm')}</section></div><div class="panel panel-body" style="margin-top:20px"><h2>Nhóm đã cấu hình</h2>${S.teams.map(t=>`<p><strong>${esc(t.name)}</strong> · ${S.team_members.filter(m=>m.teamId===t.id).length} thành viên · ${S.channel_teams.filter(c=>c.teamId===t.id).length} kênh</p>`).join('')||'<p>Chưa có nhóm. Nhân viên chỉ thấy kênh sau khi được phân công.</p>'}</div>`;
 return '';
}
function integrationPage(S){if(S.user.role!=='owner')return heading('Tích hợp taophacdo','Cần tài khoản chủ hệ thống để thiết lập.');const c=S.taophacdo||{};return heading('Tích hợp taophacdo','Dùng lại dữ liệu có sẵn. Giữ nguyên khóa chính, phác đồ và cơ chế bảo vệ học viên.',`<span class="badge ${c.configured?'connected':'assisted'}">${c.configured?'Đã đăng nhập · chỉ đọc':'Chưa kết nối Supabase'}</span>`)+`<div class="notice">Bản localhost nhập bản sao dữ liệu theo quyền RLS. Không ghi ngược lên hệ thống đang chạy. Token học viên, thiết bị và thông tin sức khỏe không được nhập.</div><div class="care-cards"><section class="panel panel-body"><h2>Kết nối Supabase</h2>${c.configured?`<p>${esc(c.url)}</p><p>${esc(c.email)}</p><div class="row wrap">${button('Kiểm tra cấu trúc','preflight','','primary')}${button('Ngắt phiên','disconnect')}</div>`:form('connect',field('Project URL','url','','url','required placeholder="https://project.supabase.co"')+field('Publishable / anon key','key','','password','required autocomplete="off"')+field('Email super_admin taophacdo','email','','email','required autocomplete="off"')+field('Mật khẩu (chỉ dùng để đăng nhập Supabase)','password','','password','required autocomplete="off"'),'Đăng nhập & kiểm tra quyền')}<p class="help-text">Không dùng service-role key. Khóa và phiên Supabase được mã hóa tại máy chủ localhost; mật khẩu không được lưu.</p></section><section class="panel panel-body"><h2>Nhập dữ liệu có kiểm tra</h2>${form('preview',select('Bảng nguồn','table',['customers','products','courses','master_video_tasks','customer_tasks','attendance_logs'].map(t=>[t,t])),'Xem trước từ Supabase')}<hr class="divider"><h3>Hoặc nhập JSON đã xuất</h3><p class="help-text">Định dạng: { "table": "customers", "rows": […] }. Chỉ những trường trong danh sách cho phép được nhập.</p><input type="file" id="care-import-file" accept="application/json,.json" aria-label="Chọn file dữ liệu taophacdo"><div id="care-preview"></div></section></div><section class="panel panel-body" style="margin-top:20px"><h2>Bản đồ dữ liệu</h2><div class="table-wrap"><table><thead><tr><th>CHỨC NĂNG</th><th>BẢNG ĐANG CÓ</th><th>CÁCH TÁI SỬ DỤNG</th></tr></thead><tbody>${[['Khách hàng / học viên','customers','Giữ id UUID và customer_id TEXT; ánh xạ customer_name, sdt, dia_chi'],['Sản phẩm','products','Giữ id_sp; giá gia_ban / gia_nhap; tồn kho mở rộng riêng'],['Khóa học','courses','Giữ id TEXT, học phí fee và duration'],['Phác đồ','master_video_tasks + customer_tasks','Chọn nhánh theo is_customized; lọc video_date + ma_vd'],['Điểm danh','attendance_logs','Đọc theo customer_id và access_date'],['Thanh toán','payment_orders','Chuẩn bị order_payload để tích hợp; chưa đẩy lên production'],['Phân quyền production','auth.users / admin_users / roles','Migration social_* tham chiếu tài khoản có sẵn; không tạo users thay thế'],['Popup học viên','ad_campaigns','Không dùng làm chiến dịch đăng bài']].map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')}</tbody></table></div></section><section class="panel panel-body" style="margin-top:20px"><h2>Lịch sử nhập</h2>${S.sync_runs.map(r=>`<p>${esc(r.createdAt)} · ${esc(r.table)} · ${r.count} dòng</p>`).join('')||'<p class="muted">Chưa nhập dữ liệu.</p>'}</section>`;}
function orderPanel(conv,c){if(cartConv!==conv.id){cartConv=conv.id;cart=[];}return `<form data-care-form="inline-order" data-id="${esc(conv.id)}"><div class="form-error"></div><h3>Tạo đơn tại hội thoại</h3><p class="help-text">${esc(c.name)} · ${esc(c.phone||'Chưa có SĐT')}</p><input id="care-product-search" class="input" placeholder="Tìm tên hoặc mã sản phẩm…" aria-label="Tìm sản phẩm"><select id="care-product" class="input"><option value="">Chọn sản phẩm / khóa học</option>${H.state.products.filter(p=>p.active!==false).map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${money(p.price)}${p.productType==='physical'||!p.productType?' · còn '+(p.stock-p.reserved):' · '+(p.productType==='course'?'Khóa học':'Dịch vụ')}</option>`).join('')}</select><div id="care-cart">${cartHTML()}</div>${field('SĐT người nhận','phone',c.phone,'tel','required')}${field('Địa chỉ (hàng vật lý)','address',c.address)}${field('Giảm giá (₫)','discount',0,'number','min="0"')}${field('Phí ship (₫)','shippingFee',0,'number','min="0"')}<label class="check-label"><input name="sendSummary" type="checkbox">Gửi tóm tắt đơn cho khách sau khi lưu</label><p class="help-text">Lưu đơn nháp → kiểm tra → xác nhận để giữ hàng. Tiền chỉ ghi nhận khi được quản lý đối soát.</p><button class="btn primary full" type="submit">Tạo đơn nháp</button></form>`;}
function cartHTML(){return cart.map(i=>{const p=H.state.products.find(p=>p.id===i.productId);return `<div class="care-cart-row"><span>${esc(p.name)}<small>${money(p.price*i.quantity)}</small></span><input type="number" min="1" max="10000" data-cart="${esc(p.id)}" value="${i.quantity}" aria-label="Số lượng ${esc(p.name)}">${button('×','remove-cart',p.id,'small')}</div>`;}).join('')+`<p class="row between"><strong>Tiền hàng</strong><strong>${money(cart.reduce((n,i)=>n+(H.state.products.find(p=>p.id===i.productId)?.price||0)*i.quantity,0))}</strong></p>`;}
export const realtimeConnected=()=>stream?.readyState===EventSource.OPEN;
export function enhanceCare(){void journeyLearnerSource();if(!H?.state)return;const S=H.state;const reply=document.querySelector('#reply-form');if(reply){const conv=S.conversations.find(c=>c.id===reply.dataset.id),c=conv&&customer(conv.customerId);if(c){const side=document.querySelector('.chat-side');if(side){side.innerHTML=`<div class="care-side-tabs">${button('←','toggle-panel','','care-panel-toggle')}${button('Thông tin khách','side-profile','',sideTab==='profile'?'active':'')}${button('Tạo đơn','side-order','',sideTab==='order'?'active':'')}</div><div class="side-section">${sideTab==='order'?orderPanel(conv,c):profile(c)+`<hr class="divider"><h4>Đơn hàng</h4>${S.orders.filter(o=>o.customerId===c.id).map(o=>`<p><button class="text-btn" data-action="order-detail" data-id="${esc(o.id)}">${esc(o.code)} · ${money(o.total)}</button></p>`).join('')||''}`}</div>`;
 const runs=S.template_runs.filter(r=>r.conversationId===conv.id&&r.status!=='done');if(runs.length)side.insertAdjacentHTML('beforeend','<div class="side-section"><h4>Chuỗi trả lời</h4>'+runs.map(r=>'<p class="small">Đã gửi '+r.nextIndex+'/'+r.blocks.length+' khối · '+esc(r.status)+'<br>'+esc(r.error||'')+'</p>'+(r.status==='failed'?button('Tiếp tục từ khối lỗi','retry-sequence',r.id,'small'):'<p class="help-text">Cần đối soát trên nền tảng trước khi gửi thêm.</p>')).join('')+'</div>');}
 const head=document.querySelector('.chat-head');head?.insertAdjacentHTML('beforeend',button('Hồ sơ / Đơn','profile',c.id,'small care-profile-open'));
 const quickTags=sortedTags(S.tags).filter(t=>t.active!==false);if(quickTags.length&&conv.kind!=='comment')reply.insertAdjacentHTML('beforeend',`<div class="quick-tag-bar"><div>${quickTags.map(t=>`<button type="button" data-care="toggle-tag" data-id="${esc(t.name)}" aria-pressed="${(conv.tags||[]).includes(t.name)}" class="quick-tag ${(conv.tags||[]).includes(t.name)?'selected':''}" style="--tag-color:${/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#dcebdc'}">${esc(t.name)}</button>`).join('')}</div></div>`);
 if(head&&location.hash!=='#inbox'&&conv.waitingSince&&conv.status!=='resolved')head.insertAdjacentHTML('beforeend',`<span class="sla-clock" data-since="${esc(conv.waitingSince)}">Đang chờ</span>`);
 }}
 const eventRoute=H.route?.()||'';if(stream&&streamRoute!==eventRoute){stream.close();stream=null;}if(!stream&&S.user){streamRoute=eventRoute;if(eventRoute==='phacdo'&&document.querySelector('.plan-frame-slot'))document.querySelector('#care-updates')?.remove();stream=new EventSource('/api/events?view='+encodeURIComponent(eventRoute));stream.addEventListener('open',()=>{if(['inbox','comments'].includes(H.route?.())&&!document.hidden)void Promise.resolve((H.syncRealtimeState||H.refreshInbox)(H.syncRealtimeState?'open':false)).catch(()=>{});});stream.addEventListener('changed',async()=>{if(document.hidden)return;if(H.route?.()==='phacdo'&&document.querySelector('.plan-frame-slot')){document.querySelector('#care-updates')?.remove();if(!document.querySelector('.modal-backdrop'))try{await (H.refreshBackground||H.refresh)();}catch{}return;}const active=document.activeElement;if(['inbox','comments'].includes(H.route?.())){try{await (H.syncRealtimeState||H.refreshInbox)();}catch{}return;}if(document.querySelector('.plan-editor-frame')||document.querySelector('.modal-backdrop')||active?.matches('input,textarea,select')||cart.length){let b=document.querySelector('#care-updates');if(!b){b=document.createElement('button');b.id='care-updates';b.className='btn care-update-pill';b.dataset.care='reload';b.textContent='Có cập nhật mới · Tải lại';document.body.append(b);}return;}try{await (H.refreshBackground||H.refresh)();}catch{}});stream.onerror=()=>{};}
 updateClocks();}
function updateClocks(){document.querySelectorAll('.sla-clock').forEach(el=>{const seconds=Math.max(0,Math.floor((Date.now()-Date.parse(el.dataset.since))/1000));el.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');el.classList.toggle('overdue',seconds>(H?.state?.careSettings?.slaMinutes||3)*60);});}
function journeyForm(c){const j=journey(c.id)||{};return form('journey',select('Giai đoạn','stage',Object.entries(stages),j.stage||'MOI')+select('Người phụ trách','assignee',[['','Chưa phân công'],...H.state.users.filter(u=>u.active).map(u=>[u.id,u.name])],j.assignee||'')+field('Bắt đầu học','startDate',j.startDate||c.start_date,'date')+field('Kết thúc học','endDate',j.endDate||c.end_date,'date')+field('Ghi chú chuyển bước','note',j.note)+'<p class="help-text">Từ bước Đã đóng đủ tiền cần đơn thu đủ hoặc ghi danh đã xác minh. Dữ liệu ngày học trên taophacdo được giữ nguyên; thay đổi này lưu vào hành trình tại localhost.</p>','Cập nhật hành trình',c.id);}
function showProfile(c){return showLearnerProfile(c.id,H);}
let importPayload=null;
export function initCare(host){H=host;initLearnerProfile(host);setInterval(updateClocks,1000);
 document.addEventListener('click',async event=>{const el=event.target.closest('[data-care]');if(!el)return;event.preventDefault();event.stopImmediatePropagation();const action=el.dataset.care,id=el.dataset.id;try{
 if(action==='retry-sequence'){const run=H.state.template_runs.find(r=>r.id===id);el.disabled=true;const result=await H.api('/care/conversations/'+run.conversationId+'/template',{method:'POST',body:{runId:id}});await H.refresh();if(result.status!=='done')H.toast('Chuỗi dừng: '+(result.error||'Chưa rõ kết quả gửi'),true);return;}
 if(action==='sequence-preview'){const t=H.state.templates.find(t=>t.id===id),convId=document.querySelector('#reply-form').dataset.id;H.modal('Xem trước chuỗi trả lời', '<p class="help-text">Các khối được gửi lần lượt. Dừng tại khối lỗi; không gửi lại khối đã hoàn thành.</p>'+(t.blocks||[{text:t.text}]).map((b,i)=>'<p class="plan-task">'+(i+1)+'. '+esc(b.text.replaceAll('{{name}}',customer(H.state.conversations.find(c=>c.id===convId).customerId)?.name||'bạn'))+'</p>').join('')+form('send-sequence','<input type="hidden" name="templateId" value="'+esc(id)+'">','Gửi chuỗi trả lời',convId));return;}
 if(action==='profile'){showProfile(customer(id));return;}
 if(action==='journey'){H.modal('Hành trình học viên',journeyForm(customer(id)));return;}
 if(action==='plan'){const p=await H.api('/care/customers/'+id+'/plan');H.modal('Phác đồ & điểm danh',`<p class="notice">Mã ${esc(p.customer_id)} · ${p.mode==='custom'?'Phác đồ tùy chỉnh':'Phác đồ dùng mẫu'} · ${p.attendance.length} ngày điểm danh</p><p class="help-text">Bản xem đọc từ dữ liệu nhập. Video có bảo vệ tiếp tục sử dụng cơ chế đăng nhập và Edge Function của taophacdo.</p>${p.tasks.map(t=>`<article class="plan-task"><span class="tag">Ngày ${esc(t.day)}</span><h3>${esc(t.title)}</h3><p>${esc(t.detail)}</p><small>${esc(t.type)} · ${esc(t.nhom)}</small></article>`).join('')||'<div class="empty"><h3>Chưa có bài tập phù hợp</h3><p>Nhập master_video_tasks / customer_tasks và kiểm tra video_date, ma_vd.</p></div>'}`,'',true);return;}
 if(action==='stage-filter'){studentStage=id;studentPage=0;paintStudentResults();return;}
 if(action==='student-page'){studentPage+=Number(id);paintStudentResults();return;}
 if(action==='retry-learner-source'){await journeyLearnerSource(true);return;}
 if(action==='side-profile'||action==='side-order'){sideTab=action==='side-order'?'order':'profile';const form=document.querySelector('#reply-form'),draft=form?.text.value,opened=document.querySelector('.chat-side')?.classList.contains('care-side-open');H.render();if(opened)document.querySelector('.chat-side')?.classList.add('care-side-open');if(draft&&document.querySelector('#reply-form'))document.querySelector('#reply-form').text.value=draft;return;}
 if(action==='toggle-panel'){document.querySelector('.chat-side').classList.toggle('care-side-open');return;}
 if(action==='toggle-tag'){const conv=H.state.conversations.find(c=>c.id===document.querySelector('#reply-form').dataset.id);let tags=conv.tags||[];tags=tags.includes(id)?tags.filter(t=>t!==id):[...tags,id];const r=await H.api('/conversations/'+conv.id,{method:'PATCH',body:{tags,version:conv.version}});Object.assign(conv,r);el.classList.toggle('selected',tags.includes(id));el.setAttribute('aria-pressed',String(tags.includes(id)));return;}
 if(action==='remove-cart'){cart=cart.filter(i=>i.productId!==id);document.querySelector('#care-cart').innerHTML=cartHTML();return;}
 if(action==='preflight'){const r=await H.api('/taophacdo/preflight',{method:'POST',body:{}});H.modal('Kiểm tra cấu trúc (chỉ đọc)',r.results.map(t=>`<p><strong>${esc(t.table)}</strong> · ${t.ok?'Đọc được':'Chưa đạt'}<br><small>${esc(t.note||t.error)}</small></p>`).join('')+`<p class="notice">${esc(r.note)}</p>`);return;}
 if(action==='disconnect'){await H.api('/taophacdo/disconnect',{method:'POST',body:{}});await H.refresh();return;}
 if(action==='confirm-import'){el.disabled=true;await H.api(importPayload?'/taophacdo/import-json':'/taophacdo/import',{method:'POST',body:importPayload?{...importPayload,preview:false}:{}});importPayload=null;await H.refresh();H.toast('Đã nhập bản sao localhost. Supabase không thay đổi.');return;}
 if(action==='reload'){cart=[];document.querySelector('#care-updates')?.remove();await H.refresh();return;}
 }catch(e){H.toast(e.message,true);el.disabled=false;}},true);
 document.addEventListener('submit',async event=>{const f=event.target;if(!f.dataset.careForm)return;event.preventDefault();event.stopImmediatePropagation();const fd=new FormData(f),data=Object.fromEntries(fd),kind=f.dataset.careForm,id=f.dataset.id;const error=f.querySelector('.form-error');error.textContent='';const submit=f.querySelector('[type=submit]');submit.disabled=true;try{
 if(kind==='inline-order'){if(!cart.length)throw new Error('Chọn ít nhất một sản phẩm.');const conv=H.state.conversations.find(c=>c.id===id);const order=await H.api('/orders',{method:'POST',body:{...data,items:cart,customerId:conv.customerId,conversationId:conv.id,source:'Hội thoại '+conv.id}});cart=[];H.closeModal();await H.refresh(false);if(fd.has('sendSummary')){try{const current=H.state.conversations.find(c=>c.id===id);await H.api('/conversations/'+id+'/messages',{method:'POST',body:{text:'Đơn dự kiến '+order.code+'\n'+order.items.map(i=>i.name+' × '+i.quantity).join('\n')+'\nTổng: '+money(order.total)+'\nChúng tôi sẽ xác nhận lại đơn với bạn.',version:current.version}});}catch(e){H.toast('Đơn đã lưu. Chưa gửi được tóm tắt: '+e.message,true);}}await H.refresh();H.toast('Đã tạo đơn nháp '+order.code);return;}
 if(kind==='send-sequence'){const r=await H.api('/care/conversations/'+id+'/template',{method:'POST',body:{templateId:data.templateId}});if(r.status!=='done')throw new Error('Đã gửi '+r.nextIndex+'/'+r.blocks.length+' khối. '+r.error);H.closeModal();}
 if(kind==='connect')await H.api('/taophacdo/connect',{method:'POST',body:data});
 if(kind==='preview'){importPayload=null;const r=await H.api('/taophacdo/preview',{method:'POST',body:data});previewResult(r);return;}
 if(kind==='journey'){const j=journey(id);await H.api('/care/customers/'+id+'/journey',{method:'POST',body:{...data,version:j?.version}});H.closeModal();}
 if(kind==='tag')await H.api('/care/tags',{method:'POST',body:data});
 if(kind==='config')await H.api('/care/config',{method:'POST',body:data});
 if(kind==='team')await H.api('/care/teams',{method:'POST',body:{...data,userIds:fd.getAll('userIds'),connectionIds:fd.getAll('connectionIds')}});
 await H.refresh();H.toast('Đã lưu.');
 }catch(e){error.textContent=e.message;}finally{submit.disabled=false;}},true);
 document.addEventListener('change',async event=>{const el=event.target;if(el.id==='care-product'&&el.value){const existing=cart.find(i=>i.productId===el.value);if(existing)existing.quantity++;else cart.push({productId:el.value,quantity:1});el.value='';document.querySelector('#care-cart').innerHTML=cartHTML();}if(el.dataset.cart){const i=cart.find(i=>i.productId===el.dataset.cart);i.quantity=Math.max(1,Math.min(10000,Number(el.value)||1));document.querySelector('#care-cart').innerHTML=cartHTML();}if(el.id==='care-import-file'&&el.files[0]){try{if(el.files[0].size>2e6)throw new Error('Chia file thành lô nhỏ dưới 2 MB.');const payload=JSON.parse(await el.files[0].text());const r=await H.api('/taophacdo/import-json',{method:'POST',body:{...payload,preview:true}});importPayload=payload;previewResult(r);}catch(e){H.toast(e.message,true);}}});
 document.addEventListener('input',event=>{const el=event.target;
 if(el.id==='care-student-search'){studentSearch=el.value;studentPage=0;paintStudentResults();}if(el.id==='care-product-search')document.querySelectorAll('#care-product option').forEach(o=>o.hidden=!!o.value&&!o.textContent.toLowerCase().includes(el.value.toLowerCase()));});
}
function previewResult(r){document.querySelector('#care-preview').innerHTML=`<div class="notice">${esc(r.table)} · ${r.count} dòng hợp lệ. Nhập bản sao vào localhost; không ghi lên taophacdo.</div>${button('Nhập dữ liệu đã xem trước','confirm-import','','primary')}`;}

export function showQuickChatOrder(conv){const c=customer(conv.customerId);if(c)H.modal('Tạo đơn hàng nhanh',orderPanel(conv,c));}
