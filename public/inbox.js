import {chatName} from './chat-names.js';
import {rowIndex} from './row-index.js';
import {mobileComposerFocused} from './composer-keyboard.js';
import {handleComposerEnter,isMobileComposer} from './composer-keyboard.js';
import {beginChatDraftSend} from './chat-send-draft.js';
import {privateChatWaitMessage} from './private-chat-state.js';
import {metaReplyWindow} from './meta-reply-window.js';
import {chatComposerBusy} from './chat-composer-state.js';
import {upcomingAppointments,expiredAppointmentPreview} from './chat-appointments.js';
import {messageTimeline} from './chat-timeline.js';
import {chronologicalMessages} from './chat-message-sync.js';
import {staffControls,readStaffControls} from './care-staff-ui.js';
import {pinnedRows} from './chat-pins.js';
import {carePolicy,stageInfo} from './student-care.js';
import {channelConnected,conversationConnected,conversationActivityTime,hasConversationActivity} from './chat-connection-state.js';
import {chatTagStyle,groupAvatarHTML,listAvatarImage} from './chat-list-style.js';
import {formatChatCardTime} from './chat-card-time.js';
import {renderChatText} from './chat-text-content.js';
import {linkPreviewSlots,enhanceChatContent} from './chat-content-ui.js';
import {enhanceTopicMenus} from './chat-topic-menus.js';
import {sendQuickReply,previewQuickReply,topicPill} from './quick-replies.js';
import {prepareLearnerLookups} from './learner-lookups.js';
import {groupLearner} from './group-learner.js';
import {initConsultationReview,enhanceConsultationReview} from './consultation-review.js';
import {initForward,openForward} from './chat-forward.js';
import {initMessageInteractions,enhanceMessageInteractions} from './chat-interactions.js';
import {captureGroupMentions,initGroupMentions,showGroupMentions,groupMentionKeyboard} from './group-mentions.js';
import {progressFor,learnerStages} from './learner-progress.js';
import {tool,reminderPopup,cardPopup} from './chat-tools.js';
import {richMessage,enhanceRichCards} from './chat-message-rich.js';
import {mediaPicker} from './chat-media-picker.js';
import {showQuickChatOrder} from './quick-order.js';
import {emojiPopup,filterEmoji,rememberEmoji} from './emoji-picker.js';
import {enhanceChatNames,initChatNameControls} from './chat-name-ui.js';
import {icon} from './icons.js';
import {defaultFilters,filterThreads,unreadThreadCount,assignedIds,normalize,safeLink} from './inbox-model.js';
let H,F=structuredClone(defaultFilters),selected=new Set(),selectionMode=false,searchIn='',lastConv='',mediaTab='all',threadLimit=150,totalThreads=0,listQuery='';
const mentionStaff=new Map();let jumpTarget='',jumpUntil=0;const drafts=new Map();const uploading=new Set(),sendingConversations=new Set();let skipCapture=false;let openMenus=[];
let pendingDelete=[],pendingDeleteToken='',threadHolding=false;
export const inboxInteractionActive=()=>threadHolding||chatComposerBusy(document)||Boolean(document.querySelector('.bubble-wrap:hover,.bubble-wrap:focus-within,.message-tools:hover,.message-tools:focus-within,.message-more[open],.chat-message-menu-popup:hover,.chat-message-menu-popup:focus-within,.chat-menu[open],.chat-image-viewer[open],.chat-topic-bar:hover,.chat-topic-bar:focus-within,.chat-header-tags:hover,.chat-header-tags:focus-within'));
function initSendHold(){
 let hold=null,suppressUntil=0;
 const cancel=()=>{if(hold)clearTimeout(hold.timer);hold=null;threadHolding=false;};
 document.addEventListener('pointerdown',event=>{const button=event.target.closest('#reply-form [type=submit]');if(!button||event.button!==0||button.disabled)return;cancel();threadHolding=true;hold={x:event.clientX,y:event.clientY,timer:setTimeout(()=>{rememberInboxDraft();const c=active();if(!c)return cancel();const d=draft(c.id);d.note=!d.note;saveDrafts();suppressUntil=Date.now()+1200;cancel();paint();H.toast(d.note?'Chế độ ghi chú nội bộ · Bấm để lưu':'Chế độ gửi tin cho khách');},650)};});
 document.addEventListener('pointermove',event=>{if(hold&&Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>10)cancel();});
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,cancel,true);
 document.addEventListener('click',event=>{if(Date.now()<suppressUntil&&event.target.closest('#reply-form [type=submit]')){event.preventDefault();event.stopImmediatePropagation();}},true);
 document.addEventListener('contextmenu',event=>{if(event.target.closest('#reply-form [type=submit]'))event.preventDefault();});
}
let deletePreviewRequest=0;
async function deleteDialog(ids){const request=++deletePreviewRequest;try{pendingDelete=ids.map(id=>H.state.conversations.find(c=>c.id===id)).filter(Boolean).map(c=>({id:c.id,version:c.version}));if(!pendingDelete.length)return;pendingDeleteToken='';H.modal('Xóa hội thoại và dữ liệu khách hàng','<p id="chat-delete-loading" role="status">Đang kiểm tra phạm vi dữ liệu và trạng thái học viên…</p>');const preview=await H.api('/chat/delete/preview',{method:'POST',body:{items:pendingDelete}});if(request!==deletePreviewRequest||!document.querySelector('#chat-delete-loading'))return;pendingDeleteToken=preview.token;H.modal('Xóa hội thoại và dữ liệu khách hàng',`<form id="chat-delete-form"><p>Xóa vĩnh viễn hồ sơ khách/học viên đại diện, tiến trình học, lịch sử mua sắm, tin nhắn và dữ liệu liên quan trong hệ thống và Supabase.</p><table><thead><tr><th>Khách hàng / học viên</th><th>Trạng thái hiện tại</th></tr></thead><tbody>${preview.profiles.map(p=>`<tr><td>${e(p.name)}</td><td>${e(p.stageName)}</td></tr>`).join('')}</tbody></table><p>Phạm vi: ${preview.conversationCount} hội thoại liên quan; ${preview.recordCount} bản ghi trên hệ thống.</p>${preview.requiresStageConfirm?'<label><input name="confirmStage" type="checkbox" required> Tôi đã kiểm tra trạng thái học viên và đồng ý xóa toàn bộ dữ liệu liên quan.</label>':''}<p>Tin nhắn trên nền tảng gốc không bị xóa. Tin mới về sau tạo hồ sơ mới.</p><button type="submit" class="btn danger">Xác nhận xóa vĩnh viễn</button></form>`);}catch(err){if(request===deletePreviewRequest&&document.querySelector('#chat-delete-loading'))H.closeModal();H.toast(err.message);}}
export function forgetInboxConversations(ids){for(const id of ids){drafts.delete(id);selected.delete(id);}if(!selected.size)selectionMode=false;saveDrafts();}

export function compactChatHead(){
 if(H?.route()!=='inbox')return;const head=$('.chat-head'),panel=head?.querySelector('.chat-actions .chat-menu-panel');if(!panel)return;
 const identity=head.querySelector('.row:first-child>div:last-child');if(!identity)return;
 const meta=document.createElement('div');meta.className='chat-head-meta';
 for(const el of [identity.querySelector('.learner-progress-text'),identity.querySelector('small.muted'),identity.querySelector('.chat-assigned')])if(el){el.title=el.textContent;if(el.classList.contains('chat-assigned'))el.textContent=el.textContent.replace('Phụ trách: ','');meta.append(el);}identity.append(meta);
 const tools=document.createElement('div');tools.className='chat-head-tools';const info=head.querySelector('[data-bot=info]');if(info){info.innerHTML=icon('help',18);info.title='Thông tin AI';info.setAttribute('aria-label','Thông tin AI');}
 for(const el of head.querySelectorAll('.chat-name-icons button,[data-bot=toggle],[data-bot=info]'))tools.append(el);
 if(!tools.querySelector('[data-care=profile]'))tools.insertAdjacentHTML('beforeend',`<button type="button" class="chat-tool" data-care="profile" data-id="${e(active().customerId)}" title="Hồ sơ / Đơn" aria-label="Xem hồ sơ khách">${icon('users',18)}</button>`);
 tools.insertAdjacentHTML('beforeend',tool('Tạo lịch hẹn','reminders','calendar',active().id));head.querySelector('.care-profile-open')?.remove();head.querySelector('[data-action=customer-detail]')?.remove();
 head.querySelector('.row:nth-child(2)')?.prepend(tools);

 head.querySelector('[data-action=resolve-chat]')?.remove();
 const summary=head.querySelector('.chat-actions summary');summary.innerHTML=icon('more',18);summary.setAttribute('aria-label','Tùy chọn hội thoại');summary.title='Tùy chọn hội thoại';if(openMenus.includes('Tùy chọn hội thoại'))summary.parentElement.open=true;
}
function initThreadHold(){
 let hold=null,heldId='',until=0;const cancel=()=>{if(hold)clearTimeout(hold.timer);hold=null;threadHolding=false;};
 const toggle=id=>{if(selected.has(id))selected.delete(id);else if(selected.size<100)selected.add(id);else H.toast('Chọn tối đa 100 hội thoại mỗi lần.',true);redraw();};
 document.addEventListener('pointerdown',event=>{cancel();const row=event.target.closest('.conversation-item[data-id]');if(H.route()!=='inbox'||!row||event.button!==0||event.target.closest('input,button,a'))return;const id=row.dataset.id;threadHolding=true;if(event.pointerType==='mouse')event.preventDefault();hold={x:event.clientX,y:event.clientY,pointerId:event.pointerId,timer:setTimeout(()=>{if(H.route()!=='inbox'||!H.state.conversations.some(c=>c.id===id)){cancel();return;}heldId=id;until=Date.now()+1000;cancel();selectionMode=true;if(selected.size<100)selected.add(id);redraw();},600)};});
 document.addEventListener('pointermove',event=>{if(hold&&(event.pointerId!==hold.pointerId||Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>10))cancel();});
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,cancel,true);
 document.addEventListener('scroll',event=>{if(event.target?.matches?.('.conversation-list'))cancel();},true);
 document.addEventListener('dragstart',event=>{if(event.target.closest('.conversation-item'))event.preventDefault();});
 document.addEventListener('contextmenu',event=>{if(event.target.closest('.conversation-item')&&(hold||Date.now()<until))event.preventDefault();});
 document.addEventListener('click',event=>{const row=event.target.closest('.conversation-item[data-id]');if(H.route()!=='inbox'||!row||event.target.closest('input,button,a'))return;if(row.dataset.id===heldId&&Date.now()<until){event.preventDefault();event.stopImmediatePropagation();return;}if(selectionMode){event.preventDefault();event.stopImmediatePropagation();toggle(row.dataset.id);}},true);
}
function paint(){openMenus=[...document.querySelectorAll('.chat-menu[open]')].map(m=>m.querySelector('summary').getAttribute('aria-label')||m.querySelector('summary').textContent);skipCapture=true;try{H.render();}finally{skipCapture=false;}}
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const b=(label,action,id='',extra='')=>`<button type="button" class="btn small" data-chat="${action}" data-id="${e(id)}" ${extra}>${label}</button>`;
const sel=(label,name,items,value)=>`<label>${label}<select name="${name}" class="input">${items.map(([v,t])=>`<option value="${e(v)}" ${String(v)===String(value)?'selected':''}>${e(t)}</option>`).join('')}</select></label>`;
const active=()=>rowIndex(H.state.conversations).get($('#reply-form')?.dataset.id);
const date=v=>v?new Date(v).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'—';
const humanAgentOptOuts=new Map();
function conversationMetaWindow(c,provider=rowIndex(H.state.connections).get(c.connectionId)?.provider){
 if(!['facebook','instagram'].includes(provider)||c.kind==='comment'||c.privateReplyCommentId&&!c.lastInboundAt)return null;
 return {...metaReplyWindow(c.lastInboundAt),provider};
}
function metaComposer(c,note){
 const window=conversationMetaWindow(c);
 if(!window)return {};
 if(window.kind==='standard'){
  const minutes=window.minutesLeft;
  return {kind:'standard',message:`Còn ${Math.floor(minutes/60)} giờ ${minutes%60} phút để trả lời trong cửa sổ tiêu chuẩn của Meta`};
 }
 if(window.kind==='extended'&&window.provider==='facebook'){
  const humanAgent=!note&&humanAgentOptOuts.get(c.id)!==c.lastInboundAt;
  return {kind:'extended',message:'Đã quá cửa sổ trả lời tiêu chuẩn 24 giờ. Bạn vẫn gửi được bằng thẻ nhân viên hỗ trợ của Meta trong 7 ngày kể từ tin cuối của khách.',choice:!note,humanAgent,reason:!note&&!humanAgent?'Bật thẻ nhân viên hỗ trợ để gửi trong cửa sổ 7 ngày của Meta.':''};
 }
 const message=`Ngoài cửa sổ nhắn tin của Meta (khách nhắn cuối: ${window.inboundAt===null?'chưa có':date(window.inboundAt)}). Khách gửi tin mới cho trang thì cửa sổ mở lại. Bạn có thể mở hội thoại trong Meta Business Suite để kiểm tra cách gửi hợp lệ khác.`;
 return {kind:'closed',message,reason:note?'':message};
}
const storageKey=()=>`chat-drafts:${H?.state.user.id}`;
const freshDraft=()=>({text:'',note:false,quoteId:'',assetIds:[],assignedStaffId:'',mentionName:'',groupMentions:[],groupText:''});
function draft(id){if(!drafts.has(id))drafts.set(id,freshDraft());return drafts.get(id);}
function saveDrafts(){try{sessionStorage.setItem(storageKey(),JSON.stringify([...drafts]));}catch{}}
export function rememberInboxDraft(){const form=$('#reply-form');if(skipCapture||!H||H.route()!=='inbox'||!form)return;openMenus=[...document.querySelectorAll('.chat-menu[open]')].map(m=>m.querySelector('summary').getAttribute('aria-label')||m.querySelector('summary').textContent);const d=draft(form.dataset.id);captureGroupMentions(d,form.elements.text.value);d.text=form.elements.text.value;d.note=form.elements.note.checked;saveDrafts();}
export function inboxUnreadCount(S,q=''){return unreadThreadCount(S,q,F);}
export function inboxThreads(S,q,status){if(S.conversationPage){const index=rowIndex(S.conversations),customers=rowIndex(S.customers);return S.conversationPage.ids.map(id=>index.get(id)).filter(Boolean).map(c=>({...c,customerName:chatName(c,customers.get(c.customerId))}));}if(q!==listQuery){threadLimit=150;listQuery=q;}const threads=filterThreads(S,q,status,F);totalThreads=threads.length;return threads.slice(0,threadLimit);}
export function chatMessages(messages,conv,S,previous=null){
 const messageQuery=conv.id===lastConv?searchIn:'';const messageIndex=new Map([...(S.quoteMessages||[]),...S.messages].map(m=>[m.id,m])),users=new Map(S.users.map(u=>[u.id,u])),customers=new Map(S.customers.map(c=>[c.id,c])),mentions=new Map();for(const t of S.chatMentions||[]){if(!t.messageId)continue;const name=t.assignedStaffName||users.get(t.assignedStaffId)?.name||'Chưa phân công';mentions.set(t.messageId,[...new Set([...(mentions.get(t.messageId)||[]),name])]);}const ordered=chronologicalMessages(messages),timeline=messageTimeline(previous?[previous,...ordered]:ordered);return ordered.map(m=>{
  const timing=timeline.get(m.id),header=timing.separator?`<div class="chat-day">${e(timing.separator)}</div>`:'';
  const quote=messageIndex.get(m.quoteId),attachments=(m.attachments||[]).map(a=>{const url=safeLink(a.url);if(!url)return '';return `<a class="chat-attachment" href="${e(url)}" target="_blank" rel="noopener noreferrer">${a.type==='image'?`<img src="${e(url)}" alt="${e(a.name||'Ảnh')}" loading="lazy" referrerpolicy="no-referrer">`:a.type==='video'?`<span>▶ ${e(a.name||'Video')}</span>`:`<span>📎 ${e(a.name||'Tệp')}</span>`}</a>`;}).join('');
  const state={internal:'Ghi chú nội bộ',accepted:'API đã nhận',received:'Đã nhận',sent:'Đã gửi',sending:'Đang gửi',failed:'Gửi lỗi',unknown:'Cần kiểm tra trên Zalo',demo:'Mô phỏng'}[m.status]||m.status;
  return header+`<div class="bubble-wrap ${e(m.direction)} ${m.status==='failed'?'message-failed':''} ${timing.firstMinute?'message-first-minute':''} ${mentions.has(m.id)?'message-task-pending':''}" data-message="${e(m.id)}" data-first-minute="${timing.firstMinute}" data-message-version="${e(m.version?JSON.stringify([m.version,quote?.version,users.get(m.actor)?.name,customers.get(conv.customerId)?.name,mentions.get(m.id),messageQuery,timing.firstMinute]):'')}" ${messageQuery&&!normalize(m.text).includes(normalize(messageQuery))?'hidden':''}>
  ${m.senderType==='ai'?`<small class="message-sender">AI · ${e(S.chatbots?.find(b=>b.id===m.botId)?.name||'Chatbot')}</small>`:''}${m.senderType!=='ai'&&(conv.threadType===1)?`<strong class="message-sender">${e(m.senderName||(m.direction==='incoming'?(conv.threadType===1?'Thành viên':customers.get(conv.customerId)?.name):users.get(m.actor)?.name)||(m.direction==='incoming'?'Khách':'Bạn'))}</strong>`:''}
  <div class="bubble" title="Nhấn giữ để sao chép">${quote?`<button type="button" class="quote-block" data-chat="jump" data-id="${e(quote.id)}">↪ ${e(quote.text?.slice(0,200))}</button>`:''}${(richMessage(m,S,conv)??('<span>'+renderChatText(m,S,conv)+'</span>'+attachments))+linkPreviewSlots(m)}${mentions.has(m.id)?`<small class="message-task-assignees" aria-label="Nhân viên đang xử lý">- ${e(mentions.get(m.id).join(', '))}</small>`:''}<small class="message-info"><time datetime="${e(m.createdAt)}">${e(timing.time)}</time>${['failed','sending','unknown'].includes(m.status)?' · '+e(state):''}${m.error?' · '+e(m.error):''}</small></div>
  <div class="message-tools">${m.status==='failed'&&m.direction==='outgoing'&&!m.retryMessageId&&!m.orderStatusDraftId?b('↻ Gửi lại','retry-message',m.id,'aria-label="Gửi lại tin nhắn lỗi"'):m.retryMessageId?'<small>Đã tạo lượt gửi lại</small>':''}${m.direction!=='note'?b('↩ Trả lời','quote',m.id)+b('Chuyển tiếp','forward',m.id):''}${b('Sao chép','copy',m.id)}${b(m.pinned?'Bỏ ghim nội bộ':'Ghim nội bộ','pin-message',m.id)}${b('Nhắc việc','remind-message',m.id)}</div></div>`;
 }).join('');
}
export function syncChatPins(){
 const chat=$('.chat-messages'),id=$('#reply-form')?.dataset.id;if(!chat||!id||!H?.state)return;
 const old=$('.chat-pins'),opened=old?.open;old?.remove();
 const c=H.state.conversations.find(c=>c.id===id);if(!c)return;const pins=pinnedRows(H.state,c);
 if(pins.length)chat.insertAdjacentHTML('beforebegin',`<details class="chat-pins" ${opened?'open':''}><summary>📌 Danh sách ghim (${pins.length})<span>${e(pins[0].text||'Ảnh / video / tệp')}</span></summary><div class="chat-pin-list">${pins.map(m=>`<div class="chat-pin-row"><div class="chat-pin-content">${m.available?b(e(m.text||'Ảnh / video / tệp'),'jump',m.id):'<span>'+e(m.text||'Ảnh / video / tệp')+'</span>'}<small>${e(m.senderName||'Tin nhắn')} · ${m.remote?'Zalo':'Ghim nội bộ'}${m.attachments?.length?' · '+m.attachments.length+' tệp':''}</small></div>${m.remote?b('Bỏ ghim','unpin-platform',m.topicId):b('Bỏ ghim','pin-message',m.id)}</div>`).join('')}</div></details>`);
}
const allActiveChannels='Tất cả kênh đang hoạt động';
const channelSelectionLabel=(all,count)=>all?allActiveChannels:count+' kênh đã chọn';
function channelPicker(S){
 const active=[],inactive=[];
 for(const channel of S.connections)(channelConnected(channel)?active:inactive).push(channel);
 const selected=new Set(F.connectionIds||active.map(c=>c.id));
 const all=F.connectionIds===null||active.length>0&&active.every(c=>selected.has(c.id));
 const option=(c,isActive)=>{
  const status=c.status==='error'?'Lỗi':c.status==='configured'||c.status==='pending'?'Chưa kết nối':'Mất kết nối';
  const platform=S.providers[c.provider]?.label||c.provider;
  const detail=isActive?(c.provider==='threads'?' · Chưa hỗ trợ tin nhắn riêng qua API':''):' · '+status;
  return `<label><input type="checkbox" name="connectionIds" value="${e(c.id)}" ${isActive?'data-active-channel':''} ${selected.has(c.id)?'checked':''}><span>${e(c.name)}<small>${e(platform+detail)}</small></span></label>`;
 };
 const count=S.connections.filter(c=>selected.has(c.id)).length;
 const hasInactive=inactive.some(c=>selected.has(c.id));
 return `<details class="chat-channel-picker"><summary>${channelSelectionLabel(all&&!hasInactive,count)}</summary><div>
 <label><input type="checkbox" id="chat-channel-all" ${all?'checked':''}>${allActiveChannels}</label>
 ${active.map(c=>option(c,true)).join('')}
 ${inactive.length?`<div role="group" aria-labelledby="chat-inactive-channels"><div class="chat-channel-group-title" id="chat-inactive-channels">Kênh không hoạt động</div>${inactive.map(c=>option(c,false)).join('')}</div>`:''}
 </div></details>`;
}
function filterDialog(){const S=H.state;H.modal('Lọc hội thoại',`<form id="chat-filter-form"><div class="chat-filter-grid">
 ${sel('Loại hội thoại','type',[['all','Tất cả'],['personal','Cá nhân'],['group','Nhóm'],['stranger','Người lạ (đã xác định)']],F.type)}
 <div><span>Kênh</span>${channelPicker(S)}</div>
 ${sel('Số điện thoại','phone',[['all','Tất cả'],['yes','Có số điện thoại'],['no','Chưa có số điện thoại']],F.phone)}
 ${sel('Phản hồi','reply',[['all','Tất cả'],['waiting','Chưa trả lời'],['read-waiting','Đã đọc, chưa trả lời']],F.reply)}
 ${sel('Lưu trữ','archive',[['active','Đang hoạt động'],['archived','Đã lưu trữ nội bộ'],['all','Tất cả']],F.archive)}
 ${sel('Sắp xếp','sort',[['newest','Tin mới nhất'],['oldest','Tin cũ nhất'],['waiting','Chờ phản hồi lâu nhất']],F.sort)}
 ${sel('Lọc ngày theo','dateField',[['lastAt','Tin nhắn cuối'],['createdAt','Ngày tạo hội thoại']],F.dateField)}
 <label>Từ ngày<input class="input" type="date" name="from" value="${e(F.from)}"></label><label>Đến ngày<input class="input" type="date" name="to" value="${e(F.to)}"></label>
 </div><div class="row wrap">${b('Hôm nay','date-preset','0')}${b('7 ngày','date-preset','7')}${b('30 ngày','date-preset','30')}${b('90 ngày','date-preset','90')}</div>
 <label class="check-label"><input type="checkbox" name="pinned" ${F.pinned?'checked':''}>Chỉ hội thoại đã ghim</label>
 <fieldset><legend>Thẻ hội thoại</legend>${sel('Kết hợp thẻ','tagMode',[['any','Có ít nhất một thẻ'],['all','Có tất cả thẻ']],F.tagMode)}<div class="chat-check-grid">${[['__none__','Không gắn thẻ'],...S.tags.map(t=>[t.name,t.name])].map(([id,name])=>`<label><input name="tags" type="checkbox" value="${e(id)}" ${F.tags.includes(id)?'checked':''}>${e(name)}</label>`).join('')}</div></fieldset>
 <fieldset><legend>Nhân viên phụ trách</legend>${sel('Kết hợp nhân viên','assigneeMode',[['any','Nhân viên A hoặc B'],['all','Nhân viên A và B']],F.assigneeMode)}<div class="chat-check-grid">${[['__none__','Chưa phân công'],...S.users.filter(u=>u.active).map(u=>[u.id,u.name])].map(([id,name])=>`<label><input name="assignees" type="checkbox" value="${e(id)}" ${F.assignees.includes(id)?'checked':''}>${e(name)}</label>`).join('')}</div></fieldset>
 <div id="chat-channel-status" class="help-text" aria-live="polite"></div><p class="help-text">Bộ lọc được lưu riêng theo tài khoản nhân viên và giữ khi đăng nhập lại. Các nhóm điều kiện được kết hợp đồng thời. Ghim và lưu trữ chỉ áp dụng trong QL đa kênh.</p><button class="btn primary" type="submit">Áp dụng bộ lọc</button> ${b('Xóa bộ lọc','reset')}</form>`,'',true);
 const picker=$('.chat-channel-picker');
 const active=[...picker.querySelectorAll('[data-active-channel]')];
 picker.querySelector('#chat-channel-all').indeterminate=active.some(input=>input.checked)&&active.some(input=>!input.checked);
 void channelStatus();}
let channelStatusTimer;
async function channelStatus(){clearTimeout(channelStatusTimer);try{const rows=await H.api('/chat/channel-status'),el=$('#chat-channel-status');if(!el)return;el.innerHTML=rows.filter(c=>['facebook','instagram','threads'].includes(c.provider)).map(c=>`<p><strong>${e(c.name)}</strong>: ${c.provider==='threads'?'Hỗ trợ bài viết và bình luận công khai, gồm ảnh. Tin nhắn riêng Threads chưa được API tích hợp hỗ trợ.':c.sync?.status==='syncing'?'Đang đọc tin nhắn từ Meta…':c.sync?.status==='error'?e(c.sync.error):c.sync?.status==='attention'?e(c.sync.warning):c.sync?.syncedAt?(c.provider==='instagram'?'Đã đọc '+Number(c.sync.imported||0)+' tin từ Meta':'Đã đồng bộ Messenger')+' · '+e(date(c.sync.syncedAt)):'Đang nhập lịch sử tin nhắn…'} ${['facebook','instagram'].includes(c.provider)?b(c.provider==='instagram'?'Đồng bộ Instagram':'Đồng bộ Messenger','sync-facebook',c.id):''}${c.provider==='instagram'?'<br><small>'+e(c.webhook?.lastMessageEventAt?'Webhook tin nhắn gần nhất: '+date(c.webhook.lastMessageEventAt):'Chưa ghi nhận webhook tin nhắn Instagram.')+'</small>':''}</p>`).join('')||'Chưa có kênh Facebook / Instagram được cấp quyền trong tài khoản này.';if(rows.some(c=>c.sync?.status==='syncing'))channelStatusTimer=setTimeout(()=>{if($('#chat-channel-status'))void channelStatus();},2000);}catch(error){const el=$('#chat-channel-status');if(el)el.textContent='Không tải được trạng thái: '+error.message;H.toast(error.message,true);}}
function redraw(){rememberInboxDraft();paint();}
async function persistFilters(filters){const result=await H.api('/chat/filter-preferences',{method:'POST',body:{filters}});H.state.chatFilters=result.filters;F={...defaultFilters,...result.filters};try{localStorage.setItem('chat-filters:'+H.state.user.id,JSON.stringify(F));}catch{}if(H.state.conversationPage)await H.reloadFilters();}
function refreshLocal(result){const c=H.state.conversations.find(c=>c.id===result.id);if(c)Object.assign(c,result);}
async function patch(id,patch){const c=H.state.conversations.find(c=>c.id===id);const r=await H.api('/chat/conversations/'+id,{method:'PATCH',body:{...patch,version:c.version}});refreshLocal(r);redraw();}
function reminders(c){const current=c||active();if(current)return reminderPopup(H,current);H.modal('Nhắc hẹn','<p>Chọn hội thoại để xem và tạo nhắc hẹn.</p>');}
const groupLoads=new Map();
async function ensureGroupMembers(c){
 if(!c.group?.membersPreview)return;
 const key=H.state.user.id+':'+c.id;
 if(!groupLoads.has(key)){
  groupLoads.set(key,H.api('/chat/conversations/'+encodeURIComponent(c.id)+'/live?limit=1').finally(()=>groupLoads.delete(key)));
 }
 const {conversation}=await groupLoads.get(key),current=rowIndex(H.state.conversations).get(c.id);
 if(current===c&&conversation.version>=c.version)Object.assign(c,conversation);
}
function group(c){
 const rows=(c.group?.members||[]).map(m=>{const contact=H.state.conversations.find(v=>v.connectionId===c.connectionId&&v.threadType!==1&&!v.deletedAt&&String(v.externalUserId)===String(m.id)),p=H.state.customers.find(p=>p.id===contact?.customerId),name=p?.name||m.name||String(m.id),avatar=safeLink(p?.zaloAvatar||p?.avatar||m.avatar),stage=stageInfo(H.state,p?progressFor(H.state,p).stage:'NEW');return `<button type="button" class="learner-relation" data-member="${e(normalize(name))}" data-chat="open-group-member" data-id="${e(m.id)}" data-conversation="${e(c.id)}"><span class="avatar">${avatar?`<img src="${e(avatar)}" alt="" loading="lazy">`:e(name.slice(0,2))}</span><strong style="color:${e(stage?.color||'inherit')}">${e(name)}</strong></button>`;});
 H.modal('Thành viên nhóm',`<input class="input" id="chat-member-search" placeholder="Tìm tên thành viên…" aria-label="Tìm thành viên"><div class="learner-relations chat-group-list">${rows.join('')||'<p>Chưa có danh sách thành viên. Đồng bộ nhóm để cập nhật.</p>'}</div>${b('Đồng bộ thành viên','sync-group',c.id)}`);
}
function files(c){const rows=H.state.messages.filter(m=>m.conversationId===c.id);const media=rows.flatMap(m=>(m.attachments||[]).map(a=>({...a,messageId:m.id,createdAt:m.createdAt})));const links=rows.flatMap(m=>(m.text.match(/https?:\/\/[^\s<>]+/g)||[]).map(url=>({url,name:url,type:'link',messageId:m.id,createdAt:m.createdAt})));H.modal('Ảnh, tệp và liên kết',`<div class="row wrap">${['all','image','video','file','link'].map((k,i)=>b(['Tất cả','Ảnh','Video','Tệp','Liên kết'][i],'media-tab',k,mediaTab===k?'aria-pressed="true"':'')).join('')}</div><div class="chat-media-grid">${[...media,...links].filter(a=>mediaTab==='all'||a.type===mediaTab).map(a=>{const url=safeLink(a.url);return url?`<article><a href="${e(url)}" target="_blank" rel="noopener noreferrer">${a.type==='image'?`<img src="${e(url)}" alt="${e(a.name)}" loading="lazy" referrerpolicy="no-referrer">`:''}${e(a.name)}</a><small>${e(date(a.createdAt))}</small>${b('Tới tin nhắn','jump',a.messageId)}</article>`:'';}).join('')||'<p>Chưa có dữ liệu trong phần lịch sử đã đồng bộ.</p>'}</div><p class="help-text">Liên kết media do nền tảng cung cấp có thể hết hạn.</p>`,'',true);}
let quickRange=null,quickIndex=0;
async function showQuickChoices(queryOverride,rangeOverride){const box=$('#reply-form textarea'),list=$('#chat-quick-choices');if(!box||box.disabled||!list)return;const end=box.selectionStart,match=box.value.slice(0,end).match(/(?:^|\s)(\/[^\n/]*)$/);if(!match&&!rangeOverride){list.hidden=true;list.removeAttribute('aria-busy');quickRange=null;return;}quickRange=rangeOverride||{start:end-match[1].length,end,conversationId:active()?.id};const range=quickRange,query=normalize(queryOverride??match[1].slice(1).trim());
 if(!H.chatResourcesReady('replies')){
  list.hidden=false;list.setAttribute('aria-busy','true');list.textContent='Đang tải tin nhắn nhanh…';
  try{if(!await H.loadChatResources('replies')||quickRange!==range||!list.isConnected)return;}
  catch(err){if(quickRange===range)list.textContent=err.message;return;}
  finally{if(quickRange===range)list.removeAttribute('aria-busy');}
 }
 const rows=[...H.state.templates].sort((a,b)=>(a.sortOrder||1)-(b.sortOrder||1)).map((t,index)=>({...t,number:index+1})).filter(t=>t.enabled!==false&&(/^\d+$/.test(query)?t.number===Number(query):normalize([t.shortcut,t.name,t.text,t.number,H.state.quick_reply_topics?.find(x=>x.id===t.topicId)?.name].join(' ')).includes(query)));quickIndex=0;list.hidden=false;list.innerHTML='<div class="chat-quick-head"><span>STT</span><span>Chủ đề</span><span>Nội dung</span></div>'+rows.map(t=>`<button type="button" class="chat-quick-choice" data-chat="inline-template" data-id="${e(t.id)}" role="option" aria-selected="false"><span>${t.number}${t.shortcut?'<small>'+e(t.shortcut)+'</small>':''}</span><strong>${t.topicId?topicPill(H.state,t.topicId):e(t.name)}</strong><span>${e(t.text?.slice(0,180))}</span></button>`).join('')+(rows.length?'':'<p class="help-text">Không có tin nhắn nhanh phù hợp.</p>');markQuickChoice();}
function markQuickChoice(){const rows=[...document.querySelectorAll('#chat-quick-choices [role=option]')];rows.forEach((row,index)=>row.setAttribute('aria-selected',String(index===quickIndex)));rows[quickIndex]?.scrollIntoView({block:'nearest'});}
async function chooseQuickTemplate(id,insertOnly=false){const c=active(),t=H.state.templates.find(t=>t.id===id),box=$('#reply-form textarea'),range=quickRange;if(!c||!t||!box||box.disabled||range?.conversationId!==c.id)return;if(insertOnly||metaComposer(c,false).kind==='extended'){const customer=H.state.customers.find(p=>p.id===c.customerId),text=(t.blocks?.length?t.blocks.map(b=>b.text||'').filter(Boolean).join('\n\n'):t.text||'').replaceAll('{{name}}',customer?.name||'bạn'),d=draft(c.id),assets=[...new Set([...(d.assetIds||[]),...(t.blocks?.length?t.blocks.flatMap(b=>b.assetIds||[]):t.assetIds||[])])];if(assets.length>10){H.toast('Tối đa 10 ảnh/video trong một tin. Bỏ bớt tệp trước khi chọn mẫu.',true);return;}box.setRangeText(text,range.start,range.end,'end');d.text=box.value;d.assetIds=assets;d.templateSelection={start:range.start,end:range.start+text.length,text};const caret=range.start+text.length;quickRange=null;saveDrafts();paint();const current=$('#reply-form textarea');current.focus();current.setSelectionRange(caret,caret);current.dispatchEvent(new Event('input',{bubbles:true}));return;}box.setRangeText('',range.start,range.end,'end');rememberInboxDraft();quickRange=null;const list=$('#chat-quick-choices');if(list)list.hidden=true;try{const result=await sendQuickReply(H,c,t);H.render();if(result.status!=='done')H.toast(result.error||'Chưa rõ kết quả gửi. Kiểm tra trên kênh trước khi gửi lại.',true);}catch(error){H.toast(error.message,true);}}
function quickKeyboard(event){const list=$('#chat-quick-choices');if(!list||list.hidden)return false;const rows=[...list.querySelectorAll('[role=option]')];if(event.key==='Escape'){event.preventDefault();list.hidden=true;list.removeAttribute('aria-busy');quickRange=null;return true;}if(event.key==='Enter'&&list.hasAttribute('aria-busy')){event.preventDefault();return true;}if(['ArrowDown','ArrowUp'].includes(event.key)&&rows.length){event.preventDefault();quickIndex=(quickIndex+(event.key==='ArrowDown'?1:-1)+rows.length)%rows.length;markQuickChoice();return true;}if(['Enter','Tab'].includes(event.key)&&!event.altKey&&!event.shiftKey&&rows.length){event.preventDefault();if(!event.repeat){if(event.key==='Tab')void chooseQuickTemplate(rows[quickIndex].dataset.id,true);else rows[quickIndex]?.click();}return true;}return false;}
function templates(){const box=$('#reply-form textarea');if(!box)return;box.focus();const previous=draft(active().id).templateSelection;if(previous&&box.value.slice(previous.start,previous.end)===previous.text){showQuickChoices('',{start:previous.start,end:previous.end,conversationId:active().id});return;}box.setRangeText('/',box.selectionStart,box.selectionEnd,'end');box.dispatchEvent(new Event('input',{bubbles:true}));}
function assignment(c,bulk=false){const policy=c?(H.state.conversationCare||[]).find(p=>p.id===c.id)||carePolicy(H.state,c):null;H.modal('Phân công chăm sóc',`<form id="chat-assign-form" data-id="${e(c?.id||'')}" data-version="${c?.version||0}" data-bulk="${bulk}"><p class="help-text">${policy?'Tiến trình: '+e(stageInfo(H.state,policy.stage).name)+' · '+(policy.manual?'Có quyền ngoại lệ':'Theo mặc định hệ thống'): 'Cấu hình quyền cho các hội thoại đã chọn'}. Quyền riêng được ưu tiên trước mặc định hệ thống.</p>${staffControls({staffPermissions:policy?.staffPermissions},H.state.users)}<label class="check-label"><input type="checkbox" name="resetCare">Áp dụng quyền đang cấu hình trong Cài đặt cho tất cả nhân viên</label><button class="btn primary">Lưu phân công</button></form>`);const form=document.getElementById('chat-assign-form');form.elements.resetCare.onchange=()=>{if(!policy)return;const permissions=form.elements.resetCare.checked?policy.inheritedPermissions:policy.staffPermissions;for(const row of form.querySelectorAll('[data-care-user]')){const p=permissions[row.dataset.careUser]||{receive:true,mute:false};row.querySelector('[name=careReceive]').checked=p.receive;const mute=row.querySelector('[name=careMute]');mute.checked=!p.receive||p.mute;mute.disabled=!p.receive;}};}

function memberCheckboxes(connectionId){const directory=contactState();return directory.conversations.filter(c=>!c.deletedAt&&c.connectionId===connectionId&&c.threadType!==1&&c.externalUserId).map(c=>{const p=directory.customers.find(p=>p.id===c.customerId),name=p?.name||c.externalUserId,url=safeLink(p?.zaloAvatar||p?.avatar);return `<label class="check-label chat-group-member" data-member="${e(normalize(name))}"><input type="checkbox" name="memberIds" value="${e(c.externalUserId)}"><span class="chat-card-avatar">${url?'<img src="'+e(url)+'" alt="" loading="lazy">':e(name.slice(0,2))}</span><strong>${e(name)}</strong>${c.isFriend===false?'<small>Chưa kết bạn</small>':''}</label>`;}).join('')||'<p>Chưa có danh bạ được đồng bộ trên kênh này.</p>';}
let contactDirectory,directoryLoad;
async function loadContactDirectory(){
 const state=H.state;
 if(!state.conversationPage)return state;
 if(contactDirectory?.state===state)return contactDirectory.data;
 if(directoryLoad?.state===state)return directoryLoad.promise;
 const entry={state,promise:H.api('/state?view=inbox&list=directory')};
 directoryLoad=entry;
 try{
  const data=await entry.promise;
  if(H.state===state)contactDirectory={state,data};
  return data;
 }finally{if(directoryLoad===entry)directoryLoad=null;}
}
const contactState=()=>contactDirectory?.state===H.state?contactDirectory.data:H.state;
function contacts(){newConversation();}
function newConversation(){const S=H.state,channels=S.connections.filter(channelConnected),rows=contactState().conversations.filter(c=>c.kind!=='comment'&&c.threadType!==1&&conversationConnected(S,c)).sort((a,b)=>Number(b.isFriend===true)-Number(a.isFriend===true));H.modal('Cuộc trò chuyện mới',`<div class="chat-new-top">${b('＋ Tạo nhóm','new-group')}<span class="help-text">Mở hội thoại không tự gửi tin</span></div><form id="chat-new-phone-form" class="stack">${sel('Kênh trò chuyện','connectionId',channels.map(c=>[c.id,c.name]),channels[0]?.id||'')}<div class="chat-phone-row"><select name="countryCode" aria-label="Mã quốc gia"><option value="84">+84</option><option value="1">+1</option><option value="81">+81</option><option value="82">+82</option><option value="65">+65</option></select><input class="input" name="phone" type="tel" autocomplete="tel" aria-label="Số điện thoại mở hội thoại" placeholder="Nhập số điện thoại" required><button type="submit" class="btn small" aria-label="Mở hội thoại qua số điện thoại">↗</button></div></form><div class="row between"><h4>Danh bạ / bạn bè</h4><span class="badge">${rows.length}</span></div><input id="chat-contact-search" class="input" aria-label="Tìm trong danh bạ" placeholder="Tìm tên, số điện thoại…"><div class="chat-contact-list">${rows.map(c=>{const p=contactState().customers.find(p=>p.id===c.customerId),ch=S.connections.find(ch=>ch.id===c.connectionId),url=(p?.zaloAvatar||p?.avatar)?safeLink(p.zaloAvatar||p.avatar):'';return `<button type="button" class="chat-contact-row" data-chat="open-contact" data-id="${e(c.id)}" data-channel="${e(c.connectionId)}" data-contact="${e(normalize([p?.name,p?.phone,ch?.name].join(' ')))}">${url?'<img src="'+e(url)+'" alt="" loading="lazy" draggable="false">':'<span class="chat-contact-avatar">'+e((p?.name||'?').slice(0,2))+'</span>'}<span><strong>${e(p?.name||c.externalUserId||'Khách')}</strong><small>${e(p?.phone||'Chưa có SĐT')} · ${e(ch?.name)}${c.isFriend===true?' · Bạn bè':''}</small></span></button>`}).join('')||'<p>Chưa có danh bạ. Đồng bộ danh bạ trong phần Kênh kết nối.</p>'}</div><p id="chat-contact-empty" class="help-text" hidden>Không tìm thấy liên hệ trên kênh này.</p>`);filterContacts();}
function filterContacts(){const q=normalize($('#chat-contact-search')?.value),channel=$('#chat-new-phone-form [name=connectionId]')?.value;let n=0;for(const row of document.querySelectorAll('[data-contact]')){row.hidden=!row.dataset.contact.includes(q)||!!channel&&row.dataset.channel!==channel;if(!row.hidden)n++;}const empty=$('#chat-contact-empty');if(empty)empty.hidden=n>0;}

async function uploadMedia(files,id){if(uploading.has(id))return;rememberInboxDraft();uploading.add(id);try{const d=draft(id),conv=H.state.conversations.find(c=>c.id===id),channel=H.state.connections.find(c=>c.id===conv?.connectionId);if(channel?.provider==='instagram'){if(conv.kind==='comment')throw Error('Bình luận Instagram chưa hỗ trợ gửi ảnh.');for(const file of files){if(!['image/jpeg','image/png'].includes(file.type))throw Error('Ảnh chat Instagram cần định dạng JPG hoặc PNG.');if(file.size>8*1024*1024)throw Error('Ảnh chat Instagram tối đa 8 MB.');}}if(files.length+d.assetIds.length>10)throw Error('Tối đa 10 media mỗi tin.');for(const file of files){if(file.size>500*1024*1024)throw Error('Mỗi file tối đa 500 MB.');const status=$('#chat-upload-status');if(status)status.textContent='Đang tải '+file.name;const r=await fetch('/api/upload?conversationId='+encodeURIComponent(id),{method:'POST',headers:{'Content-Type':file.type,'X-Filename':encodeURIComponent(file.name),'X-CSRF-Token':H.state.user.csrf},body:file});const a=await r.json();if(!r.ok)throw Error(a.error||'Không tải được media.');document.dispatchEvent(new Event('workspace-assets-changed'));H.state.assets.unshift(a);d.assetIds.push(a.id);}saveDrafts();H.closeModal();paint();H.toast('Đã đính kèm media vào bản nháp.');}catch(err){H.toast(err.message,true);}finally{uploading.delete(id);const status=$('#chat-upload-status');if(status)status.textContent='';}}
function newGroupForm(seed){const channels=H.state.connections.filter(c=>c.provider==='zalo_personal'&&c.mode==='api'&&c.status==='connected');if(!['owner','manager'].includes(H.state.user.role))return H.toast('Cần quyền quản lý để tạo nhóm Zalo.',true);if(!channels.length)return H.toast('Cần kết nối kênh Zalo cá nhân API trước.',true);if(seed){channels.splice(0,channels.length,...channels.filter(ch=>ch.id===seed.connectionId));if(!channels.length)return H.toast('Kênh của khách hàng chưa sẵn sàng.',true);}H.modal('Tạo nhóm trên Zalo',`<form id="chat-new-group-form">${seed?`<input type="hidden" name="seedConversationId" value="${e(seed.id)}">`:""}${sel('Kênh Zalo','connectionId',channels.map(c=>[c.id,c.name]),channels[0].id).replace('name="connectionId"','name="connectionId" id="chat-new-group-channel"')}<label>Tên nhóm<input class="input" name="name" maxlength="50" required></label><p>Chọn 2–100 thành viên từ danh bạ đã đồng bộ</p><input class="input" id="chat-member-search" placeholder="Tìm tên thành viên…" aria-label="Tìm thành viên"><div id="chat-new-members" class="chat-member-options">${memberCheckboxes(channels[0].id)}</div><label class="check-label"><input name="confirm" type="checkbox" required>Tôi xác nhận tạo nhóm và thêm các thành viên trên Zalo thật.</label><button class="btn primary">Tạo nhóm trên Zalo</button></form>`);if(seed){const input=[...document.querySelectorAll('#chat-new-members input')].find(x=>x.value===seed.externalUserId);if(input){input.checked=true;input.disabled=true;}}}
function groupActionForm(c,action){const labels={rename:'Đổi tên nhóm',add:'Thêm thành viên',remove:'Xóa thành viên',leave:'Rời nhóm',disband:'Giải tán nhóm'};let fields='';if(action==='rename')fields=`<label>Tên mới<input class="input" name="name" value="${e(c.title||c.group?.name||'')}" maxlength="50" required></label>`;if(action==='add')fields=`<div class="chat-member-options">${memberCheckboxes(c.connectionId)}</div>`;if(action==='remove')fields=`<div class="chat-member-options">${(c.group?.members||[]).filter(m=>m.id!==c.group?.ownId).map(m=>`<label class="check-label"><input type="checkbox" name="memberIds" value="${e(m.id)}">${e(m.name)}</label>`).join('')||'<p>Đồng bộ nhóm trước để lấy danh sách thành viên.</p>'}</div>`;if(['leave','disband'].includes(action))fields=`<p class="notice">${action==='disband'?'Giải tán nhóm cho tất cả thành viên. Không thể hoàn tác từ QL đa kênh.':'Tài khoản Zalo sẽ rời nhóm và không tiếp tục nhận tin từ nhóm này.'}</p><label>Nhập chính xác tên nhóm: ${e(c.title||c.group?.name)}<input class="input" name="confirmName" required autocomplete="off"></label>`;H.modal(labels[action]+' — Zalo',`<form id="chat-group-action-form" data-id="${e(c.id)}"><input type="hidden" name="action" value="${e(action)}">${fields}<label class="check-label"><input name="confirm" type="checkbox" required>Tôi xác nhận thao tác này thay đổi nhóm Zalo thật.</label><p class="help-text">Nếu mạng gián đoạn, kiểm tra nhóm trên Zalo hoặc đồng bộ trước khi thử lại.</p><button class="btn primary">${labels[action]}</button></form>`);}
function jumpToMessage(id){if(Date.now()>jumpUntil){jumpTarget='';return;}const row=[...document.querySelectorAll('[data-message]')].find(r=>r.dataset.message===id);if(!row){void H.loadFullChat?.(active()?.id).then(changed=>{if(changed){jumpUntil=Date.now()+5000;jumpToMessage(id);}}).catch(error=>H.toast(error.message,true));return;}searchIn='';row.hidden=false;row.scrollIntoView({block:'center'});row.classList.add('chat-highlight');setTimeout(()=>row.classList.remove('chat-highlight'),3000);}
async function showMentionChoices(){const c=active(),list=$('#chat-mention-choices');if(!c||!list)return;const d=draft(c.id);if(!d.text.startsWith('#')){list.hidden=true;d.assignedStaffId='';d.mentionName='';return;}if(d.assignedStaffId&&d.text.startsWith('#'+d.mentionName+' ')){list.hidden=true;return;}d.assignedStaffId='';d.mentionName='';list.hidden=false;list.textContent='Đang tải nhân viên…';try{if(!mentionStaff.has(c.id)){const data=await H.api('/chat/conversations/'+c.id+'/task-staff');mentionStaff.set(c.id,data.users);}if(active()?.id!==c.id||list!==$('#chat-mention-choices'))return;const text=draft(c.id).text;if(!text.startsWith('#')){list.hidden=true;return;}const query=normalize(text.slice(1).trim()),rows=mentionStaff.get(c.id).filter(u=>normalize(u.name).includes(query));list.innerHTML='<small>Nhắc việc nội bộ · Chọn nhân viên rồi nhập nội dung</small>'+rows.map(u=>b(e(u.name),'mention-staff',u.id,'role="option"')).join('')+(rows.length?'':'<p>Không tìm thấy nhân viên phù hợp.</p>');}catch(err){list.textContent=err.message;}}
function composerExtras(c){const d=draft(c.id),q=H.state.messages.find(m=>m.id===d.quoteId);return `<div class="chat-draft-context">${q?`<div class="quote-block">${d.text.startsWith('#')?'Đang nhắc việc':'Đang trả lời'}: ${e(q.text?.slice(0,180))}${b('×','clear-quote')}</div>`:''}${d.assetIds.map(id=>{const a=H.state.assets.find(a=>a.id===id);return a?`<span class="tag">📎 ${e(a.name)} ${b('×','remove-media',id)}</span>`:'';}).join('')}</div>`;}
function menu(label,body,cls=''){return '<details class="chat-menu '+cls+'"><summary>'+label+'</summary><div class="chat-menu-panel">'+body+'</div></details>';}
function placeInboxToolbar(){
 const root=document.querySelector('.inbox-layout'),list=root?.querySelector('.conversation-list'),topbar=document.querySelector('.topbar');if(H?.route()!=='inbox'||!list||!topbar)return;
 const desktop=matchMedia('(min-width:761px)').matches&&!matchMedia('(hover:none) and (pointer:coarse) and (max-width:1400px)').matches;let portal=topbar.querySelector('.inbox-topbar-tools');
 if(desktop){if(!portal){portal=document.createElement('div');portal.className='inbox-topbar-tools';portal.setAttribute('aria-label','Công cụ hội thoại');topbar.append(portal);}for(const selector of ['.toolbar','.conversation-search','.chat-toolbar','.chat-bulk']){const tools=list.querySelector(':scope > '+selector);if(tools)portal.append(tools);}topbar.classList.add('inbox-topbar');}
 else{if(portal){const tools=portal.querySelector('.toolbar'),search=portal.querySelector('.conversation-search'),manage=portal.querySelector('.chat-toolbar');const bulk=portal.querySelector('.chat-bulk');if(bulk)list.prepend(bulk);if(manage)list.prepend(manage);if(search)list.prepend(search);if(tools)list.prepend(tools);portal.remove();}topbar.classList.remove('inbox-topbar');}
}
window.addEventListener('resize',placeInboxToolbar);
function cardState(row){
 return row.classList.contains('active')?'active':row.classList.contains('chat-unread')?'unread':'rest';
}
function remindersByConversation(reminders=[]){
 const byConversation=new Map();
 for(const reminder of reminders){
  let rows=byConversation.get(reminder.conversationId);
  if(!rows){rows=[];byConversation.set(reminder.conversationId,rows);}
  rows.push(reminder);
 }
 return byConversation;
}
export function enhanceInboxRows(previousRows=[]){
 const list=$('.conversation-list'),tools=$('.inbox-topbar-tools')||list,S=H.state;
 const previousStates=new Map([...previousRows].map(row=>[row.dataset.id,cardState(row)]));
 const now=Date.now();
 const convMap=rowIndex(S.conversations),customerMap=rowIndex(S.customers),connectionMap=rowIndex(S.connections);
 const notificationIds=new Set(S.notificationConversationIds),tagColors=new Map(S.tags.map(tag=>[tag.name,tag.color]));
 const learnerState=prepareLearnerLookups({...S}),appointments=remindersByConversation(S.chat_reminders);
 for(const key of ['all','unread','action-needed','scheduled','waiting-reply']){
  const tab=tools.querySelector('[data-action=filter][data-id="'+key+'"]');
  if(!tab)continue;
  const count=S.conversationPage?.counts?.[key]??filterThreads(S,listQuery,key,F).length;
  tab.classList.toggle('chat-filter-populated',key!=='all'&&count>0);tab.dataset.count=count;tab.title=count+' hội thoại';
  tab.querySelector('.chat-tab-count')?.remove();
  tab.insertAdjacentHTML('beforeend',` <span class="chat-tab-count">(${count})</span>`);
 }
 for(const el of list.querySelectorAll('.conversation-item')){
  const c=convMap.get(el.dataset.id),p=customerMap.get(c.customerId),grow=el.querySelector('.grow');
  const heading=el.querySelector('h3'),platform=el.querySelector('.social'),avatar=el.querySelector('.avatar');
  const url=safeLink(p?.zaloAvatar||p?.avatar),reminders=appointments.get(c.id),learner=groupLearner(learnerState,c);
  el.classList.add('chat-list-compact');el.dataset.lastAt=c.lastAt||'';el.classList.toggle('chat-unread',c.unread===true);
  const previousState=previousStates.get(c.id);
  if(previousState&&previousState!==cardState(el)){
   el.classList.add('chat-card-color-changing');
   el.style.setProperty('--chat-card-previous-bg',`var(--chat-card-${previousState}-bg)`);
  }
  if(learner){
   const stage=progressFor(learnerState,learner).stage;
   el.style.setProperty('--progress-color',stageInfo(S,stage).color);el.dataset.progress=stage;el.title=learnerStages[stage].name;
  }
  el.classList.toggle('chat-row-selected',selected.has(c.id));
  if(selectionMode)el.insertAdjacentHTML('afterbegin',`<input class="chat-select" type="checkbox" data-chat-select="${e(c.id)}" aria-label="Chọn hội thoại ${e(c.title||p?.name)}" ${selected.has(c.id)?'checked':''}>`);
  heading.title=heading.textContent;
  const preview=grow.querySelector('p');
  if(preview){
   if(!hasConversationActivity(c))preview.textContent='Chưa đồng bộ tin nhắn';
   else if(expiredAppointmentPreview(reminders,c))preview.textContent='';
  }
  const stamp=formatChatCardTime(conversationActivityTime(c),now),top=document.createElement('div');
  grow.querySelector('.row')?.remove();top.className='chat-list-title';heading.before(top);top.append(heading);
  const muted='<span class="chat-muted-icon" title="Đã tắt thông báo" aria-label="Đã tắt thông báo"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 3l18 18M10 4a6 6 0 0 1 8 6v4l2 3h-3M6 7a6 6 0 0 0 0 3v4l-2 3h9M10 21h4"/></svg></span>';
  top.insertAdjacentHTML('beforeend',`${notificationIds.has(c.id)?'':muted}${stamp?`<time>${stamp}</time>`:''}`);
  if(avatar){
   const wrap=document.createElement('div');
   wrap.className='chat-list-avatar';avatar.before(wrap);wrap.append(avatar);avatar.dataset.initials=avatar.textContent;
   if(c.threadType===1){avatar.classList.add('chat-group-avatar');avatar.innerHTML=groupAvatarHTML(c);}
   else if(url){avatar.classList.add('list-avatar');avatar.insertAdjacentHTML('beforeend',listAvatarImage(url,40));}
   if(platform)wrap.append(platform);
  }
  const [appointment]=upcomingAppointments(reminders,c.id);
  const appointmentIcon=appointment?`<span class="chat-appointment-icon" data-due-at="${e(appointment.dueAt)}" title="${e(appointment.title)}" aria-label="Có lịch hẹn sắp tới">${icon('clock',14)}<span class="chat-appointment-summary">${e(new Date(appointment.dueAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'}))} · ${e(appointment.title)}</span></span>`:'';
  const tags=(c.tags||[]).slice(0,2).map(tag=>`<span class="chat-list-tag" style="${chatTagStyle(tagColors.get(tag))}">${e(tag)}</span>`).join('');
  const metaWindow=conversationMetaWindow(c,connectionMap.get(c.connectionId)?.provider||'');
  const windowLabel=metaWindow&&metaWindow.kind!=='standard'?'<span class="chat-meta-window-label">Ngoài cửa sổ 24h</span>':'';
  grow.insertAdjacentHTML('beforeend',`<div class="chat-list-meta">${windowLabel}${c.pinned?'<span title="Đã ghim">📌</span>':''}${appointmentIcon}${tags}${draft(c.id).text?'<span>Bản nháp</span>':''}</div>`);
 }
 const page=H.state.conversationPage;
 if(page?.previous)list.insertAdjacentHTML('beforeend','<button type="button" class="btn small" data-action="conversation-page" data-id="previous">Trang trước</button>');
 if(page?.next)list.insertAdjacentHTML('beforeend','<button type="button" class="btn small" data-action="conversation-page" data-id="next">Xem thêm hội thoại</button>');
 if(!page&&totalThreads>threadLimit)list.insertAdjacentHTML('beforeend',b('Xem thêm hội thoại ('+Math.min(150,totalThreads-threadLimit)+')','more-threads'));
}
export function enhanceInbox(previousRows){if(!H||H.route()!=='inbox')return;for(const id of selected)if(!H.state.conversations.some(c=>c.id===id))selected.delete(id);
 const root=$('.inbox-layout');if(!root)return;const S=H.state;
 const pending=(S.chat_reminders||[]).filter(r=>r.status==='pending'&&Date.parse(r.dueAt)<=Date.now()).length;
 const count=Object.entries(F).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(defaultFilters[k])).length;
 const list=root.querySelector('.conversation-list'),statusBar=root.previousElementSibling;
 if(statusBar?.classList.contains('toolbar'))list.prepend(statusBar);
 const searchRow=list.querySelector('.conversation-search');searchRow.insertAdjacentHTML('afterbegin',b('✎','new-conversation','','aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới"'));searchRow.insertAdjacentHTML('beforeend',b('☷'+(count?' · '+count:''),'filters','','aria-label="Bộ lọc và sắp xếp" title="Bộ lọc và sắp xếp"'));searchRow.insertAdjacentHTML('afterend',`<div class="chat-toolbar">${menu('Quản lý ▾',b('Trạng thái kênh / Đồng bộ','channel-status')+b('Xóa lọc','reset')+b('Nhắc chăm sóc'+(pending?' · '+pending+' đến hạn':''),'all-reminders')+b('Danh bạ','contacts')+b('+ Nhóm Zalo','new-group')+b('Phím tắt','help')+b(selectionMode?'Thoát chọn nhiều':'Chọn nhiều hội thoại','selection-mode')+b('Chọn tất cả kết quả','select-all'))}</div>${selected.size?'<div class="chat-bulk"><small>'+selected.size+' đã chọn</small>'+b('Xóa','bulk-delete','','aria-label="Xóa hội thoại đã chọn"')+b('Hủy chọn','clear-selection','','aria-label="Hủy chọn hội thoại"')+menu('Xử lý ▾',b('Phân công','bulk-assign')+b('Đã đọc','bulk-read')+b('Lưu trữ','bulk-archive')+b('Bỏ chọn','clear-selection'))+'</div>':''}`);

 placeInboxToolbar();
 enhanceInboxRows(previousRows);const c=active();if(!c)return;if(lastConv!==c.id){searchIn='';lastConv=c.id;}
 const form=$('#reply-form'),d=draft(c.id);form.elements.text.required=false;form.elements.text.value=d.text;form.elements.note.checked=d.note;
 form.insertAdjacentHTML('afterbegin',composerExtras(c));
 if(d.assetIds.some(id=>!rowIndex(S.assets).has(id))&&!H.chatResourcesReady('media')){
  void H.loadChatResources('media').then(loaded=>{
   if(loaded&&form.isConnected)form.querySelector('.chat-draft-context').outerHTML=composerExtras(c);
  }).catch(()=>{});
 }form.querySelector('textarea').insertAdjacentHTML('beforebegin','<div id=chat-mention-choices role=listbox aria-label="Nhân viên nhận việc" hidden></div>');form.querySelector('textarea').insertAdjacentHTML('beforebegin','<div id=chat-group-mentions role=listbox aria-label="Thành viên nhóm" hidden></div><div id=chat-quick-choices role=listbox aria-label="Tin nhắn nhanh" hidden></div>');if(jumpTarget){const target=jumpTarget;requestAnimationFrame(()=>jumpToMessage(target));}
 const emptyRow=form.querySelector(':scope > .row');if(emptyRow&&!emptyRow.querySelector('span')?.textContent.trim()){const note=emptyRow.querySelector('[name=note]');if(note)form.append(note);emptyRow.remove();}const tags=form.querySelector('.quick-tag-bar');if(tags){for(const row of tags.children)if(!row.children.length)row.remove();if(tags.querySelector('button')){tags.setAttribute('aria-label','Gán nhãn hội thoại');form.querySelector('textarea').before(tags);}else tags.remove();}
 const composeRow=form.querySelector('textarea').nextElementSibling;composeRow.classList.add('chat-compose-row');
 composeRow.querySelector('[data-action="reply-templates"]')?.remove();
 const toolbar=composeRow.querySelector('.row');toolbar.querySelector('[data-action=ai-reply]')?.remove();
 toolbar.innerHTML='<div class="chat-compose-tools">'+tool('Danh thiếp','contact-card','users')+tool('Emoji','emoji','heart')+tool('Đính kèm ảnh hoặc video','upload','upload')+tool('Bộ sưu tập','choose-media','image')+tool('Tin nhắn nhanh','templates','note')+`<button type="button" class="chat-tool" data-action="ai-reply" data-id="${e(c.id)}" title="Gợi ý AI" aria-label="Gợi ý AI">${icon('spark',20)}</button>`+tool('Tạo đơn','quick-order','bag')+`<button type="button" class="chat-tool" data-chat="toggle-note" aria-label="Ghi chú nội bộ" aria-pressed="${d.note}" title="${d.note?'Chuyển sang gửi tin cho khách':'Chuyển sang ghi chú nội bộ'}">${icon('note',20)}</button>`+'</div>';

 composeRow.append(toolbar);composeRow.append(form.querySelector('[type=submit]'));
 updateReplyComposer();
 if(!form.elements.text.disabled){if(d.text.startsWith('#'))showMentionChoices();showQuickChoices();}

 const head=$('.chat-head');if(c.careTaskPrompt)head.insertAdjacentHTML('afterend',`<div class="notice care-task-prompt">Bạn đã xử lý xong nhắc việc. Bạn có muốn ẩn và tắt thông báo hội thoại này?<button class="btn small" data-chat="dismiss-care-task" data-id="${e(c.id)}">Ẩn & tắt thông báo</button><span>Chưa chọn: tiếp tục hiển thị và nhận thông báo.</span></div>`);head.classList.add('chat-head-compact');head.insertAdjacentHTML('beforeend',`<div class="chat-actions">${menu('Hội thoại ▾','<h4>Chăm sóc</h4>'+b('Phân công','assign',c.id)+b('Nhắc hẹn','reminders',c.id)+'<h4>Nội dung</h4>'+b('Ảnh / tệp / link','files',c.id)+(c.threadType===1?b('Thành viên nhóm','group',c.id):b('Lịch sử khách','customer-history',c.customerId))+'<label class="chat-message-search">Tìm trong chat<input id="chat-message-search" class="input" value="'+e(searchIn)+'" placeholder="Nội dung tin nhắn…"></label><h4>Trạng thái</h4>'+b(c.pinned?'Bỏ ghim':'Ghim hội thoại','pin',c.id)+b(c.unread?'Đánh dấu đã đọc':'Đánh dấu chưa đọc','read',c.id)+b(c.archived?'Bỏ lưu trữ':'Lưu trữ','archive',c.id)+b('Xóa hội thoại','delete-conversation',c.id))}</div>`);

 syncChatPins();
 const assignees=((S.conversationCare||[]).find(p=>p.id===c.id)?.notifyStaffIds||carePolicy(S,c).notifyStaffIds).map(id=>S.users.find(u=>u.id===id)?.name).filter(Boolean);if(assignees.length)head.querySelector('.row>div:last-child').insertAdjacentHTML('beforeend',`<small class="chat-assigned">Phụ trách: ${e(assignees.join(', '))}</small>`);
 if(c.threadType===1){head.querySelector('.row small').textContent=(S.connections.find(x=>x.id===c.connectionId)?.name||'')+' · Hội thoại nhóm';}if(c.threadType===1)head.querySelector('h3').textContent=(c.localGroupName&&c.title?c.title:c.group?.name||c.title)||S.customers.find(p=>p.id===c.customerId)?.name||'Nhóm';
 for(const m of document.querySelectorAll('.chat-menu'))if(openMenus.includes(m.querySelector('summary').textContent))m.open=true;
 const side=$('.chat-side');side.insertAdjacentHTML('beforeend',`<div class="side-section"><h4>Ghi chú nội bộ</h4>${S.messages.filter(m=>m.conversationId===c.id&&m.direction==='note').slice(-5).map(m=>`<p class="small">${e(m.text)}<br><span class="muted">${e(date(m.createdAt))}</span></p>`).join('')||'<p class="muted">Chưa có ghi chú</p>'}${b('Viết ghi chú','note')}</div>`);
 enhanceChatNames(H);enhanceTopicMenus(H,c);enhanceRichCards(H);enhanceChatContent(H,c);enhanceMessageInteractions();enhanceConsultationReview();
}
function updateReplyComposer(){
 const form=$('#reply-form'),c=active();if(!form||!c)return;
 const note=form.elements.note.checked,wait=note?'':privateChatWaitMessage(c),meta=metaComposer(c,note);
 let privateNotice=form.querySelector('[data-private-chat-wait]');
 if(wait&&!privateNotice){privateNotice=document.createElement('p');privateNotice.className='help-text';privateNotice.dataset.privateChatWait='';privateNotice.setAttribute('role','status');privateNotice.textContent=wait;form.prepend(privateNotice);}
 if(!wait)privateNotice?.remove();
 const metaNotice=form.querySelector('.chat-meta-window'),kind=meta.choice?'choice':meta.kind;
 if(metaNotice?.dataset.kind!==kind){
  metaNotice?.remove();
  if(kind)form.insertAdjacentHTML('afterbegin',`<div class="chat-meta-window" data-kind="${kind}"><p id="chat-meta-window-status" role="status"></p>${meta.choice?'<label class="check-label"><input type="checkbox" name="humanAgent">Gửi bằng thẻ nhân viên hỗ trợ (HUMAN_AGENT)</label>':''}${kind==='closed'?'<a class="btn small" href="https://business.facebook.com/latest/inbox/" target="_blank" rel="noopener noreferrer">Mở Meta Business Suite</a>':''}</div>`);
 }
 const status=form.querySelector('#chat-meta-window-status');
 if(status&&status.textContent!==meta.message)status.textContent=meta.message;
 if(meta.choice)form.elements.humanAgent.checked=meta.humanAgent;
 const blocked=meta.kind==='closed'&&!note,button=form.querySelector('[type=submit]');
 form.elements.text.disabled=blocked;
 for(const tool of form.querySelectorAll('.chat-compose-tools button:not([data-chat=toggle-note]):not([data-chat=quick-order])'))tool.disabled=blocked;
 if(blocked){
  for(const list of form.querySelectorAll('[role=listbox]'))list.hidden=true;
  form.elements.text.setAttribute('aria-describedby','chat-meta-window-status');
 }else form.elements.text.removeAttribute('aria-describedby');
 button.disabled=sendingConversations.has(c.id)||!!wait||!!meta.reason;
 button.title=meta.reason||'Nhấn giữ để chuyển giữa gửi tin và ghi chú nội bộ';
 button.innerHTML=(note?'Lưu ghi chú':'Gửi')+' '+icon(note?'note':'send',18);
 form.classList.toggle('compose-note',note);
 form.elements.text.placeholder=note?'Viết ghi chú nội bộ...':'Trả lời từ '+H.state.user.name;
}
export function enhanceLiveMessages(){const c=active();if(!c)return;updateReplyComposer();enhanceRichCards(H);enhanceChatContent(H,c);enhanceMessageInteractions();}
async function bulk(patch){const items=[...selected].map(id=>H.state.conversations.find(c=>c.id===id)).filter(Boolean).map(c=>({id:c.id,version:c.version}));await H.api('/chat/bulk',{method:'POST',body:{items,patch}});selected.clear();H.closeModal();await H.refresh();}
function insertText(text){const c=active(),d=draft(c.id);rememberInboxDraft();d.text+=(d.text?'\n':'')+text;H.closeModal();paint();$('#reply-form textarea').focus();}
async function copyMessage(id){
 const m=H.state.messages.find(m=>m.id===id),text=[m?.text,...(m?.attachments||[]).map(a=>a.url),m?.contactCard?.phone].filter(Boolean).join('\n');if(!text)return;
 try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);H.toast('Đã sao chép');return;}}catch{}
 const focused=document.activeElement,box=document.createElement('textarea');box.value=text;box.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(box);box.select();let copied=false;try{copied=document.execCommand('copy');}catch{}box.remove();focused?.focus({preventScroll:true});
 if(copied)H.toast('Đã sao chép');else H.modal('Sao chép nội dung',`<textarea class="input" rows="8" readonly>${e(text)}</textarea><p>Chọn nội dung rồi nhấn Ctrl+C.</p>`);
}
function initMessageHold(){
 let hold=null,suppressUntil=0;const cancel=()=>{if(hold)clearTimeout(hold.timer);hold=null;};
 document.addEventListener('pointerdown',event=>{cancel();const bubble=event.target.closest('.bubble-wrap[data-message] .bubble');if(H.route()!=='inbox'||!bubble||event.button!==0||event.target.closest('a,button,input,video'))return;const id=bubble.closest('[data-message]').dataset.message,conversationId=active()?.id;hold={x:event.clientX,y:event.clientY,pointerId:event.pointerId,timer:setTimeout(()=>{if(H.route()!=='inbox'||active()?.id!==conversationId){cancel();return;}suppressUntil=Date.now()+1000;cancel();void copyMessage(id);},600)};});
 document.addEventListener('pointermove',event=>{if(hold&&(event.pointerId!==hold.pointerId||Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>10))cancel();});
 for(const type of ['pointerup','pointercancel','scroll'])document.addEventListener(type,cancel,true);
 document.addEventListener('contextmenu',event=>{if(event.target.closest('.bubble-wrap .bubble')&&(hold||Date.now()<suppressUntil))event.preventDefault();});
 document.addEventListener('click',event=>{if(Date.now()<suppressUntil&&event.target.closest('.bubble-wrap .bubble')){event.preventDefault();event.stopPropagation();}},true);
}
export function initInbox(host){
 document.addEventListener('change',event=>{
  const picker=event.target.closest('.chat-channel-picker');if(!picker)return;
  const all=picker.querySelector('#chat-channel-all'),active=[...picker.querySelectorAll('[data-active-channel]')];
  if(event.target===all)active.forEach(input=>input.checked=all.checked);
  else if(event.target.hasAttribute('data-active-channel'))all.checked=active.every(input=>input.checked);
  all.indeterminate=!all.checked&&active.some(input=>input.checked);
  const count=picker.querySelectorAll('[name=connectionIds]:checked').length;
  picker.querySelector('summary').textContent=channelSelectionLabel(all.checked&&count===active.length,count);
 });
 document.addEventListener('click',event=>{const picker=document.querySelector('.chat-channel-picker[open]');if(picker&&!picker.contains(event.target))picker.open=false;});
H=host;setInterval(()=>{if(H.route()==='inbox'&&$('#chat-meta-window-status'))updateReplyComposer();},60000);document.addEventListener('compositionstart',event=>{const f=event.target.closest('#reply-form');if(f)f.dataset.composing='true';});document.addEventListener('compositionend',event=>{const f=event.target.closest('#reply-form');if(f){delete f.dataset.composing;rememberInboxDraft();}});initConsultationReview(host);initForward({...host,get state(){return H.state;},loadContactDirectory});initMessageInteractions(host);initGroupMentions(host,{active,draft,ensureGroupMembers,remember:rememberInboxDraft});initMessageHold();initThreadHold();initSendHold();window.addEventListener('chat:insert-caret',event=>{const box=$('#reply-form textarea'),data=event.detail;if(!box||active()?.id!==data.conversationId)return;box.focus();box.setRangeText(data.text,Math.min(data.start,box.value.length),Math.min(data.end,box.value.length),'end');box.dispatchEvent(new Event('input',{bubbles:true}));});window.addEventListener('chat:jump-message',event=>{jumpTarget=event.detail;jumpUntil=Date.now()+3000;requestAnimationFrame(()=>jumpToMessage(jumpTarget));});initChatNameControls(host);
 document.addEventListener('pointerdown',event=>{if(event.button===0&&event.target.closest('#chat-mention-choices [data-chat=mention-staff]'))event.preventDefault();});
 document.addEventListener('click',event=>{if(H.route()!=='inbox')return;for(const m of document.querySelectorAll('.chat-menu[open],.reminder-staff-picker[open]'))if(!m.contains(event.target))m.open=false;});
 document.addEventListener('keydown',event=>{if(event.key==='Escape')document.querySelectorAll('.chat-menu[open],.reminder-staff-picker[open]').forEach(m=>m.open=false);});
 function load(){if(!H.state?.user)return;try{F={...structuredClone(defaultFilters),...(H.state.chatFilters||JSON.parse(localStorage.getItem('chat-filters:'+H.state.user.id)||sessionStorage.getItem('chat-filters:'+H.state.user.id)||'{}'))};if(F.connectionId&&!H.state.chatFilters)F.connectionIds=[F.connectionId];F.connectionId='';for(const [id,d] of JSON.parse(sessionStorage.getItem(storageKey())||'[]'))drafts.set(id,{...freshDraft(),...d});}catch{F=structuredClone(defaultFilters);}}
 let loadedUser='';H.load=()=>{if(H.state?.user&&loadedUser!==H.state.user.id){drafts.clear();selected.clear();selectionMode=false;load();loadedUser=H.state.user.id;}};
 setInterval(()=>{
  if(!H.state?.user||H.route()!=='inbox'||document.hidden)return;
  const now=Date.now(),conversations=rowIndex(H.state.conversations),reminders=H.state.chat_reminders||[];
  const appointments=remindersByConversation(reminders);
  for(const el of document.querySelectorAll('.chat-appointment-icon[data-due-at]'))if(Date.parse(el.dataset.dueAt)<=now)el.remove();
  for(const row of document.querySelectorAll('.conversation-item')){
   const c=conversations.get(row.dataset.id),preview=row.querySelector('.grow>p');
   if(c&&preview?.textContent&&expiredAppointmentPreview(appointments.get(c.id),c,now))preview.textContent='';
  }
  const button=$('[data-chat=all-reminders]');
  if(button){
   const due=reminders.filter(r=>r.status==='pending'&&Date.parse(r.dueAt)<=now).length;
   const label='Nhắc chăm sóc'+(due?' · '+due+' đến hạn':'');
   if(button.textContent!==label)button.textContent=label;
  }
 },10000);
 document.addEventListener('error',event=>{const img=event.target;if(img.tagName!=='IMG')return;const face=img.closest('.chat-group-face');if(face){img.replaceWith(document.createTextNode(face.dataset.initials||'?'));return;}const avatar=img.closest('.chat-list-avatar .avatar');if(avatar)avatar.textContent=avatar.dataset.initials||'?';else if(img.closest('.chat-card-avatar'))img.replaceWith(document.createTextNode((img.closest('label')||img.closest('.chat-contact-card'))?.querySelector('strong')?.textContent.slice(0,2)||'?'));else if(img.closest('.chat-contact-row')){const span=document.createElement('span');span.className='chat-contact-avatar';span.textContent=img.closest('.chat-contact-row').querySelector('strong')?.textContent.slice(0,2)||'?';img.replaceWith(span);}},true);
 document.addEventListener('input',event=>{if(event.target.matches('#reply-form textarea')){rememberInboxDraft();showMentionChoices();showQuickChoices();showGroupMentions();}
  const el=event.target;if(el.id==='chat-card-search')for(const row of document.querySelectorAll('[data-card-name]'))row.hidden=!row.dataset.cardName.includes(normalize(el.value));if(el.id==='chat-emoji-search')filterEmoji(el.value);if(el.closest('#reply-form')&&!el.matches('textarea'))rememberInboxDraft();
  if(el.id==='chat-message-search'){if(el.value.trim())void H.loadFullChat?.(active()?.id).catch(error=>H.toast(error.message,true));searchIn=el.value;const keyword=normalize(searchIn);document.querySelectorAll('[data-message]').forEach(row=>{const m=rowIndex(H.state.messages).get(row.dataset.message);row.hidden=!normalize(m?.text).includes(keyword);});}
  if(el.id==='chat-contact-search')filterContacts();
  if(el.id==='chat-member-search')document.querySelectorAll('[data-member]').forEach(row=>row.hidden=!row.dataset.member.includes(normalize(el.value)));
  if(el.id==='chat-template-search')document.querySelectorAll('[data-template-search]').forEach(row=>row.hidden=!row.dataset.templateSearch.includes(normalize(el.value)));
 });
 document.addEventListener('change',event=>{if(event.target.name==='connectionId'&&event.target.closest('#chat-new-phone-form'))filterContacts();if(event.target.id==='chat-upload'){uploadMedia([...event.target.files],active().id);}if(event.target.id==='chat-new-group-channel'){$('#chat-new-members').innerHTML=memberCheckboxes(event.target.value);$('#chat-member-search').value='';}const form=event.target.closest('#reply-form');
  if(!form)return;
  if(event.target.name==='note'){rememberInboxDraft();updateReplyComposer();}
  if(event.target.name==='humanAgent'){
   const c=active();if(!c)return;
   if(event.target.checked)humanAgentOptOuts.delete(c.id);else humanAgentOptOuts.set(c.id,c.lastInboundAt);
   updateReplyComposer();
  }});
 document.addEventListener('click',async event=>{
  const checkbox=event.target.closest('[data-chat-select]');if(checkbox){event.stopImmediatePropagation();if(checkbox.checked){if(selected.size<100)selected.add(checkbox.dataset.chatSelect);else H.toast('Chọn tối đa 100 hội thoại mỗi lần.',true);}else selected.delete(checkbox.dataset.chatSelect);redraw();return;}
  const el=event.target.closest('[data-chat]');if(!el)return;event.preventDefault();event.stopImmediatePropagation();const {chat:action,id}=el.dataset;rememberInboxDraft();const c=active();
  try{
   if(action==='retry-message'){const {reason,humanAgent}=metaComposer(c,false);if(reason)throw Error(reason);el.disabled=true;const m=H.state.messages.find(m=>m.id===id);try{await H.api('/chat/messages/'+id+'/retry',{method:'POST',body:{version:m.version,...(humanAgent?{humanAgent}: {})}});}finally{await H.refresh();}return;}
   if(action==='channel-status'){H.modal('Trạng thái kênh','<div id="chat-channel-status" aria-live="polite">Đang kiểm tra trạng thái…</div>',b('Làm mới','channel-status'),true);return channelStatus();}if(action==='sync-facebook'){await H.api('/chat/channels/'+id+'/sync',{method:'POST',body:{}});H.toast('Đang đồng bộ tin nhắn ở nền.');return channelStatus();}if(action==='more-threads'){threadLimit+=150;return redraw();}if(action==='filters')return filterDialog();
   if(action==='reset'){await persistFilters(defaultFilters);H.closeModal();return redraw();}
   if(action==='selection-mode'){selectionMode=!selectionMode;selected.clear();return redraw();}if(action==='select-all'){selectionMode=true;for(const row of document.querySelectorAll('.conversation-item')){if(selected.size>=100)break;selected.add(row.dataset.id);}return redraw();}
   if(action==='clear-selection'){selectionMode=false;selected.clear();return redraw();}
   if(action==='bulk-delete')return deleteDialog([...selected]);if(action==='delete-conversation')return deleteDialog([id]);
   if(action==='bulk-assign')return assignment(null,true);
   if(action==='bulk-read')return await bulk({unread:false});
   if(action==='bulk-archive')return await bulk({archived:true});
   if(action==='pin')return await patch(id,{pinned:!c.pinned});
   if(action==='read')return await patch(id,{unread:!c.unread});
   if(action==='archive')return await patch(id,{archived:!c.archived});
   if(action==='assign')return assignment(c);
   if(action==='customer-history'){await persistFilters({...F,customerId:id});return redraw();}
   if(action==='reminder')return reminderPopup(H,c);
   if(action==='reminder-today')return reminderPopup(H,c,'today');if(action==='reminder-upcoming')return reminderPopup(H,c,'upcoming');if(action==='open-reminder'){H.closeModal();H.openConversation(id);return;}if(action==='contact-card')return cardPopup(H,c);if(action==='quick-order')return showQuickChatOrder(H,c);if(action==='upload'){const ig=H.state.connections.find(ch=>ch.id===c.connectionId)?.provider==='instagram';if(ig&&c.kind==='comment')return H.toast('Bình luận Instagram chưa hỗ trợ gửi ảnh.',true);return H.modal('Đính kèm',`<input id=chat-upload type=file accept="${ig?'image/jpeg,image/png':'image/*,video/*'}" multiple>${ig?'<p>Ảnh JPG/PNG, tối đa 8 MB mỗi ảnh.</p>':''}<p id=chat-upload-status></p>`);}if(action==='reminders')return reminderPopup(H,c);
   if(action==='all-reminders')return reminders();
   if(action==='dismiss-care-task'){await H.api('/chat/conversations/'+id,{method:'PATCH',body:{version:c.version,dismissCareTask:true}});await H.refresh(false);H.openConversation(null);return;}
   if(action==='reminder-minute'){const input=$('#chat-reminder-form [name=reminderMinutes]');input.value=Math.max(1,Math.min(10080,(Number(input.value)||15)+Number(id)));return;}if(action.startsWith('reminder-')){const r=H.state.chat_reminders.find(r=>r.id===id);await H.api('/chat/reminders/'+id,{method:'PATCH',body:{status:action==='reminder-done'?'done':'cancelled',version:r.version}});await H.refresh(false);return reminderPopup(H,c);}
   if(action==='remind-message'){rememberInboxDraft();const d=draft(c.id);d.quoteId=id;d.mentionBody=d.text.startsWith('#')?'':d.text;d.text='#';d.assignedStaffId='';d.mentionName='';d.note=metaComposer(c,false).kind==='closed';paint();const box=$('#reply-form textarea');box.focus();box.scrollIntoView({block:'nearest'});showMentionChoices();return;}
   if(action==='open-card-phone'){const target=await H.api('/chat/open-phone',{method:'POST',body:{connectionId:c.connectionId,phone:id}});await H.refresh(false);H.openConversation(target.id);return;}
   if(['new-conversation','contacts','new-group-for','new-group','group-manage','group-members'].includes(action)){await loadContactDirectory();if(H.route()!=='inbox')return;}
   if(action==='new-conversation')return newConversation();if(action==='open-contact'){H.closeModal();return H.openConversation(id);}if(action==='contacts')return contacts();
   if(action==='new-group-for')return newGroupForm(H.state.conversations.find(x=>x.id===id));
   if(action==='new-group')return newGroupForm();
   if(action==='group-manage')return groupActionForm(c,id);
   if(action==='group'){await ensureGroupMembers(c);if(active()?.id===c.id)return group(c);return;}
   if(action==='open-group-member'){const result=await H.api('/care/conversations/'+el.dataset.conversation+'/relationships/open-member',{method:'POST',body:{memberId:id}});H.closeModal();await H.refresh(false);H.openConversation(result.id);return;}
   if(action==='sync-group'){el.disabled=true;const r=await H.api('/chat/conversations/'+id+'/group',{method:'POST'});refreshLocal(r);return group(r);}
   if(action==='files'){await H.loadFullChat?.(c.id);mediaTab='all';return files(c);}
   if(action==='media-tab'){mediaTab=id;return files(c);}
   if(action==='templates')return templates();
   if(action==='inline-template')return chooseQuickTemplate(id);
   if(action==='insert-template'){if(!await H.loadChatResources('media')||active()?.id!==c.id)return;const t=H.state.templates.find(t=>t.id===id),p=H.state.customers.find(p=>p.id===c.customerId);if(t.blocks?.length)return previewQuickReply(H,c,t);for(const assetId of t.assetIds||[])attachLibraryMedia(c.id,assetId);return insertText(t.text.replaceAll('{{name}}',p?.name||'bạn'));}
   if(action==='note'){draft(c.id).note=true;paint();$('#reply-form textarea').focus();return;}
   if(action==='mention-staff'){const d=draft(c.id),person=mentionStaff.get(c.id)?.find(u=>u.id===id);if(!person)return;d.assignedStaffId=id;d.mentionName=person.name;d.text='#'+person.name+' '+(d.mentionBody||'');d.mentionBody='';saveDrafts();$('#reply-form textarea').value=d.text;showMentionChoices();$('#reply-form textarea').focus();return;}if(action==='quote'){draft(c.id).quoteId=id;paint();$('#reply-form textarea').focus();return;}
   if(action==='clear-quote'){draft(c.id).quoteId='';return paint();}
   if(action==='clear-draft'){drafts.set(c.id,freshDraft());$('#reply-form textarea').value='';$('#reply-form [name=note]').checked=false;saveDrafts();return paint();}
   if(action==='copy'){el.closest('details')?.removeAttribute('open');await copyMessage(id);return;}
   if(action==='unpin-platform'){el.disabled=true;try{const r=await H.api('/chat/conversations/'+c.id+'/platform-pins/'+encodeURIComponent(id),{method:'DELETE'});Object.assign(c,r);redraw();}finally{el.disabled=false;}return;}
   if(action==='pin-message'){const m=H.state.messages.find(m=>m.id===id),remote=(c.platformPins||[]).some(p=>p.externalId&&p.externalId===m.externalId);el.disabled=true;el.closest('details')?.removeAttribute('open');try{const r=await H.api('/chat/messages/'+id,{method:'PATCH',body:{pinned:!(m.pinned||remote),expectedPinned:Boolean(m.pinned),version:m.version}});Object.assign(H.state.messages.find(m=>m.id===id)||m,r);await H.refreshLiveInbox();redraw();}finally{el.disabled=false;}return;}
   if(action==='toggle-note'){rememberInboxDraft();const current=active();if(!current)return;const d=draft(current.id);d.note=!d.note;saveDrafts();paint();$('#reply-form textarea')?.focus();return;}
   if(action==='jump'){await H.loadFullChat?.(c.id);H.closeModal();searchIn='';paint();const row=[...document.querySelectorAll('[data-message]')].find(r=>r.dataset.message===id);row?.scrollIntoView({block:'center'});row?.classList.add('chat-highlight');return;}
   if(action==='forward'){const m=H.state.messages.find(m=>m.id===id);return await openForward([m]);}
   if(action==='emoji')return emojiPopup(H);
   if(action==='emoji-category')return document.getElementById('emoji-'+id)?.scrollIntoView({block:'start'});
   if(action==='insert-emoji'){rememberEmoji(id);return insertText(id);}
   if(action==='choose-media'){if(!await H.loadChatResources('media')||active()?.id!==c.id)return;const ch=H.state.connections.find(x=>x.id===c.connectionId);if(ch?.mode!=='demo'&&!['zalo_personal','facebook','instagram'].includes(ch?.provider))return H.toast('Kênh này chưa hỗ trợ gửi media qua API.',true);if(ch?.provider==='instagram'&&c.kind==='comment')return H.toast('Bình luận Instagram chưa hỗ trợ gửi ảnh.',true);return mediaPicker(H,c,draft(c.id).assetIds,ids=>{draft(c.id).assetIds=ids;saveDrafts();paint();},ch?.provider==='instagram'?{types:['image'],accept:'image/jpeg,image/png',filterAsset:a=>!a.mime||['image/jpeg','image/png'].includes(a.mime)}:{});}
   if(action==='attach-media'){const d=draft(c.id);if(d.assetIds.length>=10)throw Error('Tối đa 10 media.');if(!d.assetIds.includes(id))d.assetIds.push(id);H.closeModal();return paint();}
   if(action==='remove-media'){draft(c.id).assetIds=draft(c.id).assetIds.filter(x=>x!==id);return paint();}
   if(action==='date-preset'){const local=new Date(Date.now()+7*3600000),end=local.toISOString().slice(0,10);local.setUTCDate(local.getUTCDate()-Math.max(0,Number(id)-1));$('#chat-filter-form [name=from]').value=local.toISOString().slice(0,10);$('#chat-filter-form [name=to]').value=end;return;}
   if(action==='help')return H.modal('Phím tắt & phạm vi chức năng','<p><b>Điện thoại/Fold:</b> Enter xuống dòng, bấm Gửi để gửi. <b>Máy tính:</b> Enter gửi, Alt+Enter xuống dòng. <b>Alt+↑/↓:</b> chuyển hội thoại. <b>Alt+I:</b> hồ sơ/đơn. <b>/:</b> gợi ý mẫu hiện có.</p><p>Ghim, lưu trữ, đánh dấu đọc và nhắc chăm sóc là dữ liệu nội bộ QL đa kênh. Gửi tin/ảnh và trích dẫn Zalo chỉ chạy khi kênh API đã kết nối. Quản trị nhóm Zalo có xác nhận riêng và cần quyền quản lý. Gọi điện, sticker, OCR và thu hồi tin vẫn dùng Zalo gốc.</p>');
  }catch(err){H.toast(err.message,true);}finally{el.disabled=false;}
 },true);
 document.addEventListener('submit',async event=>{
  const form=event.target;if(H.route()!=='inbox'||!(form.id.startsWith('chat-')||form.id==='reply-form'))return;
  event.preventDefault();event.stopImmediatePropagation();const submit=form.querySelector('[type=submit],button:not([type])');if(submit?.disabled||form.id==='reply-form'&&sendingConversations.has(form.dataset.id))return;if(submit)submit.disabled=true;if(form.id==='reply-form'){sendingConversations.add(form.dataset.id);form.dataset.sending='true';}
  try{
   const data=Object.fromEntries(new FormData(form));
   if(form.id==='chat-delete-form'){const result=await H.api('/chat/delete',{method:'POST',body:{items:pendingDelete,confirm:true,async:true,previewToken:pendingDeleteToken,confirmStage:form.elements.confirmStage?.checked===true}});H.closeModal();H.removeConversations(result.deletedIds);selected.clear();selectionMode=false;saveDrafts();H.toast(result.pending?'Đã ẩn '+result.deletedIds.length+' hội thoại. Đang xóa dữ liệu liên quan trên hệ thống và Supabase.':'Đã xóa '+result.deletedIds.length+' hội thoại.');void H.refresh().catch(()=>{});}
   if(form.id==='chat-new-phone-form'){const created=await H.api('/chat/open-phone',{method:'POST',body:data});H.closeModal();await H.refresh(false);H.openConversation(created.id);}
   if(form.id==='chat-new-group-form'){data.memberIds=new FormData(form).getAll('memberIds');data.confirm=!!form.elements.confirm.checked;const created=await H.api('/chat/groups',{method:'POST',body:data});H.closeModal();await H.refresh(false);H.openConversation(created.id);H.toast(created.groupWarning||'Đã tạo nhóm và xác minh các thành viên trên Zalo.',!!created.groupWarning);}
   if(form.id==='chat-group-action-form'){const c=H.state.conversations.find(c=>c.id===form.dataset.id);data.memberIds=new FormData(form).getAll('memberIds');data.confirm=!!form.elements.confirm.checked;data.version=c.version;await H.api('/chat/conversations/'+c.id+'/group-action',{method:'POST',body:data});H.closeModal();await H.refresh();H.toast('Zalo đã xử lý thao tác. Đồng bộ thành viên để xem trạng thái mới.');}
   if(form.id==='chat-filter-form'){
    if(data.from&&data.to&&data.from>data.to)throw Error('Ngày kết thúc phải sau ngày bắt đầu.');
    const values=new FormData(form),inactive=form.querySelector('[name=connectionIds]:not([data-active-channel]):checked');
    const connectionIds=form.querySelector('#chat-channel-all').checked&&!inactive?null:values.getAll('connectionIds');
    await persistFilters({...F,...data,connectionId:'',connectionIds,tags:values.getAll('tags'),assignees:values.getAll('assignees'),pinned:form.elements.pinned.checked});
    H.closeModal();redraw();
   }
   if(form.id==='chat-assign-form'){let carePermissions=readStaffControls(form).staffPermissions;if(form.elements.resetCare.checked)carePermissions={};else if(form.dataset.bulk!=='true'){const policy=(H.state.conversationCare||[]).find(p=>p.id===form.dataset.id)||carePolicy(H.state,H.state.conversations.find(c=>c.id===form.dataset.id));carePermissions=Object.fromEntries(Object.entries(carePermissions).filter(([id,p])=>JSON.stringify(p)!==JSON.stringify(policy.inheritedPermissions[id])||policy.manual&&Object.hasOwn(H.state.conversations.find(c=>c.id===form.dataset.id)?.carePermissions||{},id)));}const patchData={carePermissions};if(form.dataset.bulk==='true')await bulk(patchData);else{await H.api('/chat/conversations/'+form.dataset.id,{method:'PATCH',body:{...patchData,version:Number(form.dataset.version)}});await H.refresh();H.closeModal();}}

   if(form.id==='chat-reminder-form'){const result=await H.api('/chat/conversations/'+form.dataset.id+'/reminders',{method:'POST',body:{...data,assigneeIds:new FormData(form).getAll('assigneeIds'),customerReminder:form.elements.customerReminder?.checked===true,platform:form.elements.platform?.checked===true,dueAt:new Date(data.dueAt+'+07:00').toISOString()}});H.closeModal();await H.refresh();H.toast(result.platformStatus==='failed'?'Đã lưu trong hệ thống; tạo trên Zalo lỗi: '+result.platformError:result.platformStatus==='created'?'Đã tạo nhắc hẹn trong hệ thống và Zalo':'Đã lưu nhắc hẹn trong hệ thống',result.platformStatus==='failed');}
   if(form.id==='chat-card-form'){await H.api('/chat/conversations/'+form.dataset.id+'/card',{method:'POST',body:{...data,version:active().version}});H.closeModal();await H.refresh();}
   if(form.id==='reply-form'){
    rememberInboxDraft();const id=form.dataset.id,c=active(),d=draft(id),submittedDraft=JSON.stringify(d),meta=metaComposer(c,d.note);if(meta.reason)throw Error(meta.reason);if(uploading.has(id))throw Error('Chờ tải media hoàn tất trước khi gửi.');if(!d.text.trim()&&!d.assetIds.length)throw Error('Nhập nội dung hoặc chọn media.');
    if(d.text.startsWith('#')){if(!d.assignedStaffId||!d.text.startsWith('#'+d.mentionName+' '))throw Error('Chọn nhân viên trong danh sách gợi ý.');if(d.assetIds.length)throw Error('Nhắc việc chỉ dùng nội dung và trích dẫn; bỏ tệp đính kèm trước khi gửi.');await H.api('/chat/conversations/'+id+'/staff-tasks',{method:'POST',body:{assignedStaffId:d.assignedStaffId,text:d.text.slice(d.mentionName.length+2).trim(),messageId:d.quoteId||undefined,version:c.version}});H.toast('Đã giao việc cho '+d.mentionName);}else {
     const pending={id:'pending:'+crypto.randomUUID(),conversationId:id,direction:d.note?'note':'outgoing',text:d.text,status:'sending',createdAt:new Date().toISOString(),actor:H.state.user.id,attachments:d.assetIds.map(id=>H.state.assets.find(a=>a.id===id)).filter(Boolean)};
     const chat=$('.chat-messages');chat?.querySelector('.chat-history-empty')?.remove();chat?.insertAdjacentHTML('beforeend',chatMessages([pending],c,H.state,chronologicalMessages(H.state.messages.filter(m=>m.conversationId===id&&!m.deletedAt)).at(-1)));if(chat)chat.scrollTop=chat.scrollHeight;
     const sendingDraft=beginChatDraftSend(d,freshDraft());drafts.set(id,sendingDraft.cleared);saveDrafts();const liveForm=$('#reply-form');if(liveForm?.dataset.id===id){liveForm.elements.text.value='';liveForm.elements.note.checked=false;const extras=liveForm.querySelector('.chat-draft-context');if(extras)extras.innerHTML='';}
     try{const sent=await H.api('/conversations/'+id+'/messages',{method:'POST',body:{text:d.text,mentions:d.note?[]:(d.groupMentions||[]).map(({uid,pos,len})=>({uid,pos,len})),note:d.note,quoteId:d.note?'':d.quoteId,assetIds:d.assetIds,version:c.version,...(meta.humanAgent?{humanAgent:true}:{})}});H.state.messages=H.state.messages.filter(m=>m.id!==sent.id);H.state.messages.push(sent);
     }catch(error){rememberInboxDraft();drafts.set(id,sendingDraft.restore(draft(id)));saveDrafts();const f=$('#reply-form');if(f?.dataset.id===id){f.elements.text.value=draft(id).text;f.elements.note.checked=draft(id).note;const extras=f.querySelector('.chat-draft-context');if(extras)extras.outerHTML=composerExtras(c);}void H.refreshLiveInbox();throw error;
     }finally{for(const row of document.querySelectorAll('[data-message]'))if(row.dataset.message===pending.id)row.remove();}
    }
    if(JSON.stringify(draft(id))===submittedDraft){drafts.set(id,freshDraft());const currentForm=$('#reply-form');if(currentForm?.dataset.id===id){currentForm.elements.text.value='';currentForm.elements.note.checked=false;}form.elements.text.value='';form.elements.note.checked=false;}saveDrafts();skipCapture=true;try{if(!mobileComposerFocused())H.render();else document.querySelector('#reply-form textarea')?.dispatchEvent(new Event('input',{bubbles:true}));}finally{skipCapture=false;}void H.refreshLiveInbox();void H.refresh(!mobileComposerFocused()).catch(()=>{});
   }
  }catch(err){H.toast(err.message,true);}finally{if(submit)submit.disabled=false;if(form.id==='reply-form'){delete form.dataset.sending;sendingConversations.delete(form.dataset.id);const current=$('#reply-form');if(current?.dataset.id===form.dataset.id){delete current.dataset.sending;updateReplyComposer();}}}
 },true);
 document.addEventListener('paste',event=>{if(H.route()!=='inbox'||!event.target.closest('#reply-form'))return;const files=[...(event.clipboardData?.files||[])].filter(f=>f.type.startsWith('image/'));if(files.length){event.preventDefault();uploadMedia(files,active().id);}});
 document.addEventListener('keydown',event=>{if(event.target.matches('#chat-reminder-form [name=reminderMinutes]')&&['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();event.target.value=Math.max(1,Math.min(10080,(Number(event.target.value)||15)+(event.key==='ArrowUp'?15:-15)));return;}if(H.route()!=='inbox'||$('.modal-backdrop')||event.isComposing||event.keyCode===229)return;
  if(event.target.matches('#reply-form textarea')&&event.key==='Enter'&&(isMobileComposer()||event.altKey)){handleComposerEnter(event);return;}
  if(event.target.matches('#reply-form textarea')&&(groupMentionKeyboard(event)||quickKeyboard(event)))return;
  if(event.target.matches('#reply-form textarea')&&event.key==='Enter'){const choice=!event.shiftKey&&!event.ctrlKey&&!event.metaKey&&$('#chat-mention-choices:not([hidden]) [data-chat=mention-staff]');if(choice){event.preventDefault();if(!event.repeat)choice.click();return;}handleComposerEnter(event);}
  if(event.altKey&&['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();const rows=[...document.querySelectorAll('.conversation-item')],index=rows.findIndex(r=>r.dataset.id===active()?.id);const next=rows[index+(event.key==='ArrowUp'?-1:1)];if(next)H.openConversation(next.dataset.id);}
  if(event.altKey&&event.key.toLowerCase()==='i'){event.preventDefault();$('.chat-side')?.classList.toggle('care-side-open');}
 });
 return ()=>H.load();
}

export function attachLibraryMedia(conversationId,assetId){const d=draft(conversationId);if(d.assetIds.length>=10)throw Error('Tối đa 10 media');if(!d.assetIds.includes(assetId))d.assetIds.push(assetId);saveDrafts();}

export function insertChatText(conversationId,text){const d=draft(conversationId),form=$('#reply-form');if(form?.dataset.id===conversationId)d.text=form.elements.text.value;d.text+=(d.text?'\n':'')+text;saveDrafts();if(form?.dataset.id===conversationId){form.elements.text.value=d.text;form.elements.text.focus();form.elements.text.dispatchEvent(new Event('input',{bubbles:true}));}}
