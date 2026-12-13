import {showLearnerProfile} from './learner-profile-ui.js';
let overviewEntry='';
let H,selected=null,dirty=false,fromChat=false,returnConversation=null;
let reminderRead,reminderView=0;
function readReminders(){
 const userId=H.state.user?.id;
 if(reminderRead?.userId===userId&&reminderRead.expires>Date.now())return reminderRead.promise;
 const entry={userId,expires:Infinity};
 entry.promise=H.api('/care/learner-reminders',{signal:AbortSignal.timeout(15000)}).then(data=>{
  entry.expires=Date.now()+15000;
  return data;
 },error=>{
  if(reminderRead===entry)reminderRead=null;
  throw error;
 });
 reminderRead=entry;
 return entry.promise;
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number(n||0).toLocaleString('vi-VN')+' ₫';
export function planPage(){
 if(fromChat&&selected)return `<div class="chat-plan-workspace"><button class="btn" data-plan="back-chat">← Trở lại cuộc trò chuyện</button><iframe class="plan-editor-frame" src="/plan-editor/index.html?handoff=${encodeURIComponent(selected)}&entry=chat" title="Tạo phác đồ học viên" allow="clipboard-write"></iframe></div>`;
 const S=H.state,rows=S.plan_handoffs||[];
 const h=selected ? rows.find(r=>r.id===selected) : null;
 if(selected&&!h&&(S.savedPlanSummaries||[]).some(p=>p.handoffId===selected))return `<button class="btn" data-plan="list">← Bảng điều khiển</button><iframe class="plan-editor-frame" src="/plan-editor/index.html?handoff=${encodeURIComponent(selected)}" title="Trình tạo phác đồ taophacdo"></iframe>`;
 if(h)return `<div class="page-head"><div><h1>Phác đồ học viên</h1><p>${esc(S.customers.find(c=>c.id===h.customerId)?.name)} · ${esc(h.orderCode||'Hồ sơ học viên')} · ${esc(h.canonicalId)}</p></div><div class="row wrap"><button class="btn" data-plan="list">← Bảng điều khiển</button>${h.status==='saved_local'?`<button class="btn" data-plan="export" data-id="${esc(h.id)}">Xuất hồ sơ bàn giao</button>`:''}</div></div><div class="plan-steps"><span>✓ ${h.conversationId?'Chat & tư vấn':'Hồ sơ học viên'}</span>${h.source==='chat_without_payment'?'':'<span>✓ Xác nhận nhận tiền</span>'}<span class="current">${h.status==='saved_local'?'✓ Phác đồ đã lưu':'3. Tạo phác đồ'}</span><span>4. Chăm sóc học viên</span></div>${h.status==='payment_review'?'<div class="notice">Khoản thanh toán đã thay đổi. Kiểm tra đơn trước khi mở lại phác đồ.</div>':`<iframe class="plan-editor-frame" src="/plan-editor/index.html?handoff=${encodeURIComponent(h.id)}" style="width:100%; height:calc(100vh - 180px); border:none; display:block; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);" title="Trình tạo phác đồ taophacdo" allow="clipboard-write"></iframe>`}`;
 
 const work=rows.filter(r=>r.status==='payment_review'||r.fulfillmentIssue||r.lessonStartsAt&&r.deliveryStatus!=='sent');
 const date=value=>value?new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'';
 const review=r=>{
  if(!r.fulfillmentIssue||!['owner','manager'].includes(S.user?.role))return '';
  const button=(resolution,label)=>` <button class="btn small" data-plan="resolve-fulfillment" data-resolution="${resolution}" data-id="${esc(r.id)}">${label}</button>`;
  return r.deliveryStatus?button('sent','Xác nhận đã gửi')+button('retry','Đã kiểm tra, gửi lại'):button('reopen','Kiểm tra lại');
 };
 const queue=work.length?`<details class="card"><summary>Việc cần theo dõi · ${work.length}</summary><div class="table-wrap"><table><thead><tr><th>Đơn / học viên</th><th>Trạng thái</th><th>Mở bài (giờ VN)</th><th>Hạn kiểm tra (giờ VN)</th><th></th></tr></thead><tbody>${work.map(r=>`<tr><td>${esc(r.orderCode)} · ${esc(S.customers.find(c=>c.id===r.customerId)?.name)}</td><td>${esc(r.reason||r.fulfillmentIssue||(r.status==='ready'?'Chờ tạo phác đồ':'Chờ gửi link'))}</td><td>${esc(date(r.lessonStartsAt))}</td><td>${esc(date(r.staffDueAt))}</td><td>${r.status==='payment_review'?'':`<button class="btn small" data-plan="open" data-id="${esc(r.id)}">Mở phác đồ</button>`+review(r)}</td></tr>`).join('')}</tbody></table></div></details>`:'';
 const reminders=['owner','manager'].includes(S.user?.role)?'<button type="button" class="btn small" data-plan="review-reminders">Duyệt nhắc gia hạn</button>':'';
 return `<div class="plan-workspace-actions">${reminders}${queue}</div><div class="plan-frame-slot"><div class="plan-frame-loading" role="status"><span class="boot-spinner" aria-hidden="true"></span> Đang tải QL Phác đồ…</div><iframe class="plan-editor-frame" src="/plan-ui/index.html${overviewEntry?'?overview='+encodeURIComponent(overviewEntry):''}#/${overviewEntry==='profit'?'analytics':'dashboard'}" title="Trang chủ taophacdo" allow="clipboard-write"></iframe></div>`;
}
export function initPlans(host){H=host;window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});document.addEventListener('click',event=>{if(dirty&&event.target.closest('[data-route]')){if(!window.confirm('Phác đồ có thay đổi chưa lưu. Bạn muốn chuyển màn hình?')){event.preventDefault();event.stopImmediatePropagation();}else dirty=false;}if(event.target.closest('[data-route=phacdo]')){overviewEntry='';selected=null;fromChat=false;}},true);document.addEventListener('click',async event=>{const el=event.target.closest('[data-plan]');if(!el)return;event.preventDefault();event.stopImmediatePropagation();const {plan:action,id}=el.dataset;if(dirty&&['list','open','prepare','customer','back-chat'].includes(action)&&!window.confirm('Phác đồ có thay đổi chưa lưu. Bạn muốn rời khỏi trình soạn?'))return;try{
 if(action==='overview'){overviewEntry=id;fromChat=false;selected=null;dirty=false;H.navigate('phacdo');return;}
 if(action==='back-chat'){fromChat=false;selected=null;dirty=false;if(returnConversation)H.openConversation(returnConversation);else H.navigate('inbox');return;}
 if(action==='resolve-fulfillment'){
  const {resolution}=el.dataset;
  if(resolution==='sent'&&!confirm('Bạn đã kiểm tra và thấy link được gửi đúng hội thoại?'))return;
  if(resolution==='retry'&&!confirm('Bạn đã kiểm tra trên kênh và xác nhận link chưa được gửi?'))return;
  el.disabled=true;
  await H.api('/plans/'+encodeURIComponent(id)+'/resolve-fulfillment',{method:'POST',body:{resolution}});
  await H.refresh();H.toast(resolution==='sent'?'Đã xác nhận kết quả gửi':'Đã đưa bàn giao trở lại hàng đợi');return;
 }
 if(action==='review-reminders'){
  el.disabled=true;
  const view=++reminderView;
  H.modal('Duyệt nhắc gia hạn','<p role="status">Đang kiểm tra lời nhắc đủ điều kiện…</p>','',true);
  try{
   const {rows,updatedAt,dailyRenewals,windowDays,eligibleCount,sourceWarning}=await readReminders();
   if(view!==reminderView||document.querySelector('#modal-title')?.textContent!=='Duyệt nhắc gia hạn')return;
   const daily=`<p>Gia hạn hôm nay · ${dailyRenewals.count} lượt · ${money(dailyRenewals.amount)} ghi nhận</p>`;
   const criteria=`<p><strong>${eligibleCount} lời nhắc có thể gửi qua chat.</strong> Hiển thị phác đồ trong vòng ${esc(windowDays)} ngày trước hoặc sau hạn.</p>`;
   const sourceStatus=sourceWarning?`<p role="status">${esc(sourceWarning)}</p>`:'';
   const entries=rows.map(r=>{
    const details=`<span><strong>${esc(r.name)}</strong> · ${esc(r.endDate.split('-').reverse().join('/'))}<br>${esc(r.channelName)}${r.channelName?' · ':''}${esc(r.reason)}${r.canSend?`<br>${esc(r.text)}`:''}</span>`;
    return r.canSend?`<label class="check-label" data-reminder-row><input name="reminder" type="checkbox" value="${esc(r.id)}">${details}</label>`:`<div class="check-label" data-reminder-row>${details}</div>`;
   }).join('');
   const controls=eligibleCount?'<p>Chọn tối đa 20 lời nhắc.</p><div class="form-error" role="alert"></div>':'';
   const send=eligibleCount?'<button class="btn primary" type="submit">Duyệt và gửi</button>':'';
   H.modal('Duyệt nhắc gia hạn',daily+criteria+sourceStatus+`<p>Cập nhật lúc ${esc(new Date(updatedAt).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}))} (giờ VN).</p>`+
    (entries?`<form id="plan-reminder-review">${controls}${entries}${send}</form>`:'<p>Chưa có học viên trong cửa sổ nhắc.</p>'),'',true);
  }catch(error){
   if(view===reminderView&&document.querySelector('#modal-title')?.textContent==='Duyệt nhắc gia hạn')H.modal('Duyệt nhắc gia hạn',`<p class="notice" role="alert">${esc(error.message||'Chưa tải được lời nhắc.')}</p><button class="btn" data-plan="review-reminders">Thử lại</button>`,'',true);
  }finally{el.disabled=false;}
  return;
 }
 if(action==='list'){
  const frame=document.querySelector('.plan-frame-slot iframe');
  if(frame?.contentWindow&&frame.contentDocument?.URL.includes('/plan-ui/')){
   overviewEntry='';
   const view=frame.contentWindow;
   const url=new URL(view.location.href);
   url.searchParams.delete('overview');
   view.history.replaceState(null,'',url.href);
   if(view.location.hash!=='#/dashboard')view.location.hash='/dashboard';
   else view.dispatchEvent(new Event('qld:clear-plan-filters'));
   view.scrollTo(0,0);return;
  }
  overviewEntry='';fromChat=false;selected=null;dirty=false;H.navigate('phacdo');H.render();return;
 }
 if(action==='prepare'){fromChat=false;el.disabled=true;const h=await H.api('/plans/prepare',{method:'POST',body:{orderId:id}});selected=h.id;H.closeModal();await H.refresh(false);H.navigate('phacdo');return;}
 if(action==='open'){fromChat=false;selected=id;dirty=false;H.render();return;}
 if(action==='customer'){returnConversation=document.querySelector('#reply-form')?.dataset.id||null;el.disabled=true;const existing=H.state.plan_handoffs.find(h=>h.customerId===id&&h.status==='saved_local');if(existing){selected=existing.id;fromChat=true;dirty=false;H.closeModal();H.navigate('phacdo');return;}const orders=H.state.orders.filter(o=>o.customerId===id&&o.total>0&&o.paid>=o.total&&o.status!=='cancelled').sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));const chat=H.state.conversations.find(c=>c.id===returnConversation&&c.customerId===id&&c.kind!=='comment'&&Number(c.threadType)!==1);
 if(orders.length){const h=await H.api('/plans/prepare',{method:'POST',body:{orderId:orders[0].id,conversationId:chat?.id}});selected=h.id;await H.refresh(false);}else{
  if(chat){const h=await H.api('/plans/prepare',{method:'POST',body:{customerId:id,conversationId:chat.id}});selected=h.id;}
  else selected='draft:'+id;
 }fromChat=true;dirty=false;H.closeModal();H.navigate('phacdo');return;}
 if(action==='export'){const data=await H.api('/plans/'+id+'/export');const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='phacdo-'+data.customer.customer_id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);H.toast('Đã xuất hồ sơ bàn giao; chưa đồng bộ production.');return;}
 }catch(e){el.disabled=false;H.toast(e.message,true);}},true);
 document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id!=='plan-reminder-review')return;
  event.preventDefault();event.stopImmediatePropagation();
  const button=form.querySelector('button[type=submit]');
  if(!button||button.disabled)return;
  const ids=new FormData(form).getAll('reminder');
  const status=form.querySelector('.form-error');
  if(!ids.length||ids.length>20){status.textContent='Chọn từ 1 đến 20 lời nhắc.';return;}
  button.disabled=true;
  try{
   const result=await H.api('/care/learner-reminders',{method:'POST',body:{ids}});
   reminderRead=null;H.closeModal();H.toast(`Đã gửi ${result.sent} · Bỏ qua ${result.skipped} · Cần kiểm tra ${result.review}`,result.review>0);
  }catch(error){status.textContent=error.message;button.disabled=false;}
 },true);
 window.addEventListener('message',async event=>{const frame=document.querySelector('.plan-editor-frame');if(event.origin!==location.origin||event.source!==frame?.contentWindow)return;
 if(event.data?.type==='qld:plan-ready'){frame.closest('.plan-frame-slot')?.classList.add('loaded');return;}
 if(event.data?.type==='qld:plan-roster-changed'){reminderRead=null;return;}
 if(event.data?.type==='qld:learner-profile'&&frame.closest('.plan-frame-slot')&&['owner','manager'].includes(H.state.user?.role)){
  const id=event.data.id;
  if(typeof id!=='string'||!id||id.length>200)return;
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id));
  if(event.source===document.querySelector('.plan-frame-slot iframe')?.contentWindow)
   await showLearnerProfile('learner_'+Array.from(new Uint8Array(bytes).slice(0,16),byte=>byte.toString(16).padStart(2,'0')).join(''),H);
  return;
 }
 if(event.data?.handoffId!==selected)return;if(event.data.type==='taophacdo:dirty'){dirty=true;return;}if(event.data.type==='taophacdo:plan-saved'){dirty=false;await H.refresh(false);const step=document.querySelector('.plan-steps .current');if(step)step.textContent='✓ Phác đồ đã lưu';const actions=document.querySelector('.page-head .row');if(actions&&!actions.querySelector('[data-plan=export]'))actions.insertAdjacentHTML('beforeend','<button class="btn" data-plan="export" data-id="'+esc(selected)+'">Xuất hồ sơ bàn giao</button>');H.toast('Đã lưu phác đồ và cập nhật hành trình học viên.');}if(event.data.type==='taophacdo:return'){if(dirty&&!window.confirm('Phác đồ chưa lưu. Quay lại?'))return;dirty=false;selected=null;if(fromChat){fromChat=false;if(returnConversation)H.openConversation(returnConversation);else H.navigate('inbox');}else await H.refresh();}});
}
