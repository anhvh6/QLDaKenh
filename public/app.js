import {tiktokReviewUI,readTikTokReview} from './tiktok-review.js';
import {defaultFilters,unreadThreadCount} from './inbox-model.js';
import {orderGridRows} from './orders-grid.js';
import {rowIndex} from './row-index.js';
import {connectionErrorMessage} from './connection-errors.js';
import {connectionInProgress} from './connection-health-model.js';
import {autoCommentFields,readAutoComment,initAutoComment,confirmAutoComment} from './auto-comment.js';
localStorage.removeItem('mega_sso_password');
import {accessManagementHTML,initAccessManagement,enhanceAccessManagement} from './access-management.js';
import {accessAllowed,routeAllowed,accessSettings} from './access-model.js';
import {customerDirectoryHTML,initCustomerDirectory,enhanceCustomerDirectory,invalidateCustomerDirectory} from './customer-directory.js';
import {backgroundRefresh} from './background-refresh.js';
import {mobileComposerFocused} from './composer-keyboard.js';
import {contentPublications} from './content-index.js';
import {pageSnapshotCache} from './page-snapshot-cache.js';
const navigationSnapshots=pageSnapshotCache();
document.addEventListener('workspace-assets-changed',()=>navigationSnapshots.clear());
import {contentLabel,contentState,contentWarnings,sourcePreviewImage,meaningfulText} from './content-presentation.js';
import {initThreadLayout,enhanceThreadLayout,compactThreadLayout} from './thread-layout.js';
import {createNotificationFeed} from './notification-feed.js';
import {mediaCover,mediaPreview,setMediaThumbnailSupport,setImageThumbnailSupport} from './media-cover.js';
import {calendarEvents,calendarDayKey,calendarDayPreview} from './calendar-model.js';
import {operationalReportTotals} from './report-model.js';
import {stateRequests} from './state-request.js';
import {platformTextIssues} from './platform-text-rules.js';
import {socialCan} from './social-capabilities.js';
import {connectionNeedsReconnect,socialHealthHTML,connectionHealthBadge,connectionHealthSummary,channelSyncHTML} from './social-health.js';
import {groupConnections} from './connection-groups.js';
import {connectionIdentity,connectionProfileURL} from './connection-profile.js';
import {ensureOrderAddress} from './shipping-address.js';
import {mediaPicker} from './chat-media-picker.js';
import {formatChatCardTime} from './chat-card-time.js';
import {commentGroups,matchesCommentGroup,normalizeCommentSearch,distinctCommentMessages,commentDraftReady,publicCommentTemplates,unreadCommentCount,commentLikeState,commentMessageTime} from './comment-presentation.js';
import {calendarEventClass,calendarStateLabel,calendarLegend} from './calendar-presentation.js';
import {showPublishReview} from './publish-review.js';
import {enhanceTopicMenus} from './chat-topic-menus.js';
import {chatTagStyle,listAvatarImage} from './chat-list-style.js';
import {commentProfileURL,commentPrivateChat} from './comment-presentation.js';
import {commentChannels as availableCommentChannels,commentChannelPicker,commentChannelHealth,commentSyncWarning,toggleCommentChannel,commentChannelSelectionLabel} from './comment-channel-filter.js';
import {composerType,formatLabels,formatHint} from './composer-format.js';
import {newComposerChannels,inferredPostType,newComposerWarnings} from './new-composer-model.js';
import {contentGroups} from './content-groups.js';
import {initLibraryDatePicker} from './library-date-picker.js';
import {publishedContentTargets} from './published-content-targets.js';
import {libraryStatuses,defaultLibraryDates,displayLibraryDate,parseLibraryDate,libraryMatches,libraryPage,sortLibraryHistory} from './content-library-model.js';
import {dashboardData,dashboardDays,dashboardLabels} from './dashboard-model.js';
import {openOrderEditor} from './order-detail-editor.js';
import {campaignSections,initCommunicationCampaigns} from './communication-campaigns.js';
import {pageDataKey} from './page-data-key.js';
import {learnerOverviewHTML,systemOverviewHTML,initDashboardOverview,enhanceDashboard} from './dashboard-overview.js';
import {defaultCalendarSelection,calendarTypes,calendarMatches,ownCalendarAppointment,calendarChannelMatches} from './calendar-filter.js';
let calendarSelection=[...defaultCalendarSelection],calendarChannels=null,dashboardCalendarOffset=0;
const expandedCalendarDays=new Set(),expandedDashboardDays=new Set();
import {commentContextHTML,commentVideoHTML,initCommentVideo,paintCommentApp} from './comment-detail.js';
import { reconcileMessageNodes } from './chat-message-sync.js';
import { requestJSON } from './api-response.js';
import { initCopy, copyPage, copyModeTabs, openDriveSettings, enhanceCopy, captureCopyScroll, restoreCopyScroll } from './social-copy.js';
import { studentCareSettingsPage, initStudentCareSettings } from './student-care-settings.js';
import {mountMuseSettings, museSettingsPage} from './operator-settings.js';
import { initQuickReplies, quickRepliesPage } from './quick-replies.js';
import {productsManagementPage,initCommerce} from './commerce-workspace.js';
import { orderCreatedMessage, initShipping, shippingOrdersPage, shippingSettingsPage, validateShippingForm, completeOrderShipping, savedShippingOrder, updateShippingTotals } from './shipping-ui.js';
import { initDeviceNotifications, deviceNotificationPrompt, deviceNotificationsPage, disableDeviceNotifications, updateDeviceBadge } from './device-notifications.js';
import { conversationTagsPage, initConversationTags } from './conversation-tags.js';
import { inboxTabs, conversationConnected, invalidateThreadFilters } from './inbox-model.js';
import { channelConnected, isUnsyncedDisconnectedChat } from './chat-connection-state.js';
if (localStorage.getItem('hub-sidebar-collapsed') === 'true') document.body.classList.add('sidebar-collapsed');
import { initBot, chatbotPage, enhanceBot, enhanceBotRows, handoffPage } from './chatbot-ui.js';
import { initMedia, mediaLibrary } from './media-library.js';
import { attachLibraryMedia } from './inbox.js';
import { chatNameSettingsPage } from './chat-names.js';
import { initInbox, inboxThreads, chatMessages, enhanceInbox, enhanceInboxRows, compactChatHead, rememberInboxDraft, inboxInteractionActive, enhanceLiveMessages, syncChatPins, forgetInboxConversations } from './inbox.js';
import { icon } from './icons.js';
import { initCare, carePage, enhanceCare, realtimeConnected } from './care.js';
initCommentVideo();
let commentTags=[],commentTagsOpen=false;const commentSending=new Set(),commentPendingMessages=new Map();
let commentChannels=null,commentSyncLoading=false,commentSyncRows=[],commentSyncAt=0;const commentDrafts=new Map(),commentDraftMedia=new Map(),commentContexts=new Map(),commentContextLoading=new Set(),commentReplyTargets=new Map();
let S = null, route = location.hash.slice(1) || 'dashboard', filter = location.hash==='#comments'&&!new URLSearchParams(location.search).has('conversation')?'pending':'all', query = '', selectedConversation = null, selectedCommentPost = null, calendarDate = vnDate(), modalKind = '', modalRecord = null, draftAssets = [], orderItems = [];
const $ = s => document.querySelector(s); const $$ = s => [...document.querySelectorAll(s)];
const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => Number(v || 0).toLocaleString('vi-VN') + ' ₫';
function vnDate(v = Date.now()) { return new Date(new Date(v).toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' })); }
const date = (v, options = { day: '2-digit', month: '2-digit' }) => v ? new Date(v).toLocaleDateString('vi-VN', { ...options, timeZone: 'Asia/Ho_Chi_Minh' }) : '—';
const time = v => v ? new Date(v).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }) : '—';
const localDate = v => { const d = v ? new Date(v) : new Date(Date.now() + 3600000); return new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 16); };
const initial = name => String(name || '?').split(' ').slice(-2).map(x => x[0]).join('').toUpperCase();
const find = (kind,id) => S?.[kind] ? rowIndex(S[kind]).get(id) : undefined;
let commentListCache;
function invalidateChatLists(){
 if(S)invalidateThreadFilters(S);
 commentListCache=null;
}
const connectionName = connection => connection?.remoteName || connection?.name || '';
const byQuery = (items, fields) => items.filter(x => fields.map(k => x[k] || '').join(' ').toLowerCase().includes(query.toLowerCase()));
const navs = [['dashboard', 'grid', 'Tổng quan'], ['content', 'edit', 'Nội dung'], ['calendar', 'calendar', 'Lịch'], ['media', 'image', 'Thư viện'], ['handoffs', 'inbox', 'YC Xử lý'], ['campaigns', 'globe', 'Chiến dịch'], ['comments', 'note', 'Bình luận'], ['inbox', 'inbox', 'Chat'], ['phacdo', 'checklist', 'QL Phác đồ'], ['products', 'box', 'Sản phẩm'], ['orders', 'bag', 'Đơn hàng'], ['shipping', 'truck', 'Vận chuyển'], ['automation', 'spark', 'Tự động hóa'], ['reports', 'chart', 'Báo cáo'], ['settings', 'settings', 'Cài đặt']];
const labels = { awaiting_tiktok: 'Chờ chủ kênh đăng trong app TikTok', return_pending_check: 'Chờ kiểm hàng hoàn', draft: 'Bản nháp', scheduled: 'Đã lên lịch', published: 'Đã đăng', completed: 'Hoàn tất', ended: 'Đã kết thúc', planned: 'Đã lên kế hoạch', deleted_remote: 'Đã xóa trên nền tảng', unpublished_remote: 'Đã gỡ xuất bản', demo_published: 'Đã chạy mẫu', manually_confirmed: 'Đã xác nhận', awaiting_manual: 'Chờ đăng tay', failed: 'Thất bại', blocked: 'Bị chặn', unknown: 'Cần đối soát', dispatching: 'Đang gửi', processing: 'Đang xử lý', cancelled: 'Đã hủy', demo: 'Dữ liệu mẫu', api: 'API thực tế', assisted: 'Hỗ trợ đăng', configured: 'Chưa kiểm tra', connected: 'Đã kết nối', disconnected: 'Đã ngắt', open: 'Đang mở', pending: 'Đang chờ', resolved: 'Đã xử lý', confirmed: 'Đã xác nhận', fulfilling: 'Đang giao', delivered: 'Đã giao', returned: 'Đã hoàn', partially_returned: 'Có hàng hoàn', unpaid: 'Chưa thu', partial: 'Thu một phần', paid: 'Đã thu đủ', pickup_pending: 'Chờ lấy hàng', in_transit: 'Đang vận chuyển', delivery_failed: 'Giao thất bại', returning: 'Đang hoàn', creating: 'Đang tạo', expected: 'Chờ COD', settled: 'Đã đối soát', discrepancy: 'Có chênh lệch', active: 'Đang chạy', paused: 'Tạm dừng', owner: 'Chủ hệ thống', manager: 'Quản lý', editor: 'Biên tập', support: 'CSKH', warehouse: 'Kho', viewer: 'Chỉ xem', accepted: 'API đã nhận', internal: 'Nội bộ', received: 'Đã nhận', sending: 'Đang gửi', done: 'Hoàn tất' };
const badge = status => `<span class="badge ${e(status)}">${e(labels[status] || status || '—')}</span>`;
const social = (provider, large = false) => `<span class="social ${e(provider)} ${large ? 'large' : ''}" title="${e(S?.providers?.[provider]?.label || provider)}">${({ facebook: 'f', facebook_personal: 'f', instagram: '◎', tiktok: '♪', youtube: '▶', threads: '@', zalo: 'Z', zalo_personal: 'Z', x: '𝕏', devto: 'DEV', blogger: 'B', reddit: 'r', mastodon: 'm', tumblr: 't', bluesky: '🦋', meta_business: '∞', google_business: 'G' })[provider] || '•'}</span>`;
const btn = (text, action, ic = '', cls = '', id = '') => `<button class="btn ${cls}" data-action="${action}" ${id ? `data-id="${e(id)}"` : ''}>${ic ? icon(ic, 16) : ''}${text}</button>`;
const avatar = (name, color = 'sage') => `<span class="avatar ${color}">${e(initial(name))}</span>`;
const commentAvatar = (person, color = 'sage') => `<span class="avatar ${color} comment-author-avatar list-avatar">${e(initial(person?.name))}${listAvatarImage(person?.avatar,40)}</span>`;
const empty = (title, desc, action = '', actionText = 'Tạo mới', ic = 'inbox') => `<div class="empty">${icon(ic, 35)}<h3>${title}</h3><p>${desc}</p>${action ? btn(actionText, action, 'plus', 'primary') : ''}</div>`;
const field = (label, name, value = '', type = 'text', extra = '') => `<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${e(value)}" ${extra}></div>`;
const area = (label, name, value = '', extra = '') => `<div class="field"><label for="f-${name}">${label}</label><textarea id="f-${name}" name="${name}" ${extra}>${e(value)}</textarea></div>`;
const select = (label, name, options, value, extra = '') => `<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}" ${extra}>${options.map(([v, t]) => `<option value="${e(v)}" ${String(v) === String(value) ? 'selected' : ''}>${e(t)}</option>`).join('')}</select></div>`;
const title = (name, desc, actions = '') => `<div class="page-head"><div><h1>${name}</h1><p>${desc}</p></div><div class="row head-actions">${actions}</div></div>`;
const search = (placeholder = 'Tìm kiếm…',suffix='') => `<div class="search-field">${icon('search', 16)}<input id="page-search" aria-label="Tìm kiếm" placeholder="${placeholder}" value="${e(query)}">${suffix}</div>`;
const tabs = items => `<div class="tabs">${items.map(([v, t]) => `<button class="tab ${filter === v ? 'active' : ''}" data-action="filter" data-id="${v}">${t}</button>`).join('')}</div>`;
function composerCover(c){return mediaPreview(find('assets',c?.assets?.[0]));}
function thumb(c, cls = 'thumbnail') { if(!S||!c?.id)return `<div class="${cls} thumb-art ${e(c?.color||'sage')}"></div>`;const ids=[...(c?.assets||[]),...[...contentPublications(S.publications,c?.id)].sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||''))).flatMap(p=>p.assets||[])]; const a=ids.map(id=>find('assets',id)).find(a=>a&&a.active!==false&&['image','video'].includes(a.type)); const preview=!a&&sourcePreviewImage(c);if(preview)return `<div class="${cls}"><img src="${e(preview)}" alt="Ảnh xem trước bài nguồn" loading="lazy" decoding="async"></div>`; return `<div class="${cls} ${!a ? 'thumb-art ' + e(c?.color || 'sage') : ''}">${mediaCover(a)}</div>`; }
function channelIcons(ids) { return `<span class="social-stack">${(ids || []).slice(0, 4).map(id => social(find('connections', id)?.provider)).join('')}${ids?.length > 4 ? `<small>+${ids.length - 4}</small>` : ''}</span>`; }
function contentStatus(c,state=S) { return c.listStatus??contentState(c,contentPublications(state.publications,c.id)); }
async function api(path, options = {}) { const writing=options.method&&options.method!=='GET'&&path!=='/chat/conversation-presence';if(writing){navigationSnapshots.clear();invalidateCustomerDirectory();invalidateChatLists();} const headers = { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true', ...(S?.user?.csrf ? { 'X-CSRF-Token': S.user.csrf } : {}), ...options.headers }; if (options.method === 'POST') headers['Idempotency-Key'] = options.key || (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15) + Date.now().toString(36)); const res = await fetch('/api' + path, { ...options, headers, body: options.body !== undefined ? JSON.stringify(options.body) : undefined }), raw = await res.text();if(writing){navigationSnapshots.clear();invalidateCustomerDirectory();invalidateChatLists();} let data; try { data = raw ? JSON.parse(raw) : {}; } catch { const html = /^\s*</.test(raw); throw new Error(html ? 'Máy chủ trả về trang HTML thay vì API JSON. Kiểm tra tunnel ngrok và server local.' : 'Phản hồi máy chủ không đúng định dạng JSON.'); } if (!res.ok) { if(res.status===403&&S?.user){const b=await fetch('/api/bootstrap').then(r=>r.json()).catch(()=>({}));if(b.user){S={...S,user:b.user};navigationSnapshots.clear();if(!routeAllowed(b.user,route)){route='calendar';location.hash='calendar';queueMicrotask(()=>void refresh().catch(()=>{}));}}} if (res.status === 401 && S) { navigationSnapshots.clear();S = null; boot(); } throw Object.assign(new Error(data.error || 'Không thể thực hiện.'),{status:res.status}); } return data; }
function toast(text, error = false, target = null) { const t = document.createElement(target?.conversationId?'button':'div'); t.className = 'toast' + (error ? ' error' : ''); t.innerHTML = icon(error ? 'help' : 'check', 18) + `<span>${e(text)}${target?.conversationId?'<small style="display:block;margin-top:4px">Mở hội thoại ↗</small>':target?.connectionName?`<small style="display:block;margin-top:4px;overflow-wrap:anywhere">Kết nối AI · ${e(target.connectionName)}</small>`:''}</span>`; if(target?.conversationId){t.type='button';t.dataset.action='open-notification';t.dataset.conv=target.conversationId;t.dataset.message=target.messageId||'';t.dataset.notificationRoute=target.route||'inbox';t.style.cssText='font:inherit;text-align:left;cursor:pointer;border:0';} $('#toast-root').append(t); setTimeout(() => t.remove(), target?.conversationId?30000:error ? 10000 : text.includes('Đã tạo đơn') ? 15000 : 4200); }
let fullStateLoading=null,notificationMessage=null,notificationHandoff=null;
const inboxWindows=new Map(),fullChatLoads=new Map();let inboxCacheUser='',olderChatLoading=false;
const chatResourceCache=new Map(),chatResourceFlights=new Map();
const resourceKey=state=>state?.chatResourcesRevision&&JSON.stringify([state.user.id,state.scopeRevision,state.chatResourcesRevision]);
function adoptChatResources(state){
 const key=resourceKey(state);
 if(!key)return;
 for(const cached of chatResourceCache.values())if(cached.key===key)Object.assign(state,cached.data);
}
function chatResourcesReady(kind){
 const key=resourceKey(S);
 return !key||chatResourceCache.get(kind)?.key===key;
}
async function loadChatResources(kind){
 const key=resourceKey(S);
 if(!key)return true;
 if(!chatResourcesReady(kind)){
  let flight=chatResourceFlights.get(kind);
  if(flight?.key!==key){
   flight={key};
   flight.promise=api('/chat/resources?kind='+kind).then(data=>{
    if(resourceKey(S)===key&&chatResourceFlights.get(kind)===flight)chatResourceCache.set(kind,{key,data});
   }).finally(()=>{if(chatResourceFlights.get(kind)===flight)chatResourceFlights.delete(kind);});
   chatResourceFlights.set(kind,flight);
  }
  await flight.promise;
 }
 if(resourceKey(S)!==key||!chatResourcesReady(kind))return false;
 adoptChatResources(S);return true;
}
document.addEventListener('workspace-assets-changed',()=>{
 chatResourceCache.delete('media');chatResourceFlights.delete('media');
});
let contentSnapshotSupported=true;
let mediaSnapshotSupported=true;
const pageSnapshotsSupported={calendar:true,orders:true,products:true,reports:true,phacdo:true,settings:true,automation:true};
const stateView=()=>route==='settings'&&['customers','access','team','muse','chatbot'].includes(filter)?'settings':route==='settings'&&filter!=='all'?'workspace':pageSnapshotsSupported[route]?route:route==='media'&&mediaSnapshotSupported?'media':route==='dashboard'?'dashboard':route==='content'&&contentSnapshotSupported?'content':route==='comments'?'comments':route==='inbox'?'inbox':'workspace';
const pagedConversations=view=>['inbox','comments'].includes(view);
let conversationCursor='',conversationCursorKey='';
function listParams(view){
 const params=new URLSearchParams({view,list:'1',tab:view===route?filter:view==='comments'?commentDefaultFilter:'all'});
 if(view==='inbox'&&compactThreadLayout())params.set('preview','0');
 if(view===route&&query.trim())params.set('q',query.trim());
 if(view==='comments'&&view===route){
  for(const tag of commentTags)params.append('tag',tag);
  if(commentChannels!==null){
   params.set('channels','1');
   for(const id of commentChannels)params.append('channel',id);
  }
 }
 return params;
}
function calendarGridStart(){
 const first=new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1);
 first.setDate(1-(first.getDay()+6)%7);
 return first;
}
const gridDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function publishingParams(view){
 const params=new URLSearchParams({view});
 if(view==='content'){
  params.set('list','1');
  for(const key of ['from','to'])if(contentLibraryFilters[key])params.set(key,contentLibraryFilters[key]);
  for(const [plural,singular] of [['statuses','status'],['providers','provider']]){
   const values=contentLibraryFilters[plural];
   if(values){params.set(plural,'1');for(const value of [...values].sort())params.append(singular,value);}
  }
  if(query)params.set('q',query);
  params.set('page',String(contentLibraryPage));
  params.set('columns',String(libraryColumns));
  params.set('sort',libraryHistorySort.key);
  params.set('direction',String(libraryHistorySort.direction));
 }
 if(view==='calendar'){
  const start=calendarGridStart(),end=new Date(start);
  end.setDate(end.getDate()+42);
  for(const [key,value] of Object.entries({list:'1',from:gridDay(start),to:gridDay(end)}))params.set(key,value);
 }
 return params;
}
function stateParams(view,revision=''){
 const params=pagedConversations(view)?listParams(view):publishingParams(view);
 const deepLink=new URLSearchParams(location.search);
 if(pagedConversations(view)){
  if(view===route&&conversationCursor&&conversationCursorKey===String(params))params.set('cursor',conversationCursor);
  const target=deepLink.get('conversation')||(view===route?selectedConversation:null);
  if(target)params.set('conversation',target);
 }
 if(revision)params.set('since',revision);
 return params;
}
function resetConversationCursor(){conversationCursor='';conversationCursorKey='';}
async function changeConversationPage(cursor){
 if(!cursor)return;
 conversationCursor=cursor;
 conversationCursorKey=String(listParams(route));
 await refreshConversationList();
}
let listRefreshSequence=0;
async function refreshConversationList({search=false}={}){
 const currentRoute=route,sequence=++listRefreshSequence;
 const input=$('#page-search'),shown=input?.value;
 const list=$('.comment-post-list,.conversation-list');
 list?.setAttribute('aria-busy','true');
 try{
  const next=await loadState();
  if(route!==currentRoute||sequence!==listRefreshSequence||search&&shown!==$('#page-search')?.value)return;
  S=next;
  const selection=document.activeElement===input?[input.selectionStart,input.selectionEnd]:null;
  if(list)list.scrollTop=0;
  commentListPosition=0;
  if(search&&(route==='comments'&&paintCommentList()||route==='inbox'&&paintInboxList())){
   paintNavigationUnread();
   return;
  }
  render();
  if(selection){const nextInput=$('#page-search');nextInput?.focus({preventScroll:true});nextInput?.setSelectionRange(...selection);}
 }catch(error){if(route===currentRoute&&sequence===listRefreshSequence)toast(error.message,true);}
 finally{if(sequence===listRefreshSequence)list?.removeAttribute('aria-busy');}
}
function adoptNotificationChatWindow(conversationId,data){const conversation=S?.conversations?.find(c=>c.id===conversationId);if(!conversation||!data?.conversation||!Array.isArray(data.messages))return false;Object.assign(conversation,data.conversation);mergeChatWindow(conversationId,data);return true;}
let inboxCacheScope;
function cachedChatState(next){if(inboxCacheUser!==next.user.id||inboxCacheScope!==next.scopeRevision){inboxWindows.clear();commentContexts.clear();commentPendingMessages.clear();inboxCacheUser=next.user.id;inboxCacheScope=next.scopeRevision;}const seed=next.initialChatWindow;if(seed){
 const prior=inboxWindows.get(seed.conversationId);
 if(!prior)inboxWindows.set(seed.conversationId,{...seed,full:false});
 else if(seed.conversation&&(!prior.conversation||seed.conversation.version>=prior.conversation.version)){
  prior.conversation=seed.conversation;
  const merged=new Map(prior.messages.map(message=>[message.id,message]));
  for(const message of seed.messages)merged.set(message.id,message);
  prior.messages=[...merged.values()];
  prior.references=[...new Map([...(prior.references||[]),...(seed.references||[])].map(message=>[message.id,message])).values()];
  prior.pinned=seed.pinned;
 }
 }
 for(const c of next.conversations){
  const detail=inboxWindows.get(c.id)?.conversation;
  if(detail?.version!==c.version)continue;
  if(detail.group&&detail.version>=c.version)c.group=detail.group;
  if(detail.version>=c.version&&detail.platformPins)c.platformPins=detail.platformPins;
  if(c.kind==='comment'&&detail.postMedia)c.postMedia=detail.postMedia;
 }delete next.initialChatWindow;while(inboxWindows.size>12)inboxWindows.delete(inboxWindows.keys().next().value);const allowed=new Set(next.conversations.map(c=>c.id));if(!next.conversationPage)for(const id of inboxWindows.keys())if(!allowed.has(id))inboxWindows.delete(id);const windows=[...inboxWindows].filter(([id])=>allowed.has(id)).map(([,window])=>window);next.messages=windows.flatMap(w=>w.messages).concat([...commentPendingMessages.values()].filter(m=>allowed.has(m.conversationId)));next.quoteMessages=windows.flatMap(w=>w.references||[]);next.pinnedMessages=windows.flatMap(w=>w.pinned||[]);return next;}
function mergeChatWindow(id,data,{full=false,older=false}={}){const old=inboxWindows.get(id),rows=new Map((full?[]:old?.messages||[]).map(m=>[m.id,m]));for(const m of data.messages)rows.set(m.id,m);inboxWindows.delete(id);inboxWindows.set(id,{conversation:data.conversation||old?.conversation,messages:[...rows.values()],references:full?[]:[...new Map([...(old?.references||[]),...(data.references||[])].map(m=>[m.id,m])).values()],pinned:data.pinned||old?.pinned||[],full:full||old?.full,hasMore:full?false:older||!old?data.hasMore:old.hasMore,before:older||!old?data.before:old.before});while(inboxWindows.size>12)inboxWindows.delete(inboxWindows.keys().next().value);if(S.snapshotView!=='full')cachedChatState(S);else S.messages=[...S.messages.filter(m=>m.conversationId!==id),...rows.values()];}
function chatHistoryControl(id){const w=inboxWindows.get(id);return !w&&S.snapshotView!=='full'?'<p class="help-text" role="status">Đang tải tin nhắn…</p>':w?.hasMore?'<button class="btn small" data-action="older-chat" data-id="'+e(id)+'">Xem tin nhắn cũ</button>':'';}
function inboxHistory(conversation,messages){
 const control=chatHistoryControl(conversation.id),visible=messages.filter(m=>!m.deletedAt);
 if(control||visible.length)return control+chatMessages(visible,conversation,S);
 const channel=find('connections',conversation.connectionId);
 const detail=channel&&!channelConnected(channel)
  ?`Kênh ${channel.name||'này'} đang ngắt kết nối — kết nối lại để đồng bộ lịch sử.`
  :channel?'Hội thoại chưa có tin nhắn nào được đồng bộ.':'';
 return `<div class="chat-history-empty help-text" role="status"><p>Chưa có tin nhắn đã đồng bộ cho hội thoại này.</p>${detail?`<p>${e(detail)}</p>`:''}</div>`;
}
function loadFullChat(id){if(!id)return Promise.resolve(false);const key=S.user.id+':'+id;if(!fullChatLoads.has(key))fullChatLoads.set(key,fetchFullChat(id).finally(()=>fullChatLoads.delete(key)));return fullChatLoads.get(key);}
async function fetchFullChat(id){if(!id||inboxWindows.get(id)?.full)return false;const userId=S.user.id,data=await api('/chat/conversations/'+encodeURIComponent(id)+'/live');if(S.user.id!==userId)return false;mergeChatWindow(id,data,{full:true});if($('#reply-form')?.dataset.id===id)render();return true;}
async function loadOlderChat(id){const w=inboxWindows.get(id);if(!w?.hasMore||olderChatLoading)return;olderChatLoading=true;const userId=S.user.id,chat=$('.chat-messages,.comment-feed-scroll'),height=chat?.scrollHeight||0,top=chat?.scrollTop||0;try{const data=await api('/chat/conversations/'+encodeURIComponent(id)+'/live?limit=60&before='+encodeURIComponent(w.before));if(S.user.id!==userId)return;mergeChatWindow(id,data,{older:true});if($('#reply-form')?.dataset.id===id){render();const next=$('.chat-messages,.comment-feed-scroll');if(next)next.scrollTop=top+next.scrollHeight-height;}}finally{olderChatLoading=false;}}
let stateLoads = 0, stateRetryAfter = 0, stateFailures = 0;
const removedConversations = new Set();
function adoptState(next) { invalidateChatLists(); adoptChatResources(next); if (removedConversations.size) { next.conversations = next.conversations.filter(c => !removedConversations.has(c.id)); next.messages = next.messages.filter(m => !removedConversations.has(m.conversationId)); } return next.snapshotView!=='full'&&next.snapshotView!=='content'&&next.snapshotView!=='media'&&!next.pageCompact&&!next.dashboardCompact?cachedChatState(next):next; }
const sharedStateRequest=stateRequests(api);
const snapshotRequestKeys=new WeakMap();
function snapshotCacheKey(params){
 if(!pagedConversations(params.get('view'))&&!params.has('list'))return params.get('view');
 const key=new URLSearchParams(params);key.delete('since');return String(key);
}
function conversationListKey(key){
 const params=new URLSearchParams(key);
 params.delete('conversation');
 return String(params);
}
function listSearchPending(){
 const search=$('#page-search');
 return pagedConversations(route)&&search&&(search.value.trim()!==query.trim()||!!$('.comment-post-list[aria-busy],.conversation-list[aria-busy]'));
}
const requestState=async(params,userId='')=>{
 const generation=navigationSnapshots.generation,key=snapshotCacheKey(params),next=await sharedStateRequest(params,userId);
 if(Object.hasOwn(pageSnapshotsSupported,params.get('view'))&&!next.unchanged&&next.snapshotView!==params.get('view'))pageSnapshotsSupported[params.get('view')]=false;
 if(!next.unchanged){snapshotRequestKeys.set(next,key);navigationSnapshots.put(next,generation,key);}
 else navigationSnapshots.touch(key,S?.user,next.snapshotRevision);
 if(params.get('view')==='media'&&!next.unchanged&&next.snapshotView!=='media')mediaSnapshotSupported=false;
 if(!next.unchanged)setImageThumbnailSupport(next.mediaFeatures?.imageThumbnails===true);
 if(next.mediaFeatures?.snapshot)setMediaThumbnailSupport(true);
 if(next.contentFeatures?.snapshot){contentSnapshotSupported=true;setMediaThumbnailSupport(true);}
 else if(params.get('view')==='content'&&!next.unchanged&&next.snapshotView!=='content'){contentSnapshotSupported=false;setMediaThumbnailSupport(false);}
 return next;
};
let stateRequestSequence=0,stateAcceptedSequence=0,inboxPrefetch=null;
let lastListFetch=0;
function prefetchInbox(){
 const params=listParams('inbox');
 if(!S?.user||inboxPrefetch||document.hidden||navigator.connection?.saveData||pagedConversations(stateView())||!routeAllowed(S.user,'inbox')||navigationSnapshots.has(snapshotCacheKey(params),S.user))return;
 inboxPrefetch=requestState(params,S.user.id).catch(()=>{}).finally(()=>{inboxPrefetch=null;});
}
function queueInboxPrefetch(){setTimeout(prefetchInbox,1500);}
for(const type of ['pointerover','touchstart'])document.addEventListener(type,event=>{if(event.target.closest?.('[data-route=inbox]'))prefetchInbox();},{passive:true});
async function loadState(){
 const sequence=++stateRequestSequence,userId=S?.user?.id,params=stateParams(stateView()),view=params.get('view'),key=snapshotCacheKey(params);
 const cached=snapshotRequestKeys.get(S)===key?S:navigationSnapshots.get(key,S?.user);
 const revision=cached?.snapshotRevision;
 if(revision)params.set('since',revision);
 const next=await requestState(params,userId);
 if(stateView()!==view)return loadState();
 if(sequence<stateAcceptedSequence||snapshotCacheKey(stateParams(view))!==key)return S;
 stateAcceptedSequence=sequence;
 if(pagedConversations(view))lastListFetch=Date.now();
 if(next.unchanged){
  if(S?.user?.id!==userId)throw Error('Phiên đăng nhập đã thay đổi.');
  if(cached===S)return S;
  snapshotRequestKeys.set(cached,key);
  return adoptState(cached);
 }
 return adoptState(next);
}
async function refresh(renderNow = true) { stateLoads++; try { S = await loadState(); updateChatNotifications(S.notifications || []); $('#care-updates')?.remove(); if (renderNow) render(); stateFailures = 0; stateRetryAfter = 0; } catch (err) { stateFailures++; stateRetryAfter = Date.now() + Math.min(120000, 15000 * 2 ** Math.min(stateFailures, 3)); throw err; } finally { stateLoads--; } }
const refreshBackground=backgroundRefresh(async()=>{const previous=S;await refresh(false);if(previous!==S&&pageDataKey(route,previous)!==pageDataKey(route,S))render();},{allowed:()=>!stateLoads&&Date.now()>=stateRetryAfter&&!document.hidden&&!document.querySelector('.modal-backdrop')&&!document.activeElement?.matches('input,textarea,select')});
let updatingInbox = false, inboxRefreshPending = false, inboxRefreshTimer, inboxPaintDeferred = false;
const activeThreadId=()=>route==='comments'?$('#comment-context-slot')?.dataset.id:$('#reply-form')?.dataset.id;
const liveInboxLoads=new Set();let liveInboxDeferred = false; const liveInboxRevisions = new Map();
function removeConversations(ids) {
  if (!S || !ids.length) return; navigationSnapshots.clear(); const removed = new Set(ids), activeId = activeThreadId(); for (const id of ids) removedConversations.add(id);
  if (removed.has(activeId)) { $('#reply-form')?.remove(); selectedConversation = null; liveInboxDeferred = false; }
  forgetInboxConversations(ids); S.conversations = S.conversations.filter(c => !removed.has(c.id)); S.messages = S.messages.filter(m => !removed.has(m.conversationId));
  for (const key of ['notifications', 'conversationCare', 'staffHandoffs', 'chatMentions', 'chatbotRuns', 'chat_reminders']) if (Array.isArray(S[key])) S[key] = S[key].filter(r => !removed.has(r.conversationId || r.id));
  if (Array.isArray(S.notificationConversationIds)) S.notificationConversationIds = S.notificationConversationIds.filter(id => !removed.has(id));
  render();
}
let presenceLoading = false;
async function checkConversationPresence(){
 if(route!=='inbox'||document.hidden||presenceLoading||!S?.user)return;
 const ids=new Set(),list=$('.conversation-list');
 if(list?.clientHeight){
  const {top,bottom}=list.getBoundingClientRect();
  for(const row of list.querySelectorAll('.conversation-item[data-id]')){
   const bounds=row.getBoundingClientRect();
   if(bounds.bottom>top&&bounds.top<bottom)ids.add(row.dataset.id);
  }
 }
 const active=activeThreadId();if(active)ids.add(active);
 if(!ids.size)return;
 const userId=S.user.id;presenceLoading=true;
 try{
  const data=await api('/chat/conversation-presence',{method:'POST',body:{ids:[...ids]}});
  if(S?.user?.id===userId&&route==='inbox'&&data.removedIds.length){
   removeConversations(data.removedIds);void refreshBackground().catch(()=>{});
  }
 }catch{}finally{presenceLoading=false;}
}
setInterval(() => { if(!realtimeConnected())void checkConversationPresence(); }, 10000);
async function refreshLiveInbox() {
  const id = activeThreadId(),liveRoute=route,loadKey=S?.user?.id+':'+id; if (!id || !['inbox','comments'].includes(route) || document.hidden || liveInboxLoads.has(loadKey)) return;
  liveInboxLoads.add(loadKey); try {
    const liveUserId = S.user.id, revisionKey = liveUserId + ':' + id; const window=inboxWindows.get(id),params=new URLSearchParams();if(!window?.full)params.set('limit','60');if(window?.conversation?.version===find('conversations',id)?.version&&liveInboxRevisions.has(revisionKey))params.set('since',liveInboxRevisions.get(revisionKey));let data=await api('/chat/conversations/'+id+'/live?'+params); if (route !== liveRoute || activeThreadId() !== id || !S || S.user.id !== liveUserId) return;
    const c=find('conversations',id);if(!c||liveRoute==='comments'&&!conversationConnected(S,c))return; if (data.revision) liveInboxRevisions.set(revisionKey, data.revision); if (data.unchanged) { if (!liveInboxDeferred || inboxInteractionActive()) return; data = { unchanged:true,conversation:c,messages:S.messages.filter(m=>m.conversationId===id) }; }
    const previous=S.messages.filter(m=>m.conversationId===id);
    const statusChanged=route==='comments'&&data.conversation.status!==c.status;
    const pinsChanged=JSON.stringify(c.platformPins||[])!==JSON.stringify(data.conversation.platformPins||[]);
    if(!data.unchanged)mergeChatWindow(id,data,{full:!!window?.full});
    data.messages=S.messages.filter(m=>m.conversationId===id);
    if(!data.unchanged){const changed=c.version!==data.conversation.version;Object.assign(c,data.conversation);if(changed)invalidateChatLists();}
    if (pinsChanged) syncChatPins();
    if(route==='inbox')enhanceLiveMessages();
    if (window && !statusChanged && JSON.stringify(previous) === JSON.stringify(data.messages) && !liveInboxDeferred) return;
    if(route==='comments'){if(inboxInteractionActive()||listSearchPending()){liveInboxDeferred=true;return;}liveInboxDeferred=false;render();return;}
    if (inboxInteractionActive()) { syncIncomingWhileInteracting({ ...S, messages: [...S.messages.filter(m => m.conversationId !== id), ...data.messages] }); liveInboxDeferred = true; syncChatPins(); return; }
    liveInboxDeferred = false;
    S.messages = [...S.messages.filter(m => m.conversationId !== id), ...data.messages];
    const chat = $('.chat-messages'); if (!chat) return; const top = chat.scrollTop, bottom = chat.scrollHeight - chat.clientHeight - top < 60;
    reconcileMessageNodes(chat,inboxHistory(c,data.messages)); enhanceLiveMessages(); syncChatPins(); chat.scrollTop=bottom?chat.scrollHeight:top;if(notificationMessage){if(!data.messages.some(m=>m.id===notificationMessage)){await loadFullChat(id);}else{document.querySelector('[data-message="'+CSS.escape(notificationMessage)+'"]')?.scrollIntoView({block:'center'});document.querySelector('[data-message="'+CSS.escape(notificationMessage)+'"]')?.classList.add('notification-message-target');notificationMessage=null;}}
  } catch (error) { if (error.status === 404 && activeThreadId() === id) { removeConversations([id]); void refreshBackground().catch(() => { }); } } finally { liveInboxLoads.delete(loadKey); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && ['inbox','comments'].includes(route)) void refreshInbox().catch(() => { }); });
window.addEventListener('online', () => { if (['inbox','comments'].includes(route)) void refreshInbox().catch(() => { }); });
function queueInboxRefresh() { inboxRefreshPending = true; clearTimeout(inboxRefreshTimer); inboxRefreshTimer = setTimeout(() => { if (['inbox','comments'].includes(route)) refreshInbox(true).catch(() => { }); }, 500); }
async function refreshInbox(paintOnly = false) {
  if (!paintOnly) void refreshLiveInbox();
  if (listSearchPending()) { queueInboxRefresh(); return; }
  if (paintOnly && inboxInteractionActive()) { queueInboxRefresh(); return; }
  if (updatingInbox || $('.modal-backdrop')) { queueInboxRefresh(); return; } inboxRefreshPending = false; updatingInbox = true; const previousRoute = route;
  try {
    if ($('.modal-backdrop')) return; const next = await loadState(); if (route !== previousRoute) return; if (inboxInteractionActive()) { syncIncomingWhileInteracting(next); inboxPaintDeferred = true; queueInboxRefresh(); return; } if (!inboxPaintDeferred && next === S) return; inboxPaintDeferred = false;
    const form = $('#reply-form'), active = document.activeElement;
    if ($('.modal-backdrop') || active?.closest('[data-care-form="inline-order"]')) { queueInboxRefresh(); return; }
    if (!form) { S = next; updateChatNotifications(S.notifications || []); render(); return; } const values = [...form.elements].map(el => ({ name: el.name, value: el.value, checked: el.checked }));
    const focus = active?.closest('#reply-form') ? { name: active.name, start: active.selectionStart, end: active.selectionEnd } : null;
    const chat = $('.chat-messages,.comment-feed-scroll'), top = chat?.scrollTop || 0, atBottom = !chat || chat.scrollHeight - chat.clientHeight - top < 60;
    S = next; updateChatNotifications(S.notifications || []); $('#care-updates')?.remove(); render(); const newForm = $('#reply-form'); if (newForm?.dataset.id !== form.dataset.id) return;
    for (const v of values) { const el = [...(newForm?.elements || [])].find(x => x.name === v.name); if (el) { el.value = v.value; if (el.type === 'checkbox') el.checked = v.checked; } }
    if (focus) { const el = [...(newForm?.elements || [])].find(x => x.name === focus.name); el?.focus({ preventScroll: true }); if (el?.setSelectionRange && focus.start !== null) el.setSelectionRange(focus.start, focus.end); }
    const updated = $('.chat-messages,.comment-feed-scroll'); if (updated && !atBottom) updated.scrollTop = top;
  } finally { updatingInbox = false; if (inboxRefreshPending) queueInboxRefresh(); }
}
function syncIncomingWhileInteracting(next) {
  const form = $('#reply-form'), chat = $('.chat-messages'), c = next.conversations.find(c => c.id === form?.dataset.id); if (!chat || !c || route==='comments'&&!conversationConnected(next, c)) return;
  const known = new Set([...chat.querySelectorAll('[data-message]')].map(row => row.dataset.message)); const incoming = next.messages.filter(m => m.conversationId === c.id && !m.deletedAt && !m.history && !known.has(m.id)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  S = next; updateChatNotifications(next.notifications || []); enhanceLiveMessages();
  if (incoming.length) { const bottom = chat.scrollHeight - chat.clientHeight - chat.scrollTop < 60; chat.querySelector('.chat-history-empty')?.remove(); chat.insertAdjacentHTML('beforeend', chatMessages(incoming, c, S)); enhanceLiveMessages(); if (bottom) chat.scrollTop = chat.scrollHeight; }
}
function navigate(next,keyword='') {
 const unreadComments=next==='dashboard-comments';
 if(unreadComments)next='comments';
 if(S&&!routeAllowed(S.user,next)){toast('Bạn không có quyền truy cập chức năng này.',true);return;}
 if(next==='content'&&keyword!==query)contentLibraryPage=0;
 filter=next==='comments'?(unreadComments?'unread':keyword?'all':commentDefaultFilter):'all';query=keyword;routeLoadError=null;
 clearTimeout(searchTimer);resetConversationCursor();
 if(next!=='inbox'||find('conversations',selectedConversation)?.kind==='comment')selectedConversation=null;
 if(location.hash!=='#'+next)history.pushState(null,'','#'+next);
 route=next;document.body.classList.remove('menu-open');
 if(next==='content'&&S?.contentPage&&snapshotRequestKeys.get(S)!==snapshotCacheKey(stateParams('content'))){
  void refreshLibrary().catch(error=>toast(error.message,true));return;
 }
 render();
}
let routeLoadError=null;
const routeModules = {
 phacdo: {load:()=>import('./plans.js'),init:module=>{ module.initPlans({ get state() { return S; }, api, refresh, render, modal, closeModal, toast, navigate, openConversation: id => { selectedConversation = id; route = 'inbox'; location.hash = 'inbox'; render(); } }); }},
};
function routeModule(key){
 const entry=routeModules[key];
 if(entry.module||entry.pending||entry.error)return entry;
 entry.pending=entry.load().then(module=>{entry.init(module);entry.module=module;}).catch(error=>{entry.error=error.message;}).finally(()=>{entry.pending=null;render();});
 return entry;
}
function modulePage(key,renderPage){
 const entry=routeModule(key);
 if(entry.module)return renderPage(entry.module);
 return entry.error?empty('Không tải được chức năng',e(entry.error),'retry-module','Thử lại','alert').replace('data-action="retry-module"',`data-action="retry-module" data-id="${key}"`):routeSkeleton();
}
document.addEventListener('click',event=>{
 const control=event.target.closest('[data-plan]');
 if(!control||routeModules.phacdo.module)return;
 event.preventDefault();event.stopImmediatePropagation();
 const entry=routeModule('phacdo');
 const action=control.dataset.plan,id=control.dataset.id;
 void entry.pending?.then(()=>{
  if(!entry.module){toast(entry.error,true);return;}
  const replay=document.createElement('button');
  replay.hidden=true;replay.dataset.plan=action;if(id)replay.dataset.id=id;
  document.body.append(replay);replay.click();replay.remove();
 });
},true);
const navigationUnread=state=>({
 inbox:state.unreadNavigation?.inbox??unreadThreadCount(state,'',{...defaultFilters,...state.chatFilters}),
 comments:!state.conversationPage&&['comments','workspace','full'].includes(state.snapshotView||'full')?unreadCommentCount(state):state.unreadNavigation?.comments||0
});
const unreadBadge=(count,label)=>count?`<span class="nav-badge" title="${count} ${label} chưa đọc">${count}</span>`:'';
function paintNavigationUnread(){
 const unread=navigationUnread(S);
 for(const [view,label] of [['inbox','hội thoại'],['comments','bình luận']]){
  for(const nav of $$('.sidebar [data-route='+view+'],.mobile-bottom [data-route='+view+']')){
   nav.querySelector('.nav-badge')?.remove();
   if(unread[view])nav.insertAdjacentHTML('beforeend',unreadBadge(unread[view],label));
  }
 }
}
function render() {
  const previousMuse = $('#muse-settings');
  const view=stateView();
  let loadingPage=false;
  const params=stateParams(view),cacheKey=snapshotCacheKey(params),target=params.get('conversation');
  const missingTarget=target&&S?.conversationPage&&!find('conversations',target)&&snapshotRequestKeys.get(S)!==cacheKey;
  const changedList=S?.conversationPage&&conversationListKey(snapshotRequestKeys.get(S))!==conversationListKey(cacheKey);
  const changedCalendar=S?.publishingCompact&&view==='calendar'&&snapshotRequestKeys.get(S)!==cacheKey;
  if(S?.conversations&&(S.snapshotView!==view||missingTarget||changedList||changedCalendar)){
   const cached=navigationSnapshots.get(cacheKey,S.user);
   if(cached){
    snapshotRequestKeys.set(cached,cacheKey);
    setImageThumbnailSupport(cached.mediaFeatures?.imageThumbnails===true);S=adoptState(cached);
   }
   loadingPage=!cached;
   if(!fullStateLoading&&routeLoadError?.view!==view){
    if(cached){if(pagedConversations(view))queueInboxRefresh();else void refreshBackground().catch(()=>{});}
    else fullStateLoading=refresh(false).catch(error=>{routeLoadError={view,message:error.message};}).finally(()=>{fullStateLoading=null;render();});
   }
  }

  if (['chatbot', 'students', 'customers', 'care-admin', 'integration'].includes(route)) { filter = route; route = 'settings'; history.replaceState(null, '', '#settings'); }
  if (['leads', 'courses', 'help', 'reply-library'].includes(route)) { filter = route === 'reply-library' ? 'knowledge' : 'all'; route = route === 'reply-library' ? 'settings' : 'dashboard'; history.replaceState(null, '', '#'+route); }
  document.body.classList.toggle('comments-route',route==='comments');document.body.classList.toggle('calendar-route',route==='calendar');
  const openInboxTools=route==='inbox'&&!!$('.chat-toolbar details[open]');
  const copyScroll = captureCopyScroll();
  const openChannelPanels=new Set([...document.querySelectorAll('details.channel-card-details[open]')].map(el=>el.dataset.channelDetails));
  const openHealthPanels=new Set([...document.querySelectorAll('details.social-health[open]')].map(el=>el.dataset.healthChannel));
  const oldOrderScroll=[...document.querySelectorAll('.orders-table-scroll,.orders-status-tabs,.orders-view-tabs')].map(el=>({el,selector:'.'+el.classList[0],left:el.scrollLeft,top:el.scrollTop,html:el.innerHTML}));
  const previousCommentMedia=[...document.querySelectorAll('[data-comment-media]')];const commentTagMenu=route==='comments'?$('.chat-header-tags'):null,commentTagOpen=commentTagMenu?.open,commentTagId=commentTagMenu?.dataset.conversation;const previousCommentId=$('#comment-context-slot')?.dataset.id,commentForm=route==='comments'?$('#reply-form'):null,commentTop=$('.comment-feed-scroll')?.scrollTop||0,commentListTop=$('.comment-post-list')?.clientHeight?$('.comment-post-list').scrollTop:commentListPosition;commentListPosition=commentListTop;
  const oldCommentList=$('.comment-post-list'),oldCommentToolbar=oldCommentList?.querySelector('.comment-toolbar');
  const oldCommentTabs=oldCommentToolbar?.querySelector('.tabs');
  const commentTabScroll=oldCommentTabs?.scrollLeft||0;
  const focusedCommentTab=oldCommentTabs?.contains(document.activeElement)&&document.activeElement.dataset.id;
  const commentAnchor=oldCommentList?.clientHeight&&commentListTop>0&&[...oldCommentList.querySelectorAll('[data-comment-group]')].find(card=>card.getBoundingClientRect().bottom>oldCommentToolbar.getBoundingClientRect().bottom);
  const commentAnchorOffset=commentAnchor&&commentAnchor.getBoundingClientRect().top-oldCommentToolbar.getBoundingClientRect().bottom;
  if(commentForm)commentDrafts.set(commentForm.dataset.id,commentForm.elements.text.value);
  if (!S || !Array.isArray(S.conversations) || !Array.isArray(S.notifications)) return; const previousChat = route === 'inbox' ? $('.chat-messages') : null, previousChatId = $('#reply-form')?.dataset.id, previousChatTop = previousChat?.scrollTop || 0, previousChatBottom = !previousChat || previousChat.scrollHeight - previousChat.clientHeight - previousChatTop < 60; const previousList = $('.conversation-list'), listTop = previousList?.scrollTop || 0, listAnchor = previousList && [...previousList.querySelectorAll('.conversation-item')].find(el => el.getBoundingClientRect().bottom > previousList.getBoundingClientRect().top + 60), anchorId = listAnchor?.dataset.id, anchorOffset = listAnchor && listAnchor.getBoundingClientRect().top - previousList.getBoundingClientRect().top; loadInbox(); rememberInboxDraft(); const name = navs.find(x => x[0] === route)?.[2] || 'Tổng quan'; const unread=navigationUnread(S); const ncount = notificationFeed.summary()?.unreadCount??S.notifications.filter(x => !x.read).length; updateDeviceBadge(ncount + (S.dashboardCompact?Number(S.dashboardCounts?.unreadInbox||0):unreadDeviceConversations(S))); const pushConversation = new URLSearchParams(location.search).get("conversation"); if (pushConversation && ['inbox', 'comments'].includes(route) && S.conversations.some(c => c.id === pushConversation)) { selectedConversation = pushConversation;filter="all";query="";commentChannels=null; const u = new URL(location.href); notificationMessage=u.searchParams.get("message");u.searchParams.delete("message");u.searchParams.delete("conversation"); history.replaceState(null, "", u); }
  paintCommentApp($('#app'), `<div class="mobile-scrim" data-action="menu"></div><div class="layout"><aside class="sidebar"><button class="sidebar-toggle" data-action="toggle-sidebar" aria-label="Thu gọn/Mở rộng menu"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button><button type="button" class="brand" data-action="profile" aria-label="Tài khoản MeGa Phương"><span class="workspace-logo" aria-hidden="true">m</span><span class="brand-copy"><span class="brand-word">MeGa Phương</span><small>Social & Care</small></span></button><div class="nav-label">Không gian sáng tạo</div>${navs.slice(0, 4).map(nav).join('')}<div class="nav-label">Kết nối & kinh doanh</div>${navs.slice(4, 12).map(nav).join('')}<div class="nav-label">Quản lý</div>${navs.slice(12).map(nav).join('')}<div class="sidebar-bottom"><div class="local-pill">Đang chạy trên máy của bạn</div></div></aside><main class="main">${!navigator.onLine ? '<div class="offline-banner">Mất kết nối mạng. Không đóng trang khi đang soạn nội dung chưa lưu.</div>' : ''}<header class="topbar"><div class="row"><button class="icon-btn mobile-only" data-action="menu" aria-label="Mở menu">${icon('menu')}</button><div class="breadcrumb" id="main-breadcrumb"><a href="#inbox" data-route="inbox" style="text-decoration:none;color:inherit;display:inline-flex;align-items:center;" title="Chat">${icon('home', 16)}</a> ${icon('right', 12)} <a href="#${route}" ${route === 'phacdo' ? 'data-plan="list"' : 'data-route="' + route + '"'} style="text-decoration:none;color:inherit;" id="breadcrumb-app-name"><strong>${name}</strong></a><span id="phacdo-breadcrumb-portal"></span></div></div><div class="row" id="topbar-right">${route === 'phacdo' ? '<div id="phacdo-portal-target" class="row"></div>' : `${route === 'dashboard' ? '' : `<div class="top-search">${icon('search', 16)}<input id="global-search" placeholder="Tìm nội dung, khách hàng…" aria-label="Tìm toàn hệ thống"><span class="keycap">↵</span></div>`}<button class="icon-btn" data-action="notifications" aria-label="${ncount?`Thông báo · ${ncount} chưa đọc`:'Thông báo'}" style="position:relative;">${icon('bell')}${ncount ? '<i class="notification-dot" style="position:absolute;top:5px;right:5px;background:red;width:8px;height:8px;border-radius:50%;"></i>' : ''}</button>${deviceNotificationPrompt()}<span style="height:23px;border-left:1px solid var(--line)"></span><button class="icon-btn" data-action="profile" aria-label="Tài khoản">${avatar(S.user.name, 'peach')}</button><div class="desktop-profile"><strong class="small">${e(S.user.name)}</strong><div class="muted" style="font-size:10px">${e(S.user.roleLabel||labels[S.user.role]||S.user.role)}</div></div>`}</div></header><div data-page="${e(route)}" class="content ${['inbox', 'comments'].includes(route) ? 'inbox-page' : ''}" id="page">${loadingPage?(routeLoadError?.view===view?empty('Không tải được trang',e(routeLoadError.message),'retry-page','Thử lại'):routeSkeleton()):page()}</div></main></div><nav class="mobile-bottom"><button data-route="dashboard" class="${route === 'dashboard' ? 'active' : ''}">${icon('grid', 20)}Tổng quan</button><button data-route="calendar" class="${route === 'calendar' ? 'active' : ''}">${icon('calendar', 20)}Lịch</button><button class="new-button" data-action="new-content" aria-label="Tạo nội dung">${icon('plus', 23)}</button><button data-route="inbox" class="${route === 'inbox' ? 'active' : ''}">${icon('inbox', 20)}Hộp thư${unreadBadge(unread.inbox,'hội thoại')}</button><button data-action="menu">${icon('menu', 20)}Thêm</button></nav>`, route==='comments'&&previousCommentMedia.length>0&&document.querySelector('#comment-context-slot')?.dataset.id===selectedConversation||route==='phacdo'&&!!$('.plan-editor-frame'));
  if(loadingPage)return;
  const muse = $('#muse-settings');
  if (muse && previousMuse?.dataset.owner === muse.dataset.owner) muse.replaceWith(previousMuse);
  else if (muse) mountMuseSettings(muse, {api, modal, closeModal, toast});
  const planFrame=$('.plan-frame-slot iframe');
  if(planFrame?.contentDocument?.readyState==='complete'&&planFrame.contentDocument.URL!=='about:blank')planFrame.closest('.plan-frame-slot').classList.add('loaded');
  for(const saved of oldOrderScroll){const next=document.querySelector(saved.selector);if(!next)continue;const restored=saved.html===next.innerHTML?saved.el:next;if(restored!==next)next.replaceWith(restored);restored.scrollLeft=saved.left;restored.scrollTop=saved.top;}
  for(const panel of document.querySelectorAll('details.social-health'))panel.open=openHealthPanels.has(panel.dataset.healthChannel);
  for(const panel of document.querySelectorAll('details.channel-card-details'))panel.open=openChannelPanels.has(panel.dataset.channelDetails);
  function nav([id, ic, text]) { if(!routeAllowed(S.user,id))return '';return `<button class="nav-item ${route === id ? 'active' : ''}" data-route="${id}" ${route === id ? 'aria-current="page"' : ''}>${icon(ic, 18)}<span class="nav-text">${text}</span>${id==='inbox'?unreadBadge(unread.inbox,'hội thoại'):id==='comments'?unreadBadge(unread.comments,'bình luận'):''}</button>`; }
  const replacementChat = $('.chat-messages'), sameChat = previousChat && replacementChat && $('#reply-form')?.dataset.id === previousChatId; if (sameChat) { reconcileMessageNodes(previousChat, replacementChat.innerHTML); replacementChat.replaceWith(previousChat); }
  if(route==='comments'){
   const f=$('#reply-form');if(f){f.elements.text.value=commentDrafts.get(f.dataset.id)||'';updateCommentSend(f);}
   const feed=$('.comment-feed-scroll');if(feed&&previousCommentId===activeThreadId())feed.scrollTop=commentTop;
   const list=$('.comment-post-list');
   const commentTabs=list?.querySelector('.tabs');
   if(commentTabs){
    commentTabs.scrollLeft=commentTabScroll;
    if(focusedCommentTab)commentTabs.querySelector('[data-id="'+CSS.escape(focusedCommentTab)+'"]')?.focus({preventScroll:true});
   }
   if(list?.clientHeight){
    list.scrollTop=commentListTop;
    const card=commentAnchor&&list.querySelector('[data-comment-group="'+CSS.escape(commentAnchor.dataset.commentGroup)+'"]');
    if(card)list.scrollTop+=card.getBoundingClientRect().top-list.querySelector('.comment-toolbar').getBoundingClientRect().bottom-commentAnchorOffset;
   }
   void enhanceCommentStatus();void enhanceCommentContext();
  }
  document.querySelectorAll('[data-route]').forEach(el=>{if(!routeAllowed(S.user,el.dataset.route))el.hidden=true;});if(!accessAllowed(S.user,'menu.content'))document.querySelectorAll('[data-action=new-content]').forEach(el=>el.hidden=true);
  void enhanceAccessManagement();void enhanceCustomerDirectory();void enhanceDashboard();enhanceCare(); if(route==='comments'&&selectedConversation){const c=find('conversations',selectedConversation);if(c)enhanceTopicMenus({get state(){return S;},api,render,toast},c);if(commentTagOpen&&commentTagId===selectedConversation&&$('.chat-header-tags'))$('.chat-header-tags').open=true;} enhanceInbox(previousList?.querySelectorAll('.chat-list-compact')); enhanceBot(); compactChatHead(); enhanceCopy(); restoreCopyScroll(copyScroll);enhanceThreadLayout();
  if(openInboxTools){const tools=$('.chat-toolbar details');if(tools)tools.open=true;}
  const restoredList = $('.conversation-list'); if (previousList && restoredList) { const oldTimes = new Map([...previousList.querySelectorAll('.conversation-item')].map(el => [el.dataset.id, el.dataset.lastAt])); const incoming = [...restoredList.querySelectorAll('.conversation-item.chat-unread')].some(el => oldTimes.get(el.dataset.id) !== el.dataset.lastAt); if (incoming) { restoredList.scrollTop = 0; } else { restoredList.scrollTop = listTop; const anchor = [...restoredList.querySelectorAll('.conversation-item')].find(el => el.dataset.id === anchorId); if (anchor) restoredList.scrollTop += anchor.getBoundingClientRect().top - restoredList.getBoundingClientRect().top - anchorOffset; } }
  const chat = $('.chat-messages'); if (chat) chat.scrollTop = sameChat && !previousChatBottom ? previousChatTop : chat.scrollHeight;
  if(['inbox','comments'].includes(route)&&S.snapshotView!=='full'&&inboxWindows.get(activeThreadId())?.conversation?.version!==find('conversations',activeThreadId())?.version)void refreshLiveInbox();
  if(notificationMessage){const id=notificationMessage;requestAnimationFrame(()=>{const row=document.querySelector('[data-message="'+CSS.escape(id)+'"]');if(row){row.scrollIntoView({block:'center'});row.classList.add('notification-message-target');notificationMessage=null;}});}
  const handoff=new URLSearchParams(location.search).get('handoff');if(route==='handoffs'&&handoff&&S.staffHandoffs.some(h=>h.id===handoff)){notificationHandoff=handoff;const u=new URL(location.href);u.searchParams.delete('handoff');history.replaceState(null,'',u);queueMicrotask(()=>{document.querySelector('[data-bot="open-task"][data-id="'+CSS.escape(notificationHandoff)+'"]')?.click();notificationHandoff=null;});}

}
function routeSkeleton(){return '<div class="route-skeleton" role="status"><span class="sr-only">Đang tải trang</span><div aria-hidden="true"></div><div aria-hidden="true"></div><div aria-hidden="true"></div></div>';}
function page() { if(!routeAllowed(S.user,route))return '<p>Không có quyền truy cập chức năng này.</p>'; if(route.startsWith('dashboard-')&&dashboardLabels[route.slice(10)])return dashboardDetail(route.slice(10)); if (route === 'handoffs') return handoffPage(); if (route === 'phacdo') return modulePage('phacdo',module=>module.planPage()); const extra = carePage(route); if (extra) return extra; return ({ dashboard, content: contentPage, calendar: calendarPage, media: mediaLibrary, campaigns: campaignPage, inbox: inboxPage, comments: commentsPage, customers: customersPage, products: productsPage, orders: ordersPage, shipping: shippingPage, automation: automationPage, reports: reportsPage, settings: settingsPage })[route]?.() || dashboard(); }
function stat(label, value, ic, foot) { return `<div class="stat"><div class="stat-label">${label}${icon(ic, 19)}</div><div class="stat-value">${value}</div><div class="stat-foot">${foot}</div></div>`; }
function publicationWarning(p){const ch=find('connections',p.connectionId),issues=p.listIssues??platformTextIssues(ch?.provider,p);return (p.status==='scheduled'||p.textRuleBlocked)&&issues.length?`<button type="button" class="btn small publication-warning" data-action="publication" data-id="${e(p.id)}" title="${e(issues.map(i=>i.message).join(' '))}" style="color:#92400e;background:#fffbeb;white-space:normal;text-align:left">⚠ ${e(connectionName(ch))}: ${e(issues.map(i=>i.message).join(' '))} · Sửa riêng kênh</button>`:'';}
function queuedAlerts(c){return contentPublications(S.publications,c.id).filter(p=>p.status==='scheduled').map(publicationWarning).join('');}
let contentLibraryFilters={...defaultLibraryDates(),statuses:null,providers:null},contentLibraryPage=0,contentLibraryKey='';
const contentLibraryColumns=()=>6;
let librarySearchOpen=false;
let libraryMobile=innerWidth<=600,libraryColumns=contentLibraryColumns(),libraryHistorySort={key:'time',direction:-1};
initLibraryDatePicker(()=>contentLibraryFilters);
window.addEventListener('resize',()=>{const next=contentLibraryColumns(),mobile=innerWidth<=600;if(next!==libraryColumns||mobile!==libraryMobile){libraryColumns=next;libraryMobile=mobile;if(S&&route==='content'&&filter!=='copy')void refreshLibrary().catch(error=>toast(error.message,true));}});
function contentCard(c) {
 const label=c.listLabel??contentLabel(c,contentPublications(S.publications,c.id)),warnings=c.listWarnings??contentWarnings(c,S.connections,contentPublications(S.publications,c.id)),warning=warnings.length>0;
 const schedule=c.scheduleAt?date(c.scheduleAt)+' · '+time(c.scheduleAt):'Chưa lên lịch';
 const publishedCover=contentStatus(c)==='published'?` data-action="open-published-content" data-id="${e(c.id)}" role="link" tabindex="0" aria-label="Mở bài đã đăng"`:'';
 if(filter==='all')return `<article class="content-card content-card-compact" data-action="edit-content" data-id="${e(c.id)}"><div class="card-cover"${publishedCover}>${thumb(c,'card-cover')}<div class="content-cover-toolbar">${channelIcons(c.channels)}${badge(contentStatus(c))}${warning?`<span class="tag" style="background:#fef3c7;color:#92400e" title="${e(warnings.map(w=>w.channel+': '+w.message).join('\n'))}">Cảnh báo</span>`:''}<div class="content-cover-actions"><button type="button" data-action="edit-content" data-id="${e(c.id)}" aria-label="Sửa bài viết" title="Sửa bài viết">${icon('edit',16)}</button><button type="button" data-action="delete-content" data-id="${e(c.id)}" aria-label="Xóa bài viết" title="Xóa bài viết">${icon('trash',16)}</button></div></div>${c.scheduleAt?`<time class="content-cover-time" datetime="${e(c.scheduleAt)}">${e(schedule)}</time>`:''}</div><div class="card-info"><h3 title="${e(label)}">${e(label)}</h3>${warning?`<p class="content-card-warning" title="${e(warnings.map(w=>w.channel+': '+w.message).join('\n'))}">${e(warnings[0].channel)}: ${e(warnings[0].message)}</p>`:''}${queuedAlerts(c)}</div></article>`;
 return `<article class="content-card" data-action="edit-content" data-id="${e(c.id)}"><div class="card-cover"${publishedCover}>${thumb(c, 'card-cover')}${badge(contentStatus(c))}${c.type === 'video' ? `<span class="play-icon">${icon('play', 13)}</span>` : ''}</div><div class="card-info"><h3>${e(c.title)}</h3><div class="row between content-card-meta">${channelIcons(c.channels)}<span>${schedule}</span></div>${queuedAlerts(c)}<div class="content-card-actions"><button class="btn small" data-action="edit-content" data-id="${e(c.id)}">${icon('edit', 14)}Sửa</button><button class="btn small danger" data-action="delete-content" data-id="${e(c.id)}">${icon('close', 14)}Xóa</button></div></div></article>`;
}
function calendarCard(item,compact=false){
 const appointment=item.type==='call',action=appointment?'open-conversation':item.type==='copy'?'copy-plan-open':item.contentId?'edit-content':'publication',id=appointment?item.conversationId:item.type==='copy'?item.planId:item.contentId||item.publicationId;
 const providers=[...new Set((item.channels||[]).map(id=>find('connections',id)?.provider).filter(Boolean))];
 const name=appointment?(item.customerName||find('customers',item.customerId)?.name||'Khách hàng')+' · '+(item.title||'Lịch hẹn'):item.title||'Bài đăng';
 return `<button type="button" class="${compact?'dashboard-event':'calendar-event'} calendar-card ${appointment?'chat-calendar-reminder '+(ownCalendarAppointment(item,S.user.id)?'appointment-mine':'appointment-other'):''} ${calendarEventClass(item,appointment)}" data-event-key="${e(item.eventKey)}" data-conversation-kind="${e(item.conversationKind)}" data-action="${action}" data-id="${e(id||'')}" title="${e(name+' · '+calendarStateLabel(item,appointment))}"><span class="calendar-card-meta">${appointment?icon('phone',14):''}<time>${time(item.at)}</time><span class="calendar-card-platforms" aria-label="Nền tảng">${providers.map(provider=>social(provider)).join('')}</span></span><strong class="calendar-card-title">${e(name)}</strong><small class="schedule-state">${calendarStateLabel(item,appointment)}</small></button>`;
}
function calendarDayCards(items,day,overview=false){
 const expanded=(overview?expandedDashboardDays:expandedCalendarDays).has(day),preview=calendarDayPreview(items,expanded),action=overview?'dashboard-day-toggle':'calendar-day-toggle';
 return preview.visible.map(item=>calendarCard(item,overview)).join('')+(items.length>3?`<button type="button" class="text-btn calendar-day-more" data-action="${action}" data-id="${e(day)}" aria-expanded="${expanded}">${expanded?'Thu gọn':'Xem thêm ('+preview.hidden+')'}</button>`:'');
}
function dashboardCalendar(){
 return `<section class="panel dashboard-upcoming"><div class="panel-head"><h2>Lịch</h2><button class="text-btn" data-route="calendar">Xem lịch ${icon('right',13)}</button></div><div class="dashboard-three-days dashboard-two-days">${dashboardDays(S,Date.now(),dashboardCalendarOffset).map(({at,items,offset})=>{const day=calendarDayKey(new Date(at).toISOString());return `<section class="dashboard-day" data-calendar-day="${day}"><h3 class="dashboard-day-heading">${offset===0&&dashboardCalendarOffset===0?`<button type="button" class="icon-btn" data-action="dashboard-calendar-prev" aria-label="Xem Hôm qua và Hôm nay">${icon('left',16)}</button>`:''}<span>${offset===-1?'Hôm qua':offset===0?'Hôm nay':'Ngày mai'} · ${date(at,{day:'2-digit',month:'2-digit'})}</span>${offset===0&&dashboardCalendarOffset===-1?`<button type="button" class="icon-btn" data-action="dashboard-calendar-next" aria-label="Về Hôm nay và Ngày mai">${icon('right',16)}</button>`:''}</h3>${calendarDayCards(items,day,true)||'<p class="muted small">Chưa có lịch</p>'}</section>`;}).join('')}</div>${calendarLegend()}</section>`;
}
function dashboard() {
 const counts=S.dashboardCounts||(S.dashboardCompact?{}:Object.fromEntries(Object.entries(dashboardData(S)).map(([key,rows])=>[key,rows.length])));
 return `<div class="overview-head"><div><h1>Tổng quan</h1><p>${e(new Intl.DateTimeFormat('vi-VN',{weekday:'long',day:'2-digit',month:'long',year:'numeric',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date()))}</p></div></div><div class="dashboard-stats" aria-label="Số liệu vận hành">${Object.entries(dashboardLabels).filter(([key])=>key!=='comments'||routeAllowed(S.user,'comments')).map(([key,label])=>`<button class="dashboard-stat" data-route="dashboard-${key}"><span class="stat-icon" aria-hidden="true">${icon(({prepared:'edit',pending:'calendar',failed:'alert',messages:'chat',comments:'note',tasks:'checklist',orders:'bag'})[key]||'grid',16)}</span><strong>${key==='comments'?navigationUnread(S).comments:S.dashboardCountsPending?'…':Number(counts[key]||0).toLocaleString('vi-VN')}</strong><span>${label}</span></button>`).join('')}</div>${learnerOverviewHTML()}
 ${dashboardCalendar()}${S.operationalReportTotals?publicationOverview(S.operationalReportTotals):''}
 <div class="section-title"><h2>Nội dung gần đây</h2><button class="text-btn" data-route="content">Xem tất cả ${icon('right',14)}</button></div><div class="dashboard-content-list">${(S.dashboardRecentContentIds?S.dashboardRecentContentIds.map(id=>find('contents',id)).filter(Boolean):S.contents.slice(0,4)).map(c=>`<button data-action="edit-content" data-id="${e(c.id)}"><span>${e(meaningfulText(c.title)||'Chưa đặt tên')}</span>${badge(contentStatus(c))}</button>`).join('')}</div>${systemOverviewHTML()}`;
}
function dashboardDetail(key){const rows=dashboardData(S)[key],customer=id=>find('customers',id)?.name||'Khách hàng';return `<div class="page-head"><h1>${dashboardLabels[key]} · ${rows.length}</h1><button class="btn" data-route="dashboard">Về tổng quan</button></div><div class="dashboard-detail-list">${rows.map(r=>{let action='edit-content',name=r.title||r.name||'Nội dung',body=r.caption||'',id=r.id;if(['messages','comments'].includes(key)){action='open-conversation';name=customer(r.customerId);body=r.lastMessage||'';}if(key==='orders'){action='dashboard-order';name=r.code||r.id;body=customer(r.customerId)+' · '+(r.phone||'');}if(key==='tasks'){action='open-conversation';id=r.conversationId;name=customer(r.customerId||find('conversations',id)?.customerId);body=r.reason||r.text||r.title||'Yêu cầu xử lý';}if(r.dashboardCopy){action='copy-plan-open';id=r.planId;}return `<button data-action="${action}" data-id="${e(id||'')}" ${!id?'disabled':''}><strong>${e(name)}</strong><span>${e(String(body).slice(0,220))}</span><small>${date(r.lastAt||r.scheduleAt||r.updatedAt||r.createdAt)} ${time(r.lastAt||r.scheduleAt||r.updatedAt||r.createdAt)}</small></button>`;}).join('')||'<p class="help-text">Không có dữ liệu phù hợp.</p>'}</div>`;}

function libraryHistoryHeading(key,label){const active=libraryHistorySort.key===key;return `<th aria-sort="${active?(libraryHistorySort.direction===1?'ascending':'descending'):'none'}"><button type="button" class="library-history-sort" data-action="library-history-sort" data-id="${key}">${label} ${icon(active&&libraryHistorySort.direction===1?'up':'down',12)}</button></th>`;}
function publishingHistory() { const entries = S.contentPage?S.contentPage.historyIds.map(id=>find('publications',id)).filter(Boolean):sortLibraryHistory(S.publications.filter(libraryPublicationMatches),libraryHistorySort.key,libraryHistorySort.direction);
 const seen=new Set();
 const rows=S.contentPage?entries:entries.filter(row=>{
  const key=JSON.stringify([row.connectionId,contentLabel(row).trim().toLocaleLowerCase('vi'),row.caption?.trim()||'',calendarDayKey(row.scheduleAt||row.createdAt),row.status]);
  if(seen.has(key))return false;
  seen.add(key);return true;
 }).slice(0,12); return `<section class="panel publishing-history responsive-table"><div class="panel-head"><div><h2>Lịch sử xuất bản</h2></div><span class="small muted">Theo bộ lọc · Tối đa 12 lượt</span></div><div class="table-wrap"><table><thead><tr><th>NỘI DUNG</th><th>KÊNH</th>${libraryHistoryHeading('time','THỜI GIAN')}${libraryHistoryHeading('status','TRẠNG THÁI')}<th></th></tr></thead><tbody>${rows.map(p => { const ch = find('connections', p.connectionId); return `<tr><td data-label="Nội dung"><strong>${e(p.listLabel??contentLabel(p))}</strong>${publicationWarning(p)}${p.error ? `<div class="publication-error">${e(p.error)}</div>` : ''}</td><td data-label="Kênh"><div class="row">${social(ch?.provider)}<span>${e(connectionName(ch))}</span></div></td><td data-label="Thời gian">${date(p.scheduleAt, { day: '2-digit', month: '2-digit', year: 'numeric' })} ${time(p.scheduleAt)}</td><td data-label="Trạng thái">${badge(p.status)}</td><td><div class="row history-actions">${p.status === 'scheduled' ? btn('Đăng ngay', 'publish-now', 'send', 'small', p.id) : ''}${['failed', 'blocked'].includes(p.status) ? btn('Thử lại', 'retry-publication', 'refresh', 'small', p.id) : ''}${btn('Chi tiết', 'publication', 'right', 'small', p.id)}</div></td></tr>`; }).join('')}</tbody></table>${rows.length ? '' : empty('Chưa có lịch sử', 'Các tác vụ đăng bài sẽ xuất hiện tại đây.')}</div></section>`; }
function libraryProviders(){return [...new Set(S.connections.filter(c=>['connected','active'].includes(c.status)).map(c=>c.provider))].map(id=>[id,S.providers[id]?.label||id]);}
function libraryPicker(kind,label,options){const selected=contentLibraryFilters[kind],all=selected===null;return `<details class="library-picker" data-library-picker="${kind}"><summary>${label} · ${all?'Tất cả':selected.length===1?e(options.find(([id])=>id===selected[0])?.[1]||selected[0]):selected.length+' đã chọn'} ${icon('down',14)}</summary><div class="library-picker-options"><label><input type="checkbox" data-library-all="${kind}" ${all?'checked':''}>Tất cả</label>${options.map(([id,name])=>`<label><input type="checkbox" data-library-option="${kind}" value="${e(id)}" ${all||selected.includes(id)?'checked':''}>${kind==='providers'?social(id):''}${e(name)}</label>`).join('')}${!options.length?'<p class="help-text">Chưa có nền tảng kết nối</p>':''}</div></details>`;}
function libraryContentMatches(c){const ids=[...new Set([...(c.channels||[]),...contentPublications(S.publications,c.id).map(p=>p.connectionId)])],providers=ids.map(id=>find('connections',id)?.provider).filter(Boolean);const scoped=contentLibraryFilters.providers?{...S,publications:contentPublications(S.publications,c.id).filter(p=>contentLibraryFilters.providers.includes(find('connections',p.connectionId)?.provider))}:S;return libraryMatches({status:contentStatus(c,scoped),warning:contentWarnings(c,contentLibraryFilters.providers?S.connections.filter(ch=>contentLibraryFilters.providers.includes(ch.provider)):S.connections,contentPublications(S.publications,c.id)).length>0,at:c.createdAt,providers,text:(c.title||'')+' '+(c.caption||'')},{...contentLibraryFilters,query});}
function libraryPublicationMatches(p){return libraryMatches({status:p.status,warning:false,at:p.scheduleAt||p.createdAt,providers:[find('connections',p.connectionId)?.provider],text:(p.title||'')+' '+(p.caption||'')},{...contentLibraryFilters,query});}
async function refreshLibrary(){
 if(S?.contentPage){
  const toolbar=$('.library-list-toolbar');
  toolbar?.setAttribute('aria-busy','true');
  const key=snapshotCacheKey(stateParams('content'));
  try{
   const next=await loadState();
   if(route!=='content'||snapshotCacheKey(stateParams('content'))!==key)return false;
   S=next;
  }finally{toolbar?.removeAttribute('aria-busy');}
 }
 render();
 return true;
}
function libraryPager(result){return `<nav class="library-pagination" aria-label="Phân trang nội dung"><span>${result.total} bài · ${result.page+1}/${result.pages}</span><button type="button" data-action="library-page" data-id="${result.page-1}" aria-label="Trang trước" title="Trang trước" ${result.page===0?'disabled':''}>${icon('left',19)}</button><button type="button" data-action="library-page" data-id="${result.page+1}" aria-label="Trang sau" title="Trang sau" ${result.page>=result.pages-1?'disabled':''}>${icon('right',19)}</button></nav>`;}
function libraryResults(items){if(innerWidth>600)return `<div class="content-grid content-grid-portrait library-results">${items.map(contentCard).join('')}</div>`;return `<div class="content-grid-portrait library-results-mobile">${Array.from({length:Math.ceil(items.length/6)},(_,row)=>`<div class="library-swipe-row" role="region" aria-label="Hàng ảnh ${row+1}" tabindex="0">${items.slice(row*6,(row+1)*6).map(contentCard).join('')}</div>`).join('')}</div>`;}
function contentPage() {
 const header=`<div class="publishing-page-head library-page-head"><div class="library-header-actions"><button type="button" data-action="new-content" aria-label="Tạo bài viết" title="Tạo bài viết">${icon('plus',23)}</button><button type="button" data-action="filter" data-id="${filter==='copy'?'all':'copy'}" aria-label="${filter==='copy'?'Về danh sách nội dung':'Sao chép'}" title="${filter==='copy'?'Về danh sách nội dung':'Sao chép'}">${icon(filter==='copy'?'left':'copy',21)}</button>${filter==='copy'?'':`<button type="button" class="library-mobile-search" data-action="library-search" aria-label="Tìm nội dung" title="Tìm nội dung" aria-expanded="${librarySearchOpen}">${icon('search',19)}</button>`}</div></div>`;
 if(filter==='copy')return `<div class="copy-page-toolbar">${header}${copyModeTabs()}</div>`+copyPage();
 filter='all';
 const key=JSON.stringify({...contentLibraryFilters,query});if(!S.contentPage&&key!==contentLibraryKey){contentLibraryKey=key;contentLibraryPage=0;}
 const result=S.contentPage?{...S.contentPage,items:S.contentPage.ids.map(id=>find('contents',id)).filter(Boolean)}:libraryPage(contentGroups(S.contents.filter(libraryContentMatches)).flatMap(g=>g.items),contentLibraryPage,libraryColumns);
 if(!S.contentPage)contentLibraryPage=result.page;
 const controls=`<div class="library-filters">${libraryPicker('statuses','Trạng thái',Object.entries(libraryStatuses))}${libraryPicker('providers','Nền tảng',libraryProviders())}<label class="library-date">Từ ngày<input type="text" data-library-date="from" aria-label="Từ ngày" placeholder="DD/MM/YY" inputmode="numeric" maxlength="8" value="${displayLibraryDate(contentLibraryFilters.from)}"></label><label class="library-date">Đến ngày<input type="text" data-library-date="to" aria-label="Đến ngày" placeholder="DD/MM/YY" inputmode="numeric" maxlength="8" value="${displayLibraryDate(contentLibraryFilters.to)}"></label><div class="content-local-search${librarySearchOpen?' is-open':''}">${search('Tìm nội dung…')}</div></div>`;
 return `<div class="library-list-toolbar">`+header+controls+libraryPager(result)+`</div>`+(result.items.length?libraryResults(result.items):empty(query?`Không tìm thấy nội dung chứa '${e(query)}'`:'Không có nội dung phù hợp',query?'':'Hãy thay đổi trạng thái, nền tảng hoặc khoảng ngày.'))+libraryPager(result)+publishingHistory();
}
function calendarFilterHTML(){const all=calendarSelection.length===Object.keys(calendarTypes).length;return '<details class="calendar-filter"><summary class="btn">'+icon('filter',16)+' '+(all?'Tất cả':calendarSelection.length===1?calendarTypes[calendarSelection[0]]:calendarSelection.length+' loại')+' ▾</summary><div class="calendar-filter-options"><label><input type="checkbox" data-calendar-all '+(all?'checked':'')+'>Tất cả</label>'+Object.entries(calendarTypes).map(([key,label])=>'<label><input type="checkbox" data-calendar-type="'+key+'" '+(calendarSelection.includes(key)?'checked':'')+'>'+label+'</label>').join('')+'</div></details>';}
function calendarChannelHTML(){const all=calendarChannels===null;return '<details class="calendar-channel-filter calendar-filter"><summary class="btn">'+icon('globe',16)+' Kênh · '+(all?'Tất cả':calendarChannels.length+' kênh')+' ▾</summary><div class="calendar-filter-options"><label><input type="checkbox" data-calendar-channels-all '+(all?'checked':'')+'>Tất cả kênh</label>'+S.connections.map(c=>'<label><input type="checkbox" data-calendar-channel="'+e(c.id)+'" '+(all||calendarChannels.includes(c.id)?'checked':'')+'>'+e(c.name)+'</label>').join('')+'</div></details>';}
function calendarPage() {
 const first=calendarGridStart();
 const byDay=new Map();for(const item of (S.calendarItems||calendarEvents(S)).filter(item=>calendarMatches(item,calendarSelection)&&calendarChannelMatches(item.channels||[],calendarChannels))){const day=calendarDayKey(item.at),rows=byDay.get(day)||[];rows.push(item);byDay.set(day,rows);}
 const cells=Array.from({length:42},(_,index)=>{
  const d=new Date(first);d.setDate(first.getDate()+index);const day=gridDay(d),items=byDay.get(day)||[];
  return '<div data-calendar-day="'+day+'" class="calendar-cell '+(d.getMonth()!==calendarDate.getMonth()?'outside':'')+'"><span class="calendar-date '+(d.toDateString()===vnDate().toDateString()?'today':'')+'">'+d.getDate()+'</span>'+calendarDayCards(items,day)+'</div>';
 }).join('');
 return title('Lịch','')+'<div class="toolbar calendar-toolbar"><div class="row"><button class="icon-btn" data-action="prev-month" aria-label="Tháng trước">'+icon('left',18)+'</button><h2>'+calendarDate.toLocaleDateString('vi-VN',{month:'long',year:'numeric'})+'</h2><button class="icon-btn" data-action="next-month" aria-label="Tháng sau">'+icon('right',18)+'</button>'+btn('Hôm nay','today')+'</div><div class="row calendar-actions">'+calendarFilterHTML()+calendarChannelHTML()+btn('Danh sách tác vụ','job-list','checklist')+'<button type="button" class="btn primary calendar-create" data-action="new-content" title="Tạo nội dung" aria-label="Tạo nội dung">'+icon('plus',20)+'</button>'+'</div></div><div class="calendar"><div class="calendar-labels">'+['Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy','Chủ nhật'].map(x=>'<div>'+x+'</div>').join('')+'</div><div class="calendar-grid">'+cells+'</div></div>'+calendarLegend();
}
function mediaPage() { const assets = byQuery(S.assets, ['name']).filter(a => filter === 'all' || a.type === filter); return title('Thư viện', 'Những chất liệu cho câu chuyện tiếp theo.', btn('Tải media lên', 'upload-media', 'upload', 'primary')) + `<div class="toolbar">${tabs([['all', 'Tất cả'], ['video', 'Video'], ['image', 'Hình ảnh'], ['audio', 'Âm thanh']])}${search('Tìm media…')}</div><div class="media-grid">${assets.map(a => `<div class="media-card">${a.type === 'video' ? `<video controls preload="none" src="${e(a.url)}"></video>` : a.type === 'audio' ? `<audio controls preload="metadata" src="${e(a.url)}"></audio>` : `<img src="${e(a.url)}" alt="${e(a.name)}" loading="lazy">`}<div><strong>${e(a.name)}</strong><div class="row between" style="padding:8px 0 0"><span class="muted">${(a.size / 1048576).toFixed(1)} MB</span><a href="${e(a.url)}" download="${e(a.name)}">Tải xuống</a></div></div></div>`).join('')}</div>${assets.length ? '' : empty('Thư viện đang chờ những ý tưởng', 'Upload ảnh, video hoặc âm thanh đến 500 MB. Dữ liệu được lưu trên máy chủ localhost.', 'upload-media', 'Tải media lên', 'image')}`; }
function campaignPage() { return campaignSections(postCampaignPage()); }
function postCampaignPage() { return title('Chiến dịch', 'Giữ mọi nội dung cùng một định hướng.', btn('Tạo chiến dịch', 'new-campaign', 'plus', 'primary')) + `<div class="connection-grid">${S.campaigns.map(c => `<div class="campaign-card"><div class="row between"><span class="tag">Chiến dịch</span>${badge(c.status)}</div><h3 style="margin-top:20px">${e(c.name)}</h3><p>${e(c.description || '')}</p><div class="row between"><span class="muted small">${S.contents.filter(p => p.campaignId === c.id).length} nội dung · ${(S.copyPlanSummaries||[]).filter(p=>p.campaignId===c.id).length} kế hoạch Sao chép · ${money(c.budget)}</span>${btn('Chỉnh sửa', 'edit-campaign', 'edit', 'small', c.id)}</div>${(S.copyPlanSummaries||[]).filter(p=>p.campaignId===c.id).map(p=>`<button type="button" class="text-btn" data-action="copy-plan-open" data-id="${e(p.id)}">${e(p.name)} · ${e(labels[p.status]||p.status)}</button>`).join('')}</div>`).join('')}</div>${S.campaigns.length ? '' : empty('Lên kế hoạch cho điều tiếp theo', 'Gom nội dung theo chiến dịch, mục tiêu và ngân sách.', 'new-campaign')}`; }
function commentPostGroups() {
  const groups = new Map();
  for (const conv of S.conversations.filter(c => c.kind === 'comment' && c.mode !== 'demo')) {
    const key = `${conv.connectionId}|${conv.postId || conv.id}`, ch = find('connections', conv.connectionId);
    if (!groups.has(key)) {
      const postId = String(conv.postId || ''), publication = S.publications.find(p => p.connectionId === conv.connectionId && (String(p.externalId || '') === postId || `${ch?.accountId || ''}_${p.externalId || ''}` === postId));
      const content = publication ? find('contents', publication.contentId) : null;
      groups.set(key, { key, postId, connection: ch, publication, content, conversations: [], lastAt: conv.lastAt });
    }
    const group = groups.get(key); group.conversations.push(conv); if (Date.parse(conv.lastAt || 0) > Date.parse(group.lastAt || 0)) group.lastAt = conv.lastAt;
  }
  return [...groups.values()].map(g => ({ ...g, conversations: g.conversations.sort((a, b) => Date.parse(b.lastAt || 0) - Date.parse(a.lastAt || 0)) })).sort((a, b) => Date.parse(b.lastAt || 0) - Date.parse(a.lastAt || 0));
}
const commentDefaultFilter='pending';
const commentTabs=[['pending','Chưa trả lời'],['unread','Chưa đọc'],['all','Tất cả'],['resolved','Đã xử lý'],['own','Của kênh'],['open','Còn mở']];
function commentChannelLabel(channel){
 const platform=S.providers?.[channel?.provider]?.label||channel?.provider;
 const name=connectionName(channel);
 return [platform,name!==platform?name:''].filter(Boolean).join(' · ');
}
const commentSendIcons=()=>`<span class="comment-send-ready">${icon('send',15)}</span><span class="comment-send-locked">${icon('lock',15)}</span>`;
let commentListLimit=150,commentListPosition=0;
const commentActionPending=new Set();
let commentSyncPending=false;
const commentActionKey=(action,id)=>action+':'+id;
const commentBusy=(action,id)=>commentActionPending.has(commentActionKey(action,id));

function commentMessageHTML(message,conversation,channel,customer){
 const id=e(message.id),incoming=message.direction==='incoming',failed=!incoming&&['failed','unknown'].includes(message.status);
 const can=action=>socialCan(channel?.provider,action)||channel?.mode==='demo';
 const likeBusy=commentLikePending.has(message.id);
 const shareBusy=commentBusy('share-comment',message.id)||message.shareStatus==='sending';
 const deleteBusy=commentBusy('delete-comment',message.id);
 const likeText=channel?.provider==='reddit'?(message.liked?'Đã Upvote':'Upvote'):(message.liked?'Đã Like':'Like');
 return `<article data-message="${id}" class="comment-message ${incoming?'incoming':'outgoing'} ${failed?'failed':''}">
  ${incoming?commentAvatar(customer,'sage'):''}
  <div class="comment-message-content">
   <div class="comment-message-bubble">
    ${!incoming&&message.replyTarget==='parent'?'<small class="comment-reply-target-label">Trả lời bình luận gốc</small>':''}
    ${message.text?`<p>${e(message.text)}</p>`:message.attachments?.length?'':`<p>${failed?'Media chưa gửi được':'Bình luận có tệp đính kèm'}</p>`}
    ${(message.attachments||[]).map(a=>a.type==='video'?commentVideoHTML(a):`<img src="${e(a.url)}" loading="lazy" alt="Ảnh bình luận">`).join('')}
   </div>
   <div class="comment-message-meta">
    <time>${e(commentMessageTime(message.createdAt))}</time>
    ${channel?.provider==='reddit'&&message.score!=null?`<span>Điểm Reddit: ${e(message.score)}</span>`:''}
    ${incoming?`
     ${can('like')?`<button type="button" class="text-btn ${message.liked?'active':''}" data-action="react-comment" data-id="${id}" aria-pressed="${!!message.liked}" title="Like · Nhấn giữ để chọn cảm xúc" ${likeBusy||deleteBusy?'disabled':''}>${icon('thumb-up',13)}${likeBusy?'Đang cập nhật…':likeText}${message.likeCount?` <span>${e(message.likeCount)}</span>`:''}</button>`:''}
     ${socialCan(channel?.provider,'share')?`<button type="button" class="text-btn" data-action="share-comment" data-id="${id}" ${shareBusy||deleteBusy||message.sharedExternalId||message.shareStatus==='unknown'?'disabled':''}>${shareBusy?'Đang chia sẻ…':message.sharedExternalId?'Đã chia sẻ':message.shareStatus==='unknown'?'Cần kiểm tra chia sẻ':'Chia sẻ'}</button>`:''}
     ${can('reply')?`<button type="button" class="text-btn" data-action="comment-reply-current" data-id="${e(conversation.id)}">${icon('send',12)}Trả lời</button>`:''}
     `:`<span>${failed?`${message.status==='unknown'?'Cần kiểm tra trên nền tảng':'Thất bại'}${message.error?' · '+e(message.error):''}`:message.status==='sending'?'Đang gửi':`Đã gửi · ${e(connectionName(channel))}`}</span>`}
   ${incoming&&(['facebook','instagram'].includes(channel?.provider)||channel?.mode==='demo')?`<button type="button" class="text-btn danger-text" data-action="delete-comment" data-id="${id}" ${deleteBusy||likeBusy||shareBusy?'disabled':''}>${deleteBusy?'Đang xóa…':'Xóa bình luận'}</button>`:''}
   </div>
  </div>
 </article>`;
}

function commentListModel(){
 const deps=[S.conversations,S.customers,S.connections];
 if(!commentListCache||!deps.every((value,index)=>value===commentListCache.deps[index])){
  const groups=commentGroups(...deps),byId=new Map();
  for(const group of groups)for(const c of group.conversations)byId.set(c.id,group);
  commentListCache={deps,groups,byId,matches:new Map()};
 }
 const {groups,byId,matches}=commentListCache,keyword=normalizeCommentSearch(query),selected=byId.get(selectedConversation);
 const page=S.conversationPage;
 if(page)return {keyword,people:page.ids.map(id=>byId.get(id)).filter(Boolean),selected,groupById:byId};
 const key=JSON.stringify([keyword,commentTags,commentChannels]);
 if(!matches.has(key)){
  const matching=groups.filter(group=>matchesCommentGroup(group,'all',keyword,commentTags,commentChannels));
  if(matches.size>=8)matches.delete(matches.keys().next().value);
  matches.set(key,new Map(commentTabs.map(([tab])=>[tab,matching.filter(group=>matchesCommentGroup(group,tab,'',[],null))])));
 }
 const byTab=matches.get(key),people=byTab.get(filter)||byTab.get('all');
 return {keyword,byTab,people,selected,groupById:byId};
}
const commentFilterTabs=byTab=>tabs(commentTabs.map(([tab,label])=>[tab,`${label} <span class="comment-tab-count">${S.conversationPage?.counts?.[tab]??byTab?.get(tab)?.length??0}</span>`]));
const commentSyncRetry=warning=>warning?(warning.retry?'Thử lại '+warning.retry:'Chưa lên lịch'):'';
function commentSyncWarningHTML(warning,open){
 return `<details class="comment-sync-warning" ${warning?(open?'open':''):'hidden'}>
  <summary title="${e(warning?.channel)}"><strong>Đồng bộ cần kiểm tra</strong><span class="comment-sync-channel">${e(warning?.channel)}</span><span class="comment-sync-retry">${e(commentSyncRetry(warning))}</span></summary>
  <div class="comment-sync-warning-details">${e(warning?.details)}</div>
 </details>`;
}
const commentClearSearch=()=>query?`<button type="button" class="text-btn comment-clear-search" data-action="clear-comment-search" aria-label="Xóa tìm kiếm">${icon('close',16)}</button>`:'';
function commentListResults({keyword,people,selected}){
 const tagColors=new Map(S.tags.map(tag=>[tag.name,tag.color]));
 const page=S.conversationPage,visiblePeople=people.slice(0,commentListLimit);
 const now=Date.now();
 const cards=visiblePeople.map((group,index)=>{
  const latest=group.latest,channelLabel=commentChannelLabel(group.channel);
  return `<button class="comment-person-card ${selected?.key===group.key?'active':''} ${group.unread?'comment-unread':''}" data-action="open-conversation" data-id="${e(latest.id)}" data-comment-group="${e(group.key)}">
   ${commentAvatar({...group.person,name:group.name},['sage','peach','lilac'][index%3])}
   <div class="grow"><div class="comment-person-name"><strong>${e(group.name)}</strong><time>${e(formatChatCardTime(group.lastAt,now))}</time></div>
   <p>${e(latest.lastMessage||'Bình luận có tệp đính kèm')}</p>
   <small title="${e(channelLabel)}">${e(channelLabel)}</small>
   <div class="comment-card-tags">${(latest.tags||[]).map(name=>`<span class="chat-list-tag" style="${chatTagStyle(tagColors.get(name))}">${e(name)}</span>`).join('')}</div></div>
   ${group.unread?'<b aria-label="Chưa đọc">1</b>':''}
  </button>`;
 }).join('');
 const hasFilter=keyword||commentTags.length||commentChannels!==null||filter!=='all';
 const emptyTitles={pending:'Không có bình luận chưa trả lời',unread:'Không có bình luận chưa đọc',resolved:'Chưa có bình luận đã xử lý',own:'Chưa có bình luận của kênh',open:'Không có bình luận còn mở'};
 const emptyList=keyword?empty('Không tìm thấy bình luận',`Không có tên hoặc bình luận mới nhất khớp với “${e(query.trim())}”.`)
  :empty(commentTags.length||commentChannels!==null?'Không có bình luận khớp bộ lọc':emptyTitles[filter]||'Chưa có bình luận',
   hasFilter?'':'Bình luận sẽ xuất hiện sau khi đồng bộ.');
 return `${cards||`<div class="comment-empty">${emptyList}${hasFilter?'<button class="btn small" data-action="clear-comment-filters">Xóa bộ lọc</button>':''}</div>`}
   <div class="comment-list-footer"><span>Hiển thị ${page?.start?page.start+1+'–'+(page.start+visiblePeople.length):visiblePeople.length}/${page?.total??people.length} bình luận trong tab</span>
   ${page?.previous?'<button class="btn small" data-action="conversation-page" data-id="previous">Trang trước</button>':''}
   ${page?.next?'<button class="btn small" data-action="conversation-page" data-id="next">Xem thêm bình luận</button>':''}
   ${!page&&people.length>commentListLimit?'<button class="btn small" data-action="more-comments">Xem thêm bình luận</button>':''}</div>`;
}
function paintCommentList(){
 const list=$('.comment-post-list'),toolbar=list?.querySelector('.comment-toolbar');
 if(!toolbar)return false;
 const model=commentListModel();
 const tabs=toolbar.querySelector('.comment-filter-row'),focusedTab=tabs.contains(document.activeElement)&&document.activeElement.dataset.id;
 tabs.innerHTML=commentFilterTabs(model.byTab);
 if(focusedTab)tabs.querySelector('[data-id="'+CSS.escape(focusedTab)+'"]')?.focus({preventScroll:true});
 toolbar.querySelector('.comment-clear-search')?.remove();
 toolbar.querySelector('.search-field').insertAdjacentHTML('beforeend',commentClearSearch());
 while(toolbar.nextSibling)toolbar.nextSibling.remove();
 list.insertAdjacentHTML('beforeend',commentListResults(model));
 list.scrollTop=0;
 return true;
}
function commentsPage(){
 const model=commentListModel(),{byTab,selected}=model;
 const conv=selected?.conversations.find(c=>c.id===selectedConversation);
 if(!conv)selectedConversation=null;
 const ch=selected?.channel,customer=selected?.person,author=selected?.name;
 const ids=new Map(selected?.conversations.map(c=>[c.id,c]));
 const messages=distinctCommentMessages(S.messages.filter(message=>ids.has(message.conversationId)));
 const latestOrCurrent=conv&&commentContexts.get(conv.id)||conv&&localCommentDetail(conv);
 const replyTarget=conv?commentReplyTargets.get(conv.id)||'current':'current';
 const commentCards=messages.map(m=>commentMessageHTML(m,ids.get(m.conversationId),ch,customer)).join('')
  ||(conv&&!inboxWindows.has(conv.id)&&S.snapshotView!=='full'?'':empty(conv?'Chưa có nội dung':'Chọn một bình luận',conv?'Bình luận sẽ xuất hiện tại đây.':'Chọn một mục trong danh sách để xem chi tiết.'));
 const sending=conv&&commentSending.has(conv.id);
 const detail=conv&&!socialCan(ch?.provider,'reply')&&ch?.mode!=='demo'
  ?`<div class="chat-compose">Kênh này chưa hỗ trợ trả lời qua API. ${conv.postUrl?`<a href="${e(conv.postUrl)}" target="_blank" rel="noopener noreferrer">Mở bài gốc để trả lời ↗</a>`:''}</div>`
  :conv?`<form class="chat-compose" id="reply-form" data-id="${e(conv.id)}">
   <input type="hidden" name="note"><input type="hidden" name="replyTarget" value="${e(replyTarget)}">
   ${replyTarget==='parent'?`<div class="comment-reply-destination">Trả lời bình luận gốc của ${e(latestOrCurrent?.parent?.name||'khách hàng')}</div>`:''}
   <div id="comment-reply-preview">${commentPreviewHTML(conv.id)}</div>
   <textarea name="text" placeholder="Trả lời ${e(author)}…" aria-label="Nội dung trả lời"></textarea>
   <div class="row between comment-compose-actions"><div class="row comment-compose-tools">
    ${['facebook','threads'].includes(ch?.provider)||ch?.mode==='demo'?`<button type="button" class="btn small" data-action="comment-library" title="Thêm ảnh hoặc video">${icon('image',16)}Thêm ảnh</button><input id="comment-upload" type="file" class="hidden" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime">`:''}
    <button type="button" class="btn small" data-action="reply-templates" data-id="${e(conv.id)}">${icon('note',16)}Mẫu</button>
    ${!selected.own?`<button type="button" class="btn small soft" data-action="ai-reply" data-id="${e(conv.id)}" ${commentBusy('ai-reply',conv.id)?'disabled':''}>${icon('spark',15)}${commentBusy('ai-reply',conv.id)?'Đang gợi ý…':'Gợi ý AI'}</button>`:''}
   </div>
   <button class="btn primary" type="submit" aria-busy="${!!sending}" ${commentDraftReady(commentDrafts.get(conv.id),commentDraftMedia.get(conv.id)||[],sending)?'':'disabled'}>${sending?'Đang gửi…':'Gửi'} ${commentSendIcons()}</button></div>
  </form>`:'';
 const profileURL=commentProfileURL(conv,ch),privateChat=commentPrivateChat(conv,ch,S.conversations);
 const chatHead=conv?`<div class="comment-chat-head">
  <button class="btn small mobile-only" data-action="back-comments" aria-label="Quay lại danh sách bình luận">${icon('left',16)}Quay lại</button>
  ${commentAvatar({...customer,name:author},'sage')}
  <div class="grow"><div class="comment-name-line">${profileURL?`<a class="comment-author-link" href="${e(profileURL)}" target="_blank" rel="noopener noreferrer" title="Mở trang cá nhân"><strong>${e(author)}</strong></a>`:`<strong>${e(author)}</strong>`}</div>
  <small>${e(commentChannelLabel(ch))}</small></div>
  <div class="comment-head-actions">
   ${!selected.own&&(privateChat||['facebook','instagram'].includes(ch?.provider))?`<button class="btn small" data-action="comment-private-chat" data-id="${e(conv.id)}">${icon('chat',16)}Nhắn riêng</button>`:''}
   ${!selected.own?`<button class="btn small" data-action="resolve-comment" data-id="${e(conv.id)}" ${commentBusy('resolve-comment',conv.id)?'disabled':''}>${conv.status==='resolved'?'Mở lại':'Hoàn tất'}</button>`:''}
  </div>
 </div>`:'';

 const available=availableCommentChannels(S.connections);
 const syncWarning=commentSyncWarning(commentSyncRows,commentChannels);
 const channelSelection=commentChannelSelectionLabel(available,commentChannels);
 const syncLabel=commentSyncPending?'Đang đồng bộ…':'Đồng bộ';
 return title('Bình luận','Theo dõi và trả lời bình luận công khai.')+`<div class="comments-workspace ${conv?'has-post has-selection':''}">
  <aside class="comment-post-list">
   <div class="toolbar comment-toolbar">
    <div class="comment-filter-row">${commentFilterTabs(byTab)}</div>
    <div class="comment-list-controls">
     ${search('Tìm bình luận…',commentClearSearch())}
     ${commentChannelPicker(available,commentChannels,$('#comment-channel-picker')?.open||false,commentSyncRows)}
     ${commentTagFilterHTML()}
     <button type="button" class="btn small comment-sync-button" data-action="sync-comments" aria-label="${syncLabel}" title="${syncLabel}" ${commentSyncPending?'disabled aria-busy="true"':''}>${icon('refresh',16)}</button>
    </div>
    ${commentChannels===null?'':`<div class="comment-channel-selection"><span title="${e(channelSelection)}">${e(channelSelection)}</span><button type="button" class="text-btn" data-action="clear-comment-channels" aria-label="Xóa lọc kênh">${icon('close',14)}</button></div>`}
    ${commentSyncWarningHTML(syncWarning,$('.comment-sync-warning')?.open)}
   </div>
   ${commentListResults(model)}
  </aside>
  <section class="comment-work-area">
   ${chatHead}
   <div class="comment-feed-scroll">${conv?chatHistoryControl(conv.id):''}${commentCards}</div>
   ${conv?`<details class="comment-context-disclosure" data-comment-context="${e(conv.id)}" ${$('.comment-context-disclosure')?.dataset.commentContext===conv.id&&$('.comment-context-disclosure')?.open?'open':''}>
    <summary>Ngữ cảnh bài viết</summary>
    <div id="comment-context-slot" data-id="${e(conv.id)}">${commentContextPanel(latestOrCurrent,replyTarget)}</div>
   </details>`:''}
   <div class="chat comment-detail">${detail}</div>
  </section>
 </div>`;
}
function inboxListResults(conversations,activeId){
 return conversations.map((c,index) => `<div class="conversation-item ${activeId === c.id ? 'active' : ''}" data-action="open-conversation" data-id="${e(c.id)}">${avatar(c.customerName, ['sage', 'peach', 'lilac'][index % 3])}<div class="grow"><h3>${e(c.customerName)}</h3><p>${e(c.lastMessage)}</p><div class="row" style="margin-top:7px;gap:6px">${social(find('connections', c.connectionId)?.provider)}<small class="muted" style="font-size:10px">${time(c.lastAt)} · ${c.kind === 'comment' ? 'Bình luận' : 'Tin nhắn'}</small></div></div>${c.unread ? '<span class="unread-dot"></span>' : ''}</div>`).join('') || '<div class="inbox-empty">'+empty('Chưa có hội thoại', 'Kết nối kênh hoặc tạo tương tác mẫu để trải nghiệm.')+'</div>';
}
function paintInboxList(){
 const list=$('.inbox-layout .conversation-list');
 if(!list)return false;
 const conversations=inboxThreads(S,query,filter);
 const activeId=find('conversations',selectedConversation)?.id||(!compactThreadLayout()?conversations[0]?.id:undefined);
 if(activeId!==$('#reply-form')?.dataset.id)return false;
 const previousRows=list.querySelectorAll(':scope > .chat-list-compact');
 list.querySelectorAll(':scope > .conversation-item,:scope > .inbox-empty,:scope > [data-chat=more-threads],:scope > [data-action=conversation-page]').forEach(el=>el.remove());
 list.insertAdjacentHTML('beforeend',inboxListResults(conversations,activeId));
 list.scrollTop=0;
 enhanceInboxRows(previousRows);
 enhanceBotRows();
 for(const tab of $$('.inbox-page .toolbar .tab,.inbox-topbar-tools .toolbar .tab'))tab.classList.toggle('active',tab.dataset.id===filter);
 return true;
}
function inboxPage() {
  const conversations = inboxThreads(S, query, filter); let conv = find('conversations', selectedConversation); if (!conv && !compactThreadLayout()) conv = conversations[0]; const customer = conv ? find('customers', conv.customerId) : null; const ch = conv ? find('connections', conv.connectionId) : null; const messages = conv ? S.messages.filter(m => m.conversationId === conv.id).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)) : [];
  return title(route === 'comments' ? 'Bình luận đa kênh' : 'Chat', 'Bình luận → hội thoại → đơn hàng → hành trình học viên.', btn('Tương tác mẫu', 'demo-message', 'plus')) + `<div class="toolbar">${tabs(route === 'inbox' ? inboxTabs : [['all', 'Tất cả'], ['unread', 'Chưa đọc'], ['open', 'Đang mở'], ['pending', 'Đang chờ'], ['resolved', 'Đã xử lý']])}</div><div class="inbox-layout ${selectedConversation ? 'has-selection' : ''}"><div class="conversation-list"><div class="conversation-search">${search('Tìm cuộc trò chuyện…')}</div>${inboxListResults(conversations,conv?.id)}</div><div class="chat">${conv ? `<div class="chat-head"><div class="row"><button class="icon-btn mobile-only" data-action="back-inbox" aria-label="Quay lại">${icon('left', 18)}</button>${avatar(customer?.name)}<div><h3>${e(customer?.name)}</h3><small class="muted">${e(ch?.name)} · ${conv.kind === 'comment' ? 'Bình luận công khai' : 'Tin nhắn riêng'}</small></div></div><div class="row">${btn(conv.status === 'resolved' ? 'Mở lại' : 'Hoàn tất', 'resolve-chat', 'check', 'small', conv.id)}<button class="icon-btn mobile-only" data-action="customer-detail" data-id="${conv.customerId}" aria-label="Thông tin khách">${icon('users', 18)}</button></div></div><div class="chat-messages">${ch?.mode === 'demo' ? '<div class="badge demo" style="align-self:center">Hội thoại mẫu · Không gửi ra ngoài</div>' : ''}${route === 'inbox' ? inboxHistory(conv,messages) : messages.map(m => `<div class="bubble-wrap ${e(m.direction)}">${(m.attachments || []).map(a => a.type === 'video' ? `<video class="bubble-media" src="${e(a.url)}" controls></video>` : `<img class="bubble-media" src="${e(a.url)}" alt="">`).join('')}${m.text ? `<div class="bubble">${e(m.text)}</div>` : ''}<div class="row" style="gap:8px;align-items:center">${m.direction === 'incoming' && conv.kind === 'comment' ? `<button type="button" class="icon-btn small ${m.liked ? 'active' : ''}" data-action="react-comment" data-id="${m.id}" aria-label="${m.liked ? 'Bỏ thích bình luận' : 'Thích bình luận'}" title="${m.liked ? 'Bỏ thích' : 'Thích bình luận'}">${icon('heart', 14)}</button>` : ''}<small>${time(m.createdAt)} · ${m.direction === 'incoming' ? 'Khách hàng' : e(labels[m.status] || m.status)}${m.error ? ' · ' + e(m.error) : ''}</small></div></div>`).join('')}</div><form class="chat-compose" id="reply-form" data-id="${conv.id}"><div class="row between"><span class="small muted"></span><input type="hidden" name="note"></div>${conv.kind === 'comment' ? `<div id="comment-reply-preview">${commentPreviewHTML()}</div>` : ''}<textarea name="text" placeholder="Viết câu trả lời của bạn…" ${conv.kind === 'comment' ? '' : 'required'} aria-label="Nội dung trả lời"></textarea><div class="row between"><div class="row" style="gap:5px">${conv.kind === 'comment' ? `<button type="button" class="icon-btn" data-action="comment-library" aria-label="Thêm ảnh/video" title="Thêm ảnh/video">${icon('image',18)}</button><input id="comment-upload" type="file" class="hidden" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime">` : ''}<button type="button" class="icon-btn" data-action="reply-templates" data-id="${conv.id}" aria-label="Mẫu trả lời">${icon('note', 18)}</button><button type="button" class="btn small soft" data-action="ai-reply" data-id="${conv.id}">${icon('spark', 15)}Gợi ý AI</button></div><button class="btn primary" type="submit">Gửi ${icon('send', 15)}</button></div></form>` : empty('Chọn một cuộc trò chuyện', 'Xem ngữ cảnh, hỗ trợ khách và lên đơn ngay tại đây.')}</div><aside class="chat-side">${conv ? `<div class="customer-mini">${avatar(customer?.name)}<h3>${e(customer?.name)}</h3><p class="muted small">${e(customer?.phone || 'Chưa có số điện thoại')}</p><div style="margin-top:9px">${(customer?.tags || []).map(t => `<span class="tag">${e(t)}</span>`).join(' ')}</div></div><div class="side-section"><h4>Thông tin khách hàng</h4><p>${e(customer?.email || 'Chưa có email')}</p><p>${e(customer?.address || 'Chưa có địa chỉ')}</p><button class="text-btn" data-action="edit-customer" data-id="${customer?.id}">Chỉnh sửa hồ sơ ${icon('right', 12)}</button></div><div class="side-section"><h4>Đơn hàng</h4>${S.orders.filter(o => o.customerId === customer?.id).map(o => `<p><a href="#orders" data-action="order-detail" data-id="${o.id}">${e(o.code)}</a> · ${money(o.total)}</p>`).join('') || '<p>Chưa có đơn hàng</p>'}${btn('Lên đơn mới', 'new-order', 'plus', 'full soft', customer?.id)}</div><div class="side-section"><h4>Phụ trách</h4><select class="input" id="assignee-select" data-id="${conv.id}"><option value="">Chưa phân công</option>${S.users.filter(u => u.active).map(u => `<option value="${u.id}" ${conv.assignee === u.id ? 'selected' : ''}>${e(u.name)}</option>`).join('')}</select><button class="text-btn" style="margin-top:10px" data-action="pending-chat" data-id="${conv.id}">Chuyển sang đang chờ</button></div>` : ''}</aside></div>`;
}
function customersPage() {return title('Khách hàng','',btn('Nhập dữ liệu','import-customers','upload','secondary-head')+btn('Thêm khách hàng','new-customer','plus','primary'))+customerDirectoryHTML();}
function productsPage() { return productsManagementPage(); }
function ordersPage() { return shippingOrdersPage(); }
function shippingPage() { const transitOrders=orderGridRows(S).filter(row=>row.displayStatus==='in_transit').length; const shipments = byQuery(S.shipments, ['tracking', 'carrier']).filter(s => filter === 'all' || (filter === 'cod' ? s.status === 'delivered' && s.settlement !== 'settled' : s.status === filter)); return title('Vận chuyển', 'Theo dõi từng hành trình, đối soát từng khoản thu.', btn('Cấu hình GHN', 'shipping-config', 'settings')) + `<div class="stats">${stat('Chờ lấy hàng', S.shipments.filter(s => s.status === 'pickup_pending').length, 'box', 'Các kiện đã tạo vận đơn')}${stat('Đơn đang giao', transitOrders, 'truck', 'Cùng bộ trạng thái với Đơn hàng')}${stat('Vận đơn đang giao', S.shipments.filter(s => s.status === 'in_transit').length, 'truck', 'Kiện có vận đơn trong danh sách này')}${stat('Cần xử lý', S.shipments.filter(s => ['unknown', 'delivery_failed'].includes(s.status)).length, 'help', 'Kiểm tra và hỗ trợ khách')}${stat('COD chờ đối soát', money(S.shipments.filter(s => s.status === 'delivered' && s.settlement !== 'settled').reduce((a, s) => a + s.cod, 0)), 'wallet', 'Chưa đồng nghĩa tiền đã về shop')}</div><div class="toolbar">${tabs([['all', 'Tất cả kiện'], ['pickup_pending', 'Chờ lấy'], ['in_transit', 'Đang giao'], ['cod', 'Chờ COD']])}${search('Mã vận đơn…')}</div><div class="panel table-wrap responsive-table"><table><thead><tr><th>VẬN ĐƠN</th><th>ĐƠN HÀNG</th><th>HÃNG</th><th>TRẠNG THÁI</th><th>THU HỘ</th><th>ĐỐI SOÁT</th><th></th></tr></thead><tbody>${shipments.map(s => `<tr><td><strong>${e(s.tracking || 'Chưa rõ kết quả')}</strong></td><td data-label="Đơn hàng">${e(find('orders', s.orderId)?.code)}</td><td data-label="Hãng">${e(s.carrier === 'demo' ? 'Mô phỏng' : s.carrier === 'manual' ? 'Nhập thủ công' : 'GHN')}</td><td data-label="Trạng thái">${badge(s.status)}</td><td data-label="Thu hộ">${money(s.cod)}</td><td data-label="Đối soát">${badge(s.settlement)}</td><td>${btn('Xử lý', 'shipment-detail', 'right', 'small', s.id)}</td></tr>`).join('')}</tbody></table>${shipments.length ? '' : empty('Chưa có kiện hàng', 'Xác nhận một đơn, sau đó tạo vận đơn ở màn hình chi tiết đơn hàng.', '', '', 'truck')}</div>`; }
function automationPage() { return title('Tự động hóa', 'Bớt việc lặp lại. Thêm thời gian chăm sóc khách.', btn('Thêm quy tắc', 'new-workflow', 'plus', 'primary')) + `<div class="notice">${icon('spark', 17)}Quy tắc hiện chạy với tin nhắn mẫu/webhook Facebook và sự kiện giao thất bại. AI soạn nháp, không tự gửi cho khách.</div><div class="connection-grid">${S.workflows.map(w => `<div class="connection-card"><div class="row between"><span class="workspace-icon">${icon('spark', 17)}</span><label class="check-label" style="margin:0"><input type="checkbox" class="workflow-toggle" data-id="${w.id}" ${w.enabled ? 'checked' : ''}>Bật</label></div><h3 style="margin-top:18px">${e(w.name)}</h3><p>${e(({ message_received: 'Khi có tin nhắn mới', shipping_failed: 'Khi giao hàng thất bại', order_confirmed: 'Khi xác nhận đơn' })[w.trigger])}${w.keyword ? ' chứa “' + e(w.keyword) + '”' : ''}<br>→ ${e(({ tag: 'Gắn nhãn', notify: 'Tạo thông báo', task: 'Tạo nhiệm vụ' })[w.action])}: ${e(w.value)}</p><div class="row between"><span class="small muted">${w.runs || 0} lượt chạy</span><div class="row">${btn('Thử', 'test-workflow', '', 'small', w.id)}${btn('Sửa', 'edit-workflow', 'edit', 'small', w.id)}</div></div></div>`).join('') || empty('Chưa có quy tắc tự động hóa','Thêm quy tắc để tự động tạo nhiệm vụ, thông báo hoặc gắn nhãn.')}</div><div class="section-title"><h2>Nhiệm vụ cần làm</h2>${btn('Thêm nhiệm vụ', 'new-task', 'plus', 'small')}</div><div class="panel">${S.tasks.filter(t => t.type !== 'ai_usage').map(t => `<div class="scheduled-row"><input type="checkbox" class="task-toggle toggle" data-id="${t.id}" ${t.status === 'done' ? 'checked' : ''}><div class="grow"><h3>${e(t.name)}</h3><small class="muted">${e(t.description || '')}${t.dueAt ? ' · ' + date(t.dueAt) : ''}</small></div>${badge(t.status)}</div>`).join('') || empty('Không có nhiệm vụ tồn', 'Các nhắc việc và quy tắc tạo nhiệm vụ sẽ xuất hiện ở đây.', 'new-task', 'Thêm nhiệm vụ', 'checklist')}</div>`; }
function publicationOverview(report){
 const platforms=report.platforms||[];
 const percent=(count,total)=>total?Math.round(1000*count/total)/10:0;
 return `<section class="panel"><div class="panel-head"><div><h2>Hiệu quả xuất bản theo nền tảng</h2><p>${report.published} / ${report.publicationCount??0} đích đăng thành công · ${percent(report.published,report.publicationCount).toLocaleString('vi-VN')}%</p></div></div><div class="panel-body publication-platforms">${platforms.map(({provider,total,outcomes})=>`<div class="row between">${e(S.providers[provider]?.label|| (provider==='unknown'?'Chưa xác định nền tảng':provider))}<strong>${outcomes.published} / ${total} · ${percent(outcomes.published,total).toLocaleString('vi-VN')}%</strong></div>`).join('')||'<p>Chưa có kết quả xuất bản.</p>'}</div></section>`;
}
function reportsPage() { const report=S.operationalReportTotals||operationalReportTotals(S),total=report.total,paid=report.prepaid??report.paid; const outcomes = ['scheduled', 'published', 'demo_published', 'awaiting_manual', 'failed', 'unknown']; const max = Math.max(1, ...outcomes.map(s => report.outcomes[s]||0)); return title('Báo cáo', 'Nhìn rõ hoạt động, từ nội dung đến doanh thu.', btn('Xuất dữ liệu', 'export', 'download')) + `<div class="notice">${icon('chart', 17)}Dữ liệu trong phạm vi tài khoản · Cập nhật ${date(report.updatedAt)} ${time(report.updatedAt)} (giờ VN).</div><div class="stats">${stat('Giá trị đơn hàng', money(total), 'bag', 'Giá trị đơn đang tính doanh số · Loại đơn đã hủy')}${stat('Trả trước', money(paid), 'wallet', 'Đã trả trước / đã ghi nhận trên đơn')}${stat('Khách hàng', report.customers, 'users', 'Hồ sơ sau khi gộp khách')}${stat('Chờ đăng trong lịch',report.scheduledInCalendar??0,'calendar','Tháng '+e(report.calendarMonth||'')+' · Một thẻ mỗi nội dung/ngày')}${stat('Bài thực đã đăng', report.published, 'edit', 'Theo đích xuất bản · Loại kết quả mô phỏng')}</div><div class="metrics-grid"><section class="panel"><div class="panel-head"><h2>Trạng thái xuất bản</h2><span class="muted small">Mọi thời điểm · Kết quả mới nhất mỗi đích</span></div><div class="panel-body"><div class="bar-chart">${outcomes.map(s => { const n = report.outcomes[s]||0; return `<div class="bar-group"><div class="bar" style="height:${Math.max(2, n / max * 170)}px"><span>${n}</span></div><div class="bar-label">${labels[s]}</div></div>`; }).join('')}</div></div></section><section class="panel"><div class="panel-head"><h2>Tình trạng CSKH</h2></div><div class="panel-body">${['open', 'pending', 'resolved'].map(s => { const n = report.care[s]||0; return `<div class="progress-row"><div class="row between small"><span>${labels[s]}</span><strong>${n}</strong></div><div class="progress-track"><div class="progress-fill" style="width:${n / Math.max(1, report.conversationCount) * 100}%"></div></div></div>`; }).join('')}<p class="help-text">Chat ${report.careByKind?.chat??0} · Bình luận ${report.careByKind?.comments??0} · Tỷ lệ xử lý: ${Math.round(report.care.resolved / Math.max(1, report.conversationCount) * 100)}%. Chưa đo SLA phản hồi theo giờ làm việc.</p></div></section></div><div class="section-title"><h2>Đơn hàng theo nguồn</h2></div><div class="panel table-wrap"><table><thead><tr><th>NGUỒN</th><th>SỐ ĐƠN</th><th>GIÁ TRỊ</th><th>ĐÃ THU</th></tr></thead><tbody>${(report.orderSources||[]).map(row=>`<tr><td>${e(row.name)}</td><td>${row.count}</td><td>${money(row.total)}</td><td>${money(row.paid)}</td></tr>`).join('')||'<tr><td colspan="4">Chưa có đơn trong phạm vi báo cáo.</td></tr>'}</tbody></table></div>` + `<div class="stats">${stat('COD',money(report.cod),'bag','Thu hộ dự kiến trên đơn/vận đơn')}${stat('Phí VC thu khách',money(report.shippingFee),'box','Phí ghi trên đơn')}${stat('Cước vận chuyển',money(report.fee),'wallet','Cước ghi trên vận đơn')}</div>` + publicationOverview(report); }
function orderStatusAutoSendSetting(){
  return `<div class="order-status-setting row between">
    <div><strong id="order-status-toggle-label">Tự gửi tin theo trạng thái đơn</strong>
      <p class="help-text" id="order-status-toggle-detail">Gửi tin vào hội thoại riêng của khách khi đơn hoặc vận đơn đổi trạng thái.</p></div>
    <button type="button" class="order-status-switch" role="switch" aria-labelledby="order-status-toggle-label"
      aria-describedby="order-status-toggle-detail" aria-checked="${S.settings.orderStatusAutoSend!==false}"
      data-action="toggle-order-status-auto-send"><span></span></button>
  </div>`;
}
function settingsPage() {
  if(filter==='team')filter='access';
  const allowedSettings=accessSettings.filter(([id])=>accessAllowed(S.user,'settings.'+id));
  if (S.user.role === 'owner') allowedSettings.splice(1, 0, ['muse', 'Kết nối AI/Muse']);
  if(!allowedSettings.some(([id])=>id===filter))filter=allowedSettings[0]?.[0]||'none';
  const settingsTabs = tabs(allowedSettings); let html = '';
  if (filter === 'drive') filter = 'all'; if (filter === 'student-care') return settingsTabs + studentCareSettingsPage(S);
  if (filter === 'all') {
    const canManage=S.user.role==='owner';
    const channels=S.connections.filter(c=>c.mode!=='demo'&&c.status!=='demo'&&!c.deletedAt);
    const needsReconnect=channels.filter(connectionNeedsReconnect);
    const renderChannel=c=>{
      const platform=connectionPlatform(c),{name,account,label}=connectionIdentity(c,platform);
      const url=connectionProfileURL(c),profile=c.profileUrl?.startsWith('https://')?c.profileUrl:'';
      const provider=S.providers[c.provider],config=S.oauthConfiguration?.[c.provider];
      const connected=c.status==='connected',activeZalo=c.provider==='zalo_personal'&&c.listenerState==='listening'&&connected;
      const needsConnection=c.mode==='api'&&!connectionInProgress(c)&&(!connected||connectionNeedsReconnect(c));
      const reconnect=connected||c.status==='disconnected'||connectionNeedsReconnect(c);
      const connectLabel=reconnect?'Kết nối lại':'Kết nối';
      const missingOAuth=provider?.oauth&&config?.missing?.length;
      let connect='';
      if(c.mode==='api'||provider?.oauth){
        if(c.provider==='zalo_personal')connect=btn(reconnect?'Quét lại mã QR':'Quét mã QR','quick-zalo-qr','','small',c.id);
        else if(provider?.oauth)connect=`<button type="button" class="btn small" data-action="${config?.ready?'oauth-connect':'oauth-help'}" data-provider="${e(c.provider)}" data-id="${e(c.id)}">${config?.ready?connectLabel:'Xem cấu hình OAuth'}</button>`;
        else connect=btn(connectLabel,'edit-connection','','small',c.id);
      }
      const cleanup=btn('Xóa kết nối','delete-connection','close','small danger',c.id);
      const check=connectionCheckButton(c,'test-connection');
      const capabilityCheck=connectionCheckButton(c,'check-social-health');
      const canDiagnose=c.mode==='api'&&!connectionInProgress(c)&&(connected||c.provider==='zalo_personal'&&c.status==='error');
      const sync=connected&&c.mode==='api'&&socialCan(c.provider,'comments')?connectionCheckButton(c,'sync-channel'):'';
      const syncButton=activeZalo?zaloReadSyncButton(c.id):sync;
      const oAuthError=connectionErrorMessage(c.provider,c.oauthError);
      return `<article class="connection-card channel-card" tabindex="0" data-action="channel-details" data-id="${e(c.id)}" aria-label="Quản lý kênh ${e(label)}">
        <header class="channel-card-header">
          ${url?`<a href="${e(url)}" target="_blank" rel="noopener noreferrer" aria-label="Mở trang ${e(platform)}">${social(c.provider,true)}</a>`:social(c.provider,true)}
          <div class="channel-card-heading">
            <div class="channel-platform">${e(platform)}</div>
            <h3>${e(name)}</h3>
            ${account&&account!==name?`<div class="channel-account">${e(account)}</div>`:''}
            ${connectionHealthBadge(c)}
          </div>
        </header>
        ${needsConnection&&!reconnect&&!account?`<p class="channel-card-note">Chưa có tài khoản hoặc ID kênh.</p>`:''}
        ${missingOAuth&&needsConnection?`<p class="channel-card-note">Máy chủ chưa cấu hình OAuth ${e(platform)}. Quản trị viên cần bổ sung ${e(config.missing.join(', '))}.</p>`:''}
        ${connectionHealthSummary(c)}
        ${channelSyncHTML(c)}
        <div class="channel-actions">
          ${canManage&&needsConnection?connect:''}
          ${canManage&&canDiagnose?(connected?check:'')+capabilityCheck:''}
          ${canManage?syncButton:''}
          ${canManage&&c.status==='disconnected'?cleanup:''}
          ${btn('Chi tiết','channel-details','','small',c.id)}
        </div>
        <template class="channel-detail-template">
          <div class="channel-card-body">
            ${profile?`<a href="${e(profile)}" target="_blank" rel="noopener noreferrer" class="small">Mở trang cá nhân / kênh ↗</a>`:''}
            ${c.connectionNote?`<p class="help-text">${e(c.connectionNote)}</p>`:''}
            ${oAuthError&&!connectionNeedsReconnect(c)?`<p class="help-text" role="alert">${e(oAuthError)}</p>`:''}
            ${c.provider==='zalo_personal'?`<div class="help-text">Nhận tin: ${e(c.listenerState||'Chưa chạy')}<br>${e(c.listenerError||'')}${c.zaloSync?`<br>Đồng bộ: ${e(({running:'Đang tải',complete:'Hoàn tất phần có thể tải',partial:'Một phần',failed:'Lỗi'})[c.zaloSync.status]||c.zaloSync.status)} · ${Number(c.zaloSync.contacts||0)} liên hệ · ${Number(c.zaloSync.messages||0)} tin đã nhận<br>${e(c.zaloSync.error||c.zaloSync.note||'')}`:''}</div>`:''}
            <p>${e(provider?.hint)}</p>
            ${channelSyncHTML(c)}
            ${socialHealthHTML(c,connectionAttemptErrors.get(c.id))}
            <div class="row between wrap" style="margin-top:15px">
              <span class="muted small">${e(labels[c.mode])}</span>
              ${canManage?`<div class="channel-actions">
                ${connect}
                ${c.mode==='api'&&c.status!=='disconnected'&&(c.provider!=='zalo_personal'||connected)?check:''}
                ${canDiagnose?capabilityCheck:''}
                ${sync}
                ${c.provider==='zalo_personal'&&['connected','error'].includes(c.status)&&!connectionInProgress(c)?zaloReadSyncButton(c.id)+btn('Tải thêm lịch sử','sync-zalo-older','','small',c.id):''}
                ${btn('Sửa','edit-connection','edit','small text',c.id)}
                ${c.status==='disconnected'?cleanup:btn('Ngắt kết nối','disconnect-connection','close','small danger',c.id)}
              </div>`:''}
            </div>
          </div>
        </template>
      </article>`;
    };
    const connectedHtml=groupConnections(channels).map(group=>`<section class="channel-group" data-channel-group="${group.key}"><h3 class="channel-group-heading">${group.label}<span class="channel-group-count">(${group.channels.length})</span></h3><div class="connection-grid">${group.channels.map(renderChannel).join('')}</div></section>`).join('');

    // Vùng các nhóm icon ĐỢI kết nối (Tạo quick connect icon)
    const availableHtml = Object.entries(S.providers).map(([k, v]) => {
      const oauth = S.oauthConfiguration?.[k], missing = oauth?.missing || [], tokenConnect = ['devto', 'blogger', 'zalo', 'bluesky'].includes(k), action = k === 'zalo_personal' ? 'quick-zalo-qr' : v.oauth ? (oauth?.ready ? 'quick-oauth' : 'oauth-help') : 'new-connection', description = k === 'zalo_personal' ? 'Quét QR để đăng nhập' : v.oauth ? (oauth?.ready ? 'Sẵn sàng kết nối OAuth' : `Thiếu cấu hình: ${missing.join(', ')}`) : tokenConnect ? 'Nhập API key / access token' : 'Thiết lập kênh hỗ trợ'; return `
<div class="connection-card" style="text-align:center; cursor:pointer; display:flex; flex-direction:row; align-items:center; justify-content:flex-start; padding:12px; min-height:60px; border:1px dashed var(--line); box-shadow:none; gap:12px;" data-action="${action}" data-provider="${k}" data-missing="${e(missing.join(', '))}">
  <div style="font-size:24px;">${social(k, true)}</div>
  <div style="text-align:left;">
    <h3 style="margin:0; font-size:14px;">${e(v.label)}</h3>
    <p class="muted small" style="margin:0; font-size:12px;">${e(description)}</p>
  </div>
</div>
`}).join('');

    html = `

<div class="section-title" style="margin-bottom:15px"><h2>Kênh đã thêm</h2></div>
<div id="connection-health-banner">${needsReconnect.length?`<section class="notice channel-reconnect-banner" aria-label="Kênh cần kết nối lại">
  <strong>Cần kết nối lại (${needsReconnect.length})</strong>
  <ul class="channel-reconnect-list">${needsReconnect.map(c=>`<li><button type="button" class="text-btn" data-action="locate-channel" data-id="${e(c.id)}">${e(connectionIdentity(c,connectionPlatform(c)).label)}</button></li>`).join('')}</ul>
</section>`:''}</div>
<div class="channel-groups">${connectedHtml}</div><div class="connection-grid" id="drive-connected-slot"></div>${connectedHtml ? '' : `<div id="channels-empty">${empty('Chưa có kênh nào', 'Chọn một nền tảng bên dưới để bắt đầu.')}</div>`}
<div class="section-title" style="margin-bottom:15px"><h2>Thêm kênh</h2></div>
<div class="connection-grid">${availableHtml}${S.user.role==='owner'?'<button type="button" class="connection-card" data-pos="settings"><h3>Pancake POS</h3><p class="muted small">Sản phẩm · khách hàng · đơn hàng · vận chuyển</p></button>':''}<div id="drive-available-slot" style="display:contents"></div></div>
`;
  }
  if (filter === 'muse') html = museSettingsPage(S.user);
  if (filter === 'shipping-accounts') html = shippingSettingsPage();
  if (filter === 'chatbot') html = chatbotPage();
  if (['students', 'care-admin', 'integration'].includes(filter)) html = carePage(filter);
  if (filter === 'customers') html = customersPage();
  if (filter === 'quick-replies') html = quickRepliesPage(S);
  if (filter === 'chat-names') html = chatNameSettingsPage(S); if (filter === 'conversation-tags') html = conversationTagsPage(S); if (filter === 'notifications') html = deviceNotificationsPage();
  if (filter === 'workspace') html = `<div class="settings-grid"><section class="panel"><div class="panel-head"><h2>Thông tin workspace</h2></div><form class="panel-body" id="workspace-form">${field('Tên không gian', 'name', S.settings.name, 'text', 'required')}${field('Múi giờ hiển thị mặc định', 'timezone', S.settings.timezone, 'text', 'readonly')}<p class="help-text" style="margin-bottom:17px">Lịch lưu UTC. Giao diện lịch dùng múi giờ của thiết bị và có nhãn rõ.</p><button class="btn primary">Lưu thay đổi</button></form>${S.user.role==='owner'?orderStatusAutoSendSetting():''}</section><section class="panel"><div class="panel-head"><h2>Tài khoản của bạn</h2></div><div class="panel-body stack"><div class="row">${avatar(S.user.name)}<div><strong>${e(S.user.name)}</strong><div class="muted small">${e(S.user.email)}</div></div></div>${btn('Đổi mật khẩu', 'password', 'lock')}${btn('Đăng xuất', 'logout', 'logout')}</div></section></div>`;
  if(filter==='access')html=accessManagementHTML();
  if (filter === 'knowledge') html = `<div class="settings-grid"><section class="panel"><div class="panel-head"><h2>Tri thức thương hiệu</h2>${btn('Thêm', 'new-knowledge', 'plus', 'small')}</div><div class="panel-body">${S.knowledge.map(k => `<div class="doc-line"><div class="row between"><h3>${e(k.title)}</h3><button class="icon-btn" data-action="edit-knowledge" data-id="${k.id}" aria-label="Sửa tài liệu">${icon('edit', 15)}</button></div><p>${e(k.body)}</p></div>`).join('') || empty('Chưa có tài liệu', 'Thêm chính sách và FAQ đã xác minh để AI tham khảo.')}</div></section><section class="panel"><div class="panel-head"><h2>Mẫu trả lời</h2>${btn('Thêm', 'new-template', 'plus', 'small')}</div><div class="panel-body">${S.templates.map(t => `<div class="doc-line"><div class="row between"><h3>${e(t.name)}</h3><button class="icon-btn" data-action="edit-template" data-id="${t.id}" aria-label="Sửa mẫu">${icon('edit', 15)}</button></div><p>${e(t.text)}</p></div>`).join('')}</div></section></div>`;
  if (filter === 'integrations') html = `<div class="settings-grid"><section class="panel"><div class="panel-head"><h2>AI soạn nháp</h2>${badge(S.integrations.ai ? 'configured' : 'draft')}</div><div class="panel-body"><p class="help-text" style="margin-bottom:18px">Kết nối OpenAI API bằng khóa của bạn. Chọn model có quyền truy cập. Tối đa 50 yêu cầu/ngày ở bản localhost. Nội dung hội thoại được chọn và tri thức sẽ được gửi đến nhà cung cấp khi bạn bấm tạo gợi ý; AI không tự gửi tin.</p>${btn('Cấu hình AI', 'ai-config', 'spark', 'primary')}</div></section><section class="panel"><div class="panel-head"><h2>Giao Hàng Nhanh</h2>${badge(S.integrations.ghn ? 'configured' : 'draft')}</div><div class="panel-body"><p class="help-text" style="margin-bottom:18px">Dùng GHN token và Shop ID để báo phí/tạo vận đơn thật. Cần mã địa bàn của GHN. Bản này theo dõi trạng thái bằng cập nhật có xác nhận của nhân viên; chưa tự đồng bộ tracking và quyết toán.</p>${btn('Cấu hình GHN', 'shipping-config', 'truck', 'primary')}</div></section></div>`;
  if (filter === 'data') html = `<div class="settings-grid"><section class="panel"><div class="panel-head"><h2>Sao lưu và xuất dữ liệu</h2></div><div class="panel-body stack"><p class="help-text">Dữ liệu lưu trong SQLite ở thư mục data. Sao lưu database được tạo khi hệ thống đang chạy. Giữ cả thư mục uploads và encryption.key khi chuyển máy.</p>${btn('Tạo bản sao database', 'backup', 'download', 'primary')}${btn('Xuất dữ liệu JSON', 'export', 'download')}<p class="help-text">JSON không chứa token, mật khẩu hay session; không thay thế bản sao database đầy đủ.</p></div></section><section class="panel"><div class="panel-head"><h2>Nhật ký hoạt động</h2></div><div class="panel-body stack"><p class="help-text">Theo dõi việc chỉnh dữ liệu, xuất bản, trả lời, xác nhận đơn và cấu hình tích hợp.</p>${btn('Xem nhật ký', 'audit', 'checklist')}</div></section></div>`;
  return title('Cài đặt', '', filter === 'all' ? btn('Thêm kênh', 'new-connection', 'plus', 'primary') : '') + `<div class="toolbar">${settingsTabs}</div>` + html;
}

function modal(name, body, footer = '', wide = false) { $('#modal-root').innerHTML = `<div class="modal-backdrop"><section class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><h2 id="modal-title">${name}</h2><button class="icon-btn" data-action="close-modal" aria-label="Đóng">${icon('close')}</button></header><div class="modal-body">${body}</div>${footer ? `<footer class="modal-footer">${footer}</footer>` : ''}</section></div>`; document.body.style.overflow = 'hidden'; setTimeout(() => $('.modal input:not([type=hidden]),.modal textarea,.modal button')?.focus(), 50); }
const connectionChecks=new Map(),connectionAttemptErrors=new Map();
const connectionPlatform=c=>S.providers[c.provider]?.label||c.provider;
const connectionCheckLabels={'test-connection':'Kiểm tra kết nối','check-social-health':'Kiểm tra API từng chức năng','sync-channel':'Đồng bộ ngay'};
const readOnlySyncDescription='Chỉ đọc dữ liệu từ kênh về hệ thống.';
const zaloReadSyncButton=id=>`<button type="button" class="btn small" data-action="sync-zalo" data-id="${e(id)}" title="${readOnlySyncDescription}">${icon('refresh',16)} Đồng bộ ngay</button>`;
const connectionActionEndpoint={'test-connection':'test','check-social-health':'health','sync-channel':'sync'};
const channelCard=id=>document.querySelector(`.channel-card[data-id="${CSS.escape(id)}"]`);

function connectionCheckButton(c,action){
  const current=connectionChecks.get(c.id),running=current===action;
  return `<button type="button" class="btn small" data-action="${action}" data-id="${e(c.id)}" ${action==='sync-channel'?`title="${readOnlySyncDescription}"`:''} ${current?'disabled':''} aria-busy="${running}">${running?(action==='sync-channel'?'Đang đồng bộ…':'Đang kiểm tra…'):connectionCheckLabels[action]}</button>`;
}

function paintConnectionCheckButtons(id){
  const current=connectionChecks.get(id);
  for(const button of document.querySelectorAll(`button[data-id="${CSS.escape(id)}"][aria-busy]`)){
    const action=button.dataset.action,running=current===action;
    if(!Object.hasOwn(connectionCheckLabels,action))continue;
    button.disabled=!!current;
    button.setAttribute('aria-busy',running);
    button.textContent=running?(action==='sync-channel'?'Đang đồng bộ…':'Đang kiểm tra…'):connectionCheckLabels[action];
  }
}

function openChannelDetails(id,expanded=false){
  const c=find('connections',id),content=channelCard(id)?.querySelector('template.channel-detail-template');
  if(!c||!content)return;
  modal(e(connectionIdentity(c,connectionPlatform(c)).label),connectionHealthSummary(c)+content.innerHTML,btn('Đóng','close-modal'));
  const dialog=$('#modal-root [role=dialog]');
  dialog.dataset.channelId=id;
  if(expanded)dialog.querySelector('details.social-health').open=true;
}

async function runConnectionCheck(id,action){
  const c=find('connections',id);
  if(!c||connectionChecks.has(id))return;
  const name=connectionIdentity(c,connectionPlatform(c)).label;
  const capabilityCheck=action==='check-social-health',sync=action==='sync-channel',userId=S.user.id;
  connectionChecks.set(id,action);
  paintConnectionCheckButtons(id);
  let message,failed=false;
  try{
    const result=await api(`/connections/${encodeURIComponent(id)}/${connectionActionEndpoint[action]}`,{method:'POST',body:{},signal:AbortSignal.timeout(sync?120000:60000)});
    const issue=result.checks?.find(check=>check.status==='error'&&check.severity!=='warning');
    const warning=result.checks?.find(check=>check.severity==='warning');
    failed=!!issue||['error','warning','superseded'].includes(result.status);
    message=issue?.message||warning?.message||result.message||'Đã kiểm tra các chức năng API.';
    const current=find('connections',id);
    if(S?.user?.id===userId&&current&&current.authSessionAt===c.authSessionAt&&current.status!=='disconnected'){
      if(capabilityCheck){current.health=result;connectionAttemptErrors.delete(id);}
      if(result.connectionCheck)current.connectionCheck=result.connectionCheck;
      if(sync&&result.syncStatus)current.syncStatus=result.syncStatus;
    }
  }catch(error){
    failed=true;
    message=error.name==='TimeoutError'?'Yêu cầu đã hết thời gian chờ. Hãy thử lại.':connectionErrorMessage(c.provider,error);
    if(capabilityCheck&&S?.user?.id===userId)connectionAttemptErrors.set(id,{message,checkedAt:new Date().toISOString(),authSessionAt:c.authSessionAt});
  }finally{
    connectionChecks.delete(id);
    paintConnectionCheckButtons(id);
  }
  const updateChannel=()=>{
    const dialog=$('#modal-root [role=dialog]');
    if(dialog?.dataset.channelId===id){
      const expanded=capabilityCheck||dialog.querySelector('details.social-health')?.open;
      const body=dialog.querySelector('.modal-body'),top=body.scrollTop,active=document.activeElement?.dataset.action;
      openChannelDetails(id,expanded);
      const updated=$('#modal-root [role=dialog]');
      updated.querySelector('.modal-body').scrollTop=top;
      if(active)updated.querySelector(`button[data-action="${CSS.escape(active)}"]`)?.focus({preventScroll:true});
    }
  };
  if(route==='settings'&&S?.user?.id===userId){render();updateChannel();}
  $('#toast-root .connection-check-toast')?.remove();
  toast(`${name} · ${message||'Đã kiểm tra kết nối.'}`,failed);
  $('#toast-root').lastElementChild?.classList.add('connection-check-toast');
  void refresh().then(updateChannel).catch(()=>{});
}

function closeModal() { publishingDetailSequence++; if ($('.upload-progress')) { toast('Đợi tải media xong trước khi đóng.', true); return; } $('#modal-root').innerHTML = ''; document.body.style.overflow = ''; modalKind = ''; modalRecord = null; }
const formFooter = (text = 'Lưu thay đổi', form = 'record-form') => `${btn('Hủy', 'close-modal')}<button class="btn primary" type="submit" form="${form}">${icon('check', 16)}${text}</button>`;
function recordModal(kind, id, defaults = {}) {
  modalKind = kind; modalRecord = id ? find(kind, id) : null; const r = modalRecord || defaults; let fields = '', name = '';
  if (kind === 'customers') { name = r.id ? 'Chỉnh sửa khách hàng' : 'Khách hàng mới'; fields = `<div class="form-grid">${field('Tên khách hàng *', 'name', r.name, 'text', 'required')}${field('Số điện thoại', 'phone', r.phone, 'tel')}${field('Email', 'email', r.email, 'email')}${field('Nhãn (cách nhau bằng dấu phẩy)', 'tags', (r.tags || []).join(', '))}<div class="span-2 field">${field('Địa chỉ nhận hàng', 'address', r.address)}</div></div>${select('Giai đoạn', 'stage', [['new', 'Khách mới'], ['consulting', 'Đang tư vấn'], ['quoted', 'Đã báo giá'], ['won', 'Đã mua'], ['lost', 'Chưa thành công']], r.stage || 'new')}${area('Ghi chú', 'note', r.note)}<label class="check-label"><input name="consent" type="checkbox" ${r.consent ? 'checked' : ''}>Đã có sự đồng ý nhận thông tin tiếp thị</label><p class="help-text">Chỉ đánh dấu khi bạn đã có bằng chứng đồng ý của khách. Quyền nhắn tin còn phụ thuộc quy định của từng kênh.</p>`; }
  if (kind === 'products') { name = r.id ? 'Chỉnh sửa sản phẩm' : 'Sản phẩm mới'; fields = `<div class="form-grid">${field('Tên sản phẩm *', 'name', r.name, 'text', 'required')}${field('SKU *', 'sku', r.sku, 'text', 'required')}${field('Giá bán (₫)', 'price', r.price || 0, 'number', 'min="0" required')}${field('Giá vốn (₫)', 'cost', r.cost || 0, 'number', 'min="0"')}${field('Tồn thực tế', 'stock', r.stock || 0, 'number', `min="${r.reserved || 0}" required`)}${field('Khối lượng (gram)', 'weight', r.weight || 500, 'number', 'min="1"')}${select('Loại sản phẩm', 'productType', [['physical', 'Hàng vật lý'], ['service', 'Dịch vụ'], ['course', 'Khóa học']], r.productType || 'physical')}${field('Nhóm sản phẩm', 'category', r.category)}${select('Màu minh họa', 'color', [['sage', 'Xanh lá'], ['sand', 'Cát'], ['lilac', 'Tím'], ['peach', 'Đào']], r.color || 'sage')}</div>${area('Mô tả / thông tin để tư vấn', 'description', r.description)}${r.id ? field('Lý do điều chỉnh tồn', 'reason', 'Kiểm kê thủ công') : ''}<label class="check-label"><input name="active" type="checkbox" ${r.active !== false ? 'checked' : ''}>Đang bán</label><p class="help-text">Đang giữ cho đơn: ${r.reserved || 0}. Tồn thực tế không được nhỏ hơn lượng đang giữ.</p>`; }
  if (kind === 'campaigns') { name = r.id ? 'Chỉnh sửa chiến dịch' : 'Chiến dịch mới'; fields = field('Tên chiến dịch *', 'name', r.name, 'text', 'required') + area('Mục tiêu / mô tả', 'description', r.description) + field('Ngân sách (₫)', 'budget', r.budget || 0, 'number', 'min="0"') + select('Trạng thái', 'status', [['active', 'Đang chạy'], ['paused', 'Tạm dừng']], r.status || 'active'); }
  if (kind === 'templates') { name = 'Mẫu trả lời'; fields = field('Tên mẫu *', 'name', r.name, 'text', 'required') + area('Nội dung *', 'text', r.text, 'required') + '<p class="help-text">Dùng {{name}} để chèn tên khách. Mẫu chỉ được đưa vào ô soạn, bạn kiểm tra rồi gửi.</p>'; }
  if (kind === 'knowledge') { name = 'Tri thức thương hiệu'; fields = field('Tiêu đề *', 'title', r.title, 'text', 'required') + area('Nội dung đã xác minh *', 'body', r.body, 'required style="min-height:220px"'); }
  if (kind === 'workflows') { name = r.id ? 'Chỉnh sửa quy tắc' : 'Quy tắc tự động mới'; fields = field('Tên quy tắc *', 'name', r.name, 'text', 'required') + select('Khi có sự kiện', 'trigger', [['message_received', 'Tin nhắn mới'], ['shipping_failed', 'Giao hàng thất bại']], r.trigger || 'message_received') + field('Từ khóa (để trống = mọi sự kiện)', 'keyword', r.keyword) + select('Hành động', 'action', [['tag', 'Gắn nhãn hội thoại'], ['notify', 'Tạo thông báo'], ['task', 'Tạo nhiệm vụ']], r.action || 'tag') + field('Nội dung / tên nhãn *', 'value', r.value, 'text', 'required') + `<label class="check-label"><input type="checkbox" name="enabled" ${r.enabled !== false ? 'checked' : ''}>Bật quy tắc</label>`; }
  if (kind === 'tasks') { name = 'Nhiệm vụ mới'; fields = field('Tên nhiệm vụ *', 'name', r.name, 'text', 'required') + area('Mô tả', 'description', r.description) + field('Hạn xử lý', 'dueAt', r.dueAt ? localDate(r.dueAt) : '', 'datetime-local') + select('Trạng thái', 'status', [['open', 'Cần làm'], ['done', 'Hoàn tất']], r.status || 'open'); }
  if (kind === 'connections') { name = r.id ? 'Cấu hình kênh' : 'Thêm kênh kết nối'; fields = field('Tên hiển thị *', 'name', r.name, 'text', 'required') + select('Nền tảng', 'provider', [...Object.entries(S.providers).map(([k, v]) => [k, v.label]), ['google_drive', 'Google Drive']], r.provider || 'facebook') + select('Chế độ', 'mode', [['assisted', 'Hỗ trợ đăng — nhắc giờ và mở ứng dụng'], ['api', 'API — gửi thực tế bằng token']], (r.mode==='assisted'?'assisted':'api')) + `<div class="notice" id="provider-hint">${e(S.providers[r.provider || 'facebook'].hint)}${(r.provider || 'facebook') === 'zalo_personal' ? ` <a href="#" data-action="toggle-zalo-guide" style="color:var(--primary);text-decoration:none;margin-left:4px" title="Xem hướng dẫn chi tiết">${icon("help", 15)}</a>` : ''}</div><div id="zalo-guide-content" style="display:none;background:var(--surface-sunken);padding:12px;border-radius:8px;margin-bottom:15px;font-size:13px"><p style="margin:0 0 8px 0;font-weight:600">Cách lấy Cookie Zalo Web:</p><ol style="margin:0;padding-left:20px;line-height:1.5"><li>Mở tab mới, vào <strong>chat.zalo.me</strong> và đăng nhập.</li><li>Bấm <strong>F12</strong> mở DevTools &gt; chọn tab <strong>Network</strong>.</li><li>Bấm <strong>F5</strong> tải lại trang.</li><li>Bấm vào một request bất kỳ (ví dụ: <code>sticker_detail</code>, <code>poll</code>...).</li><li>Bên phải chọn tab <strong>Headers</strong> &gt; <strong>Request Headers</strong>.</li><li>Tìm dòng <strong>cookie:</strong>, chuột phải vào giá trị dài ngoằng đó chọn <strong>Copy value</strong> rồi dán vào ô Token bên dưới.</li></ol></div><div class="api-fields ${r.mode === 'assisted' ? 'hidden' : ''}">${field('Tài khoản cần kết nối (handle hoặc ID)', 'expectedAccount', r.expectedAccount || '')}${field('Liên kết hồ sơ', 'profileUrl', r.profileUrl || '', 'url')}${field('Account / Page / Blog ID', 'accountId', r.accountId)}${field('Phiên bản Graph API (Meta)', 'apiVersion', r.apiVersion || '')}${field('Access token / API key (trống = giữ nguyên)', 'token', '', 'password', 'autocomplete="new-password"')}${field('Facebook App Secret (xác minh webhook)', 'appSecret', '', 'password', 'autocomplete="new-password"')}${field('Webhook Verify Token', 'verifyToken', '', 'password', 'autocomplete="new-password"')}<p class="help-text">Thông tin xác thực được mã hóa trên máy chủ. Bluesky dùng mật khẩu ứng dụng; các kênh có OAuth dùng nút Kết nối trên thẻ kênh. ${r.id ? `Webhook: <span class="mono">/api/webhooks/${e(r.id)}</span>` : ''}</p></div>`; }
  modal(name, `<form id="record-form"><div class="form-error"></div>${fields}</form>`, formFooter());
}
function newContentModal(c={}){
 modalKind='contents';modalRecord=c.id?c:null;draftAssets=[...(c.assets||[])];
 const channels=newComposerChannels(S.connections,S.providers);
 modal(c.id?'Biên tập nội dung':'Tạo bài viết',`<form id="content-form" class="publish-composer new-composer" data-simple-composer="true"><div class="form-error"></div><input type="hidden" name="type" value="text"><input type="hidden" name="visibility" value="public"><input type="hidden" name="campaignId" value=""><div class="publish-layout"><section class="publish-editor">
 <details class="composer-channel-picker"><summary><span id="composer-channel-label">Chọn nền tảng · Chưa chọn</span>${icon('down',16)}</summary><div class="composer-channel-options"><label><input type="checkbox" data-composer-all>Tất cả</label>${channels.map(ch=>`<label><input type="checkbox" name="channels" value="${e(ch.id)}" ${(c.channels||[]).includes(ch.id)?'checked':''}>${social(ch.provider)}<span>${e(connectionName(ch))}</span></label>`).join('')||'<p class="help-text">Chưa có kênh xuất bản đang hoạt động.</p>'}</div></details>
 <div class="publish-section">${field('Tiêu đề','title',c.title||'','text','required placeholder="Nhập tiêu đề…"')}<div id="title-count" class="composer-character-count" role="status">0 ký tự</div>${area('Nội dung bài viết','caption',c.caption||'','placeholder="Bạn muốn chia sẻ điều gì?" style="min-height:170px"')}<div id="char-count" class="composer-character-count" role="status">0 ký tự</div>
 <div class="composer-media-actions"><button type="button" class="composer-media-icon" data-action="composer-library" aria-label="Thư viện ảnh và video" title="Thư viện ảnh và video" aria-expanded="false">${icon('image',21)}</button><button type="button" class="composer-media-icon" data-action="composer-pc" aria-label="Tải ảnh và video từ PC" title="Tải ảnh và video từ PC">${icon('upload',21)}</button><input id="content-upload" type="file" class="hidden" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" multiple><span class="help-text" id="composer-format-label">Văn bản</span></div>
 <div id="composer-library" class="composer-library" hidden><div class="media-pick-grid">${S.assets.filter(a=>a.active!==false&&['image','video'].includes(a.type)&&(a.scopes||['post']).includes('post')).slice(0,60).map(a=>`<button type="button" class="media-pick" data-action="toggle-content-asset" data-id="${e(a.id)}" aria-label="Chọn ${e(a.name)}">${mediaCover(a)}<span>${e(a.name)}</span></button>`).join('')||'<p class="help-text">Thư viện chưa có ảnh hoặc video.</p>'}</div></div><div id="upload-list" class="upload-list">${assetPreviews()}</div>${c.sourceCopyId&&!c.copyReady?'<p class="help-text">Media nguồn sẽ được chuẩn bị khi đăng. Ảnh xem trước không thay thế tệp đính kèm.</p>':''}<div id="publish-format-hints" class="help-text" role="status"></div></div>
 ${autoCommentFields(c.autoComment)}<div class="publish-schedule-panel hidden">${field('Thời gian đăng (Việt Nam, GMT+7)','scheduleAt','','datetime-local')}<p class="help-text">Chọn thời gian cách hiện tại ít nhất 10 phút.</p></div>
 <div class="publish-actions"><button class="btn" type="submit" name="intent" value="draft">${c.id?'Lưu thay đổi':'Lưu nháp'}</button><div class="row wrap"><button id="publish-schedule" class="btn" type="button" data-action="composer-schedule" name="intent" value="schedule">${icon('calendar',16)}Lên lịch</button><button id="publish-primary" class="btn primary" type="submit" name="intent" value="now">${icon('send',16)}Đăng ngay</button></div></div></section>
 <aside class="publish-preview-pane"><div class="compose-preview publish-phone"><div class="row" style="padding:13px">${avatar(S.settings.name)}<strong class="small">${e(S.settings.name)}</strong></div><div id="preview-media">${draftAssets.length?composerCover({assets:draftAssets}):c.id?thumb(c):''}</div><div class="preview-text" id="preview-caption">${e(c.caption||'')}</div></div></aside></div></form>`,'',true);
 updateComposerHints();
}
function updateNewComposer(form){
 const channels=[...form.querySelectorAll('[name=channels]:checked')].map(input=>find('connections',input.value)),assets=S.assets.filter(a=>draftAssets.includes(a.id)),type=draftAssets.length?inferredPostType(draftAssets,S.assets):(modalRecord?.sourceCopyId&&!modalRecord.copyReady?composerType(modalRecord,S.assets):modalRecord?.mediaUrl?modalRecord.type:inferredPostType(draftAssets,S.assets));form.elements.namedItem('type').value=type;
 const warnings=newComposerWarnings({title:form.elements.namedItem('title').value,caption:form.elements.namedItem('caption').value,type,assets},channels,S.providers);
 for(const [name,id]of [['title','title-count'],['caption','char-count']]){const el=form.querySelector('#'+id),issues=warnings.filter(i=>i.field===name);el.textContent=Array.from(form.elements.namedItem(name).value).length+' ký tự'+(issues.length?' · '+issues.map(i=>i.channel+': '+i.message).join(' '):'');el.classList.toggle('over-limit',issues.length>0);}
 const all=form.querySelector('[data-composer-all]'),count=form.querySelectorAll('[name=channels]').length;all.checked=count>0&&channels.length===count;all.indeterminate=channels.length>0&&channels.length<count;
 form.querySelector('#composer-channel-label').textContent='Nền tảng · '+(all.checked?'Tất cả':channels.length===1?connectionName(channels[0]):channels.length?channels.length+' kênh':'Chưa chọn');
 form.querySelector('#composer-format-label').textContent=({text:'Văn bản',image:'Ảnh',video:'Video'})[type];form.querySelector('#publish-format-hints').textContent=warnings.filter(i=>i.field==='type').map(i=>i.channel+': '+i.message).join(' ');
}
let publishingDetailSequence=0;
async function loadPublishingDetail(kind,id){
 const sequence=++publishingDetailSequence;
 if(!S.publishingCompact)return true;
 const {user,scopeRevision}=S,currentRoute=route;
 const data=await api('/'+kind+'/'+encodeURIComponent(id)+'/detail');
 if(sequence!==publishingDetailSequence||route!==currentRoute||S?.user?.csrf!==user.csrf||S.scopeRevision!==scopeRevision)return false;
 for(const key of ['contents','publications','assets']){
  const current=new Map(S[key].map(row=>[row.id,row]));
  for(const row of data[key]){
   const summary=current.get(row.id);
   current.set(row.id,{...summary,...row});
  }
  S[key]=[...current.values()];
 }
 return true;
}
async function contentModal(id) {
  if(!id){publishingDetailSequence++;newContentModal();return;}
  if(!await loadPublishingDetail('contents',id))return;
 const editable=find('contents',id);if(editable&&['draft','failed'].includes(contentStatus(editable))){newContentModal(editable);return;}
  modalKind = 'contents'; modalRecord = id ? find('contents', id) : null; const c = modalRecord || {}; draftAssets = [...(c.assets || [])];
  const channels = S.connections.filter(ch => ch.status === 'connected' && S.providers[ch.provider]?.publish);
  const composeType=composerType(c,S.assets);
  const scheduled = !!c.id && S.publications.some(p => p.contentId === c.id && p.status === 'scheduled');
  const published = !!c.id && S.publications.some(p => p.contentId === c.id && p.status === 'published' && p.mode === 'api' && S.providers[find('connections', p.connectionId)?.provider]?.update);
  modal(c.id ? 'Biên tập nội dung' : 'Tạo bài viết', `<form id="content-form" class="publish-composer" data-publish-mode="${scheduled ? 'schedule' : 'now'}" data-published="${published}"><div class="form-error"></div>${c.copyRetryWarning?`<p class="notice" role="alert">${e(c.copyRetryWarning)}</p>`:''}<div class="publish-layout"><section class="publish-editor"><div class="publish-intro"><div><span class="publish-eyebrow">ĐĂNG BÀI ĐA KÊNH</span><h3>${c.id ? 'Chỉnh sửa bài viết' : 'Tạo bài viết mới'}</h3></div></div>
 <div class="publish-mode-switch" role="group" aria-label="Cách xuất bản"><button type="button" class="publish-mode ${!scheduled ? 'active' : ''}" data-action="publish-mode" data-mode="now">${icon('send', 16)}<span><strong>Đăng ngay</strong><small>Đưa vào hàng đợi ngay</small></span></button><button type="button" class="publish-mode ${scheduled ? 'active' : ''}" data-action="publish-mode" data-mode="schedule">${icon('calendar', 16)}<span><strong>Lên lịch đăng</strong><small>Chọn ngày và giờ</small></span></button></div>
 <div class="publish-section"><div class="publish-section-head between"><div class="row" style="align-items:flex-start"><span class="publish-step">1</span><div><h4>Chọn kênh đăng</h4></div></div>${channels.length ? `<div class="publish-channel-tools"><button type="button" data-action="select-all-channels">Chọn tất cả</button><span>·</span><button type="button" data-action="clear-all-channels">Bỏ chọn</button></div>` : ''}</div><div class="publish-channels">${channels.map(ch => `<label class="publish-channel"><input type="checkbox" name="channels" value="${ch.id}" ${(c.channels || []).includes(ch.id) ? 'checked' : ''}><span class="publish-channel-icon">${social(ch.provider)}</span><span><strong>${e(connectionName(ch))}</strong><small>${e(S.providers[ch.provider]?.label || ch.provider)} · ${(S.providers[ch.provider]?.formats || []).map(x => ({ text: 'chữ', image: 'ảnh', video: 'video', audio: 'âm thanh' }[x] || x)).join(', ')}</small></span><i>${icon('check', 13)}</i></label>`).join('') || '<div class="publish-empty">Chưa có kênh xuất bản nào được kết nối. Bạn vẫn có thể lưu bản nháp.</div>'}</div></div>
 <div class="publish-section"><div class="publish-section-head"><span class="publish-step">2</span><div><h4>Nội dung bài viết</h4><p>Thêm thông điệp và media cho bài đăng.</p></div></div>${field('Tên nội dung *', 'title', c.title, 'text', 'required placeholder="Nhập tên để dễ quản lý…"')}${area('Caption / nội dung bài *', 'caption', c.caption, 'required placeholder="Bạn muốn chia sẻ điều gì?" style="min-height:170px"')}<div class="publish-caption-tools"><button type="button" class="btn small soft" data-action="ai-content">${icon('spark', 14)}Hỗ trợ viết với AI</button><span class="muted small" id="char-count">${(c.caption || '').length} ký tự</span></div>
 ${published ? `<div class="notice">${icon('spark', 16)}<span>Blogger và DEV.to cập nhật nội dung/media trên bài cũ. Facebook chỉ cập nhật phần chữ; YouTube cập nhật tiêu đề và mô tả.</span></div>` : ''}
 <label class="publish-dropzone" for="content-upload">${icon('upload', 22)}<span><strong>Thêm ảnh, video hoặc âm thanh</strong><small>JPG, PNG, WebP, MP4, WebM, MOV, MP3, WAV, OGG, M4A · tối đa 500 MB</small></span><input id="content-upload" type="file" class="hidden" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/mp4" multiple></label><div id="upload-list" class="upload-list">${assetPreviews()}</div>${S.assets.length ? `<details class="media-library-picker"><summary>${icon('image', 14)} Chọn từ thư viện media</summary><div class="media-pick-grid">${S.assets.filter(a => a.active !== false && (a.scopes || ['post']).includes('post')).slice(0, 30).map(a => `<button type="button" class="media-pick ${draftAssets.includes(a.id) ? 'selected' : ''}" data-action="toggle-content-asset" data-id="${a.id}">${a.type === 'video' ? mediaCover(a) : a.type === 'audio' ? `<span class="media-audio">♪</span>` : `<img src="${e(a.url)}" alt="${e(a.name)}">`}<span>${e(a.name)}</span><i>${icon('check', 12)}</i></button>`).join('')}</div></details>` : ''}</div>
 ${autoCommentFields(c.autoComment)}<div class="publish-section"><div class="publish-section-head"><span class="publish-step">3</span><div><h4>Thiết lập bài đăng</h4><p>Định dạng phải nằm trong danh sách hỗ trợ hiển thị dưới từng kênh.</p></div></div><div id="publish-format-hints" class="help-text" role="status"></div><div class="form-grid">${select('Định dạng', 'type', [['text', 'Văn bản / bài viết'], ['image', 'Ảnh'], ['video', 'Video'], ['audio', 'Âm thanh']], composeType)}${select('Chiến dịch', 'campaignId', [['', 'Không thuộc chiến dịch'], ...S.campaigns.map(x => [x.id, x.name])], c.campaignId || '')}${select('Quyền hiển thị', 'visibility', [['public', 'Công khai'], ['unlisted', 'Không công khai (nếu hỗ trợ)'], ['private', 'Riêng tư (nếu hỗ trợ)']], c.visibility || 'public')}</div><div class="publish-schedule-panel ${scheduled ? '' : 'hidden'}">${field('Thời gian đăng (Việt Nam, GMT+7)', 'scheduleAt', localDate(c.scheduleAt), 'datetime-local')}<div class="schedule-presets"><button type="button" data-action="schedule-preset" data-offset="0" data-time="20:00">Hôm nay 20:00</button><button type="button" data-action="schedule-preset" data-offset="1" data-time="08:00">Ngày mai 08:00</button><button type="button" data-action="schedule-preset" data-offset="1" data-time="20:00">Ngày mai 20:00</button></div></div>
 <details><summary>Tuỳ chỉnh nâng cao</summary><div class="publish-details">${field('URL HTTPS của media (dành cho API)', 'mediaUrl', c.mediaUrl, 'url', 'placeholder="https://…"')}${select('Sản phẩm gắn với nội dung', 'productId', [['', 'Không gắn'], ...S.products.filter(p => p.active !== false).map(p => [p.id, p.name])], c.productId || '')}</div></details><details><summary>Phiên bản riêng theo kênh</summary>${channels.map(ch => `<div class="variant-box"><label class="small">${e(connectionName(ch))}</label>${select('Định dạng riêng — '+connectionName(ch),'variant_type_'+ch.id,[['','Dùng định dạng chung'],...(S.providers[ch.provider]?.formats||[]).map(type=>[type,formatLabels[type]||type])],c.variants?.[ch.id]?.type||'')}<textarea class="input" name="variant_${ch.id}" placeholder="Để trống để dùng caption chung">${e(c.variants?.[ch.id]?.caption || '')}</textarea></div>`).join('')}</details></div>
 <div class="publish-actions"><div class="row">${c.id ? btn('Lịch sử', 'content-jobs', 'clock', '', c.id) : ''}${c.id ? btn('Nhân bản', 'duplicate-content', 'copy', '', c.id) : ''}</div><div class="row"><button class="btn" type="submit" name="intent" value="draft">${c.id ? 'Lưu thay đổi' : 'Lưu nháp'}</button><button id="publish-primary" class="btn primary" type="submit" name="intent" value="${scheduled ? 'schedule' : published ? 'update' : 'now'}">${icon(scheduled ? 'calendar' : published ? 'edit' : 'send', 16)}<span>${scheduled ? 'Cập nhật lịch đăng' : published ? 'Cập nhật bài viết' : 'Đăng bài ngay'}</span></button></div></div></section>
 <aside class="publish-preview-pane"><div class="publish-preview-head"><div><span class="publish-eyebrow">XEM TRƯỚC</span><h3>Bài viết của bạn</h3></div></div><div class="compose-preview publish-phone"><div class="row" style="padding:13px">${avatar(S.settings.name)}<div><strong class="small">${e(S.settings.name)}</strong><div class="muted" style="font-size:10px">Vừa xong · Công khai</div></div></div><div id="preview-media">${composerCover(c)}</div><div class="preview-text" id="preview-caption">${e(c.caption || 'Nội dung của bạn sẽ xuất hiện ở đây…')}</div><div class="row publish-reactions">${icon('heart', 17)}${icon('inbox', 17)}${icon('send', 17)}</div></div></aside></div></form>`, '', true);
  updateComposerHints();
}
function updateComposerHints(){const form=$('#content-form'),box=$('#publish-format-hints');if(!form||!box)return;if(form.dataset.simpleComposer){updateNewComposer(form);return;}const rows=[...form.querySelectorAll('[name=channels]:checked')].map(input=>{const ch=find('connections',input.value),type=form.elements.namedItem('variant_type_'+input.value)?.value||form.elements.type.value,hint=formatHint(ch?.provider,type);return hint?'<p>'+e(connectionName(ch))+': '+e(hint)+'</p>':'';});box.innerHTML=rows.join('');}
document.addEventListener('change',event=>{if(event.target.matches('[data-composer-all]'))event.target.closest('form').querySelectorAll('[name=channels]').forEach(input=>input.checked=event.target.checked);if(event.target.closest('#content-form'))updateComposerHints();});
document.addEventListener('click',event=>{const form=event.target.closest('[data-simple-composer]');if(form&&event.target.closest('button[type=submit]'))form.elements.scheduleAt.required=event.target.closest('button[type=submit]').value==='schedule'&&!form.querySelector('.publish-schedule-panel').classList.contains('hidden');},true);
function assetPreviews() { return draftAssets.map(id => { const a = find('assets', id); return a ? `<div class="upload-item">${a.type === 'video' ? mediaPreview(a) : a.type === 'audio' ? `<audio src="${e(a.url)}" controls preload="metadata"></audio>` : `<img src="${e(a.url)}" alt="${e(a.name)}">`}<button type="button" data-action="remove-asset" data-id="${id}" aria-label="Bỏ media">×</button></div>` : ''; }).join(''); }
// Publishing only sends the media whose type matches the selected "Định dạng" (schedule() in domain.mjs);
// without this sync, attaching a video while the format is still image/text silently drops it on publish.
function syncContentType(asset) { const typeSelect = $('#content-form [name=type]'); if (typeSelect && asset && ['video', 'image', 'audio'].includes(asset.type) && typeSelect.value !== asset.type) typeSelect.value = asset.type;updateComposerHints(); }
function orderModal(customerId) {
  modalKind = 'order'; modalRecord = null; orderItems = []; const c = find('customers', customerId); modal('Tạo đơn hàng', `<form id="order-form"><div class="form-error"></div><div class="detail-grid"><section class="commerce-card"><h3>Khách hàng và người nhận</h3>${select('Khách hàng *', 'customerId', [['', 'Chọn khách hàng'], ...S.customers.filter(c => !c.mergedInto).map(c => [c.id, c.name + ' · ' + (c.phone || '')])], customerId || '', 'required')}${field('Số điện thoại nhận hàng *', 'phone', c?.phone, 'tel', 'required')}${area('Địa chỉ nhận hàng (bắt buộc khi mua hàng vật lý)', 'address', c?.address)}${field('Nguồn đơn', 'source', route === 'inbox' ? 'Hội thoại' : 'Trực tiếp')}${area('Ghi chú', 'note', '')}</section><section class="commerce-card"><h3>Sản phẩm và giá trị đơn</h3>${field('Tìm tên, SKU hoặc mã vạch','productSearch','','search','data-commerce-product-search')}${select('Thêm sản phẩm', 'productSelector', [['', 'Chọn sản phẩm'], ...S.products.filter(p => p.active !== false).map(p => [p.id, `${p.name} · còn ${p.stock - p.reserved} · ${money(p.price)}`])], '')}
 <div id="order-items"></div><div class="form-grid">${field('Giảm giá (₫)', 'discount', 0, 'number', 'min="0"')}${field('Phí ship khách trả (₫)', 'shippingFee', 0, 'number', 'min="0"')}</div><label class="check-label"><input type="checkbox" name="freeShipping" checked>Miễn phí giao hàng (shop trả cước)</label><label class="check-label"><input type="checkbox" name="bankTransfer">Chuyển khoản (không thu COD)</label>${field('Số tiền chuyển khoản (₫)', 'transferAmount', 0, 'number', 'min="0"')}<div class="order-totals" id="order-totals"></div><p class="help-text" style="margin-top:12px">Lưu nháp chưa giữ tồn. Xác nhận đơn để giữ hàng; tạo vận đơn ở bước tiếp theo.</p></section></div></form>`, formFooter('Lưu đơn nháp', 'order-form'), true);
  renderOrderItems();

}
function renderOrderItems() { const el = $('#order-items'); if (!el) return; el.innerHTML = orderItems.length ? `<div class="order-items">${orderItems.map(i => { const p = find('products', i.productId); return `<div class="order-item"><div><strong>${e(p.name)}</strong><div class="muted">${money(p.price)}</div></div><input class="item-quantity" type="number" min="1" max="10000" value="${i.quantity}" data-id="${p.id}" aria-label="Số lượng ${e(p.name)}"><strong>${money(i.quantity * p.price)}</strong><button type="button" class="icon-btn" data-action="remove-order-item" data-id="${p.id}" aria-label="Bỏ sản phẩm">${icon('close', 15)}</button></div>`; }).join('')}</div>` : '<p class="help-text" style="padding:15px 0">Chọn ít nhất một sản phẩm để tạo đơn.</p>'; updateTotals(); }
function updateTotals() { const form = $('#order-form'); if (!form) return; const subtotal = orderItems.reduce((s, i) => s + find('products', i.productId).price * i.quantity, 0); form.shippingFee.disabled = form.freeShipping.checked; const total = subtotal - Number(form.discount.value || 0) + (form.freeShipping.checked ? 0 : Number(form.shippingFee.value || 0)); if (form.transferAmount.dataset.manual !== 'true') form.transferAmount.value = total; updateShippingTotals(form, subtotal, total, orderItems); $('#order-totals').innerHTML = `<div class="row between"><span>Tiền hàng</span><strong>${money(subtotal)}</strong></div><div class="row between"><span>Khách cần thanh toán</span><strong style="font-size:20px">${money(total)}</strong></div>`; }
function planOrderCTA(order){
 return order.total>0&&order.paid>=order.total&&order.status!=='cancelled'?'<button class="btn primary" data-plan="prepare" data-id="'+e(order.id)+'">Tạo / mở phác đồ</button>':'';
}
function orderDetail(id) { modalKind = 'order-detail'; modalRecord = find('orders', id); const o = modalRecord, c = find('customers', o.customerId); const shipments = S.shipments.filter(s => s.orderId === id); modal(`Đơn hàng ${e(o.code)}`, `<div class="row between wrap" style="margin-bottom:20px">${badge(o.status)}${badge(o.paymentStatus)}<span class="muted small">${date(o.createdAt)} · ${time(o.createdAt)}</span></div><div class="detail-grid"><div class="detail-list"><h3>${e(c?.name)}</h3><p class="small">${e(o.phone)}</p><p class="small muted">${e(o.address)}</p><p class="help-text">${e(o.note)}</p></div><div class="order-totals"><div class="row between"><span>Tổng tiền</span><strong>${money(o.total)}</strong></div><div class="row between"><span>Đã thu</span><strong>${money(o.paid)}</strong></div><div class="row between"><span>Còn phải thu</span><strong>${money(o.total - o.paid)}</strong></div></div></div><hr class="divider"><div class="table-wrap"><table><thead><tr><th>SẢN PHẨM</th><th>SỐ LƯỢNG</th><th>ĐƠN GIÁ</th><th>THÀNH TIỀN</th></tr></thead><tbody>${o.items.map(i => `<tr><td>${e(i.name)}<div class="muted">${e(i.sku)}</div></td><td>${i.quantity}</td><td>${money(i.price)}</td><td>${money(i.quantity * i.price)}</td></tr>`).join('')}</tbody></table></div><hr class="divider"><div class="row wrap">${planOrderCTA(o)}${o.status === 'draft' ? btn('Xác nhận & giữ hàng', 'confirm-order', 'check', 'primary', id) : ''}${o.status === 'confirmed' && o.requiresShipping !== false ? btn('Tạo vận đơn', 'new-shipment', 'truck', 'primary', id) : ''}${o.paid < o.total && o.status !== 'cancelled' ? btn('Ghi nhận tiền', 'payment', 'wallet', '', id) : ''}${o.paid > 0 ? btn('Hoàn tiền', 'refund', 'wallet', '', id) : ''}${['delivered', 'partially_returned', 'return_pending_check'].includes(o.status) ? btn('Nhận hàng hoàn', 'return-order', 'box', '', id) : ''}${['draft', 'confirmed'].includes(o.status) ? btn('Hủy đơn', 'cancel-order', 'close', 'danger', id) : ''}</div>${shipments.length ? `<h3 style="margin-top:23px">Vận chuyển</h3>${shipments.map(s => `<div class="scheduled-row"><span class="grow">${e(s.tracking || 'Chưa rõ kết quả')}</span>${badge(s.status)}${btn('Chi tiết', 'shipment-detail', 'right', 'small', s.id)}</div>`).join('')}` : ''}<h3 style="margin-top:23px">Lịch sử tiền</h3>${S.payments.filter(p => p.orderId === id).map(p => `<div class="audit-row row between"><span>${e(p.type)} · ${e(p.reference || '')}<br><small class="muted">${date(p.createdAt)} ${time(p.createdAt)}</small></span><strong>${money(p.amount)}</strong></div>`).join('') || '<p class="help-text">Chưa ghi nhận thanh toán.</p>'}`, '', true); }
function shipmentModal(orderId) { modalKind = 'shipment'; modalRecord = find('orders', orderId); modal('Tạo vận đơn', `<form id="shipment-form"><div class="form-error"></div><p class="help-text" style="margin-bottom:17px">Đơn ${e(modalRecord.code)} · COD dự kiến ${money(modalRecord.total - modalRecord.paid)}</p>${select('Cách tạo vận đơn', 'carrier', [['viettelpost_manual', 'ViettelPost — nhập vận đơn đã tạo tại hãng'], ['manual', 'Hãng khác — nhập vận đơn thực tế'], ['demo', 'Mô phỏng giao vận'], ['ghn', 'GHN — tạo vận đơn thật']], 'manual')}${field('Mã vận đơn (cho nhập thủ công)', 'tracking', '')}${field('Phí hãng thực tế / dự kiến (₫)', 'fee', 0, 'number', 'min="0"')}<div id="ghn-fields" class="hidden"><div class="notice">${icon('truck', 17)}Thao tác này tạo đơn thực tế trên GHN. Kiểm tra người nhận, COD và mã địa bàn trước khi gửi.</div>${field('Mã quận/huyện GHN *', 'toDistrict', '', 'number')}${field('Mã phường/xã GHN *', 'toWard', '')}${btn('Lấy báo phí GHN', 'quote-shipping', 'wallet', 'small')}</div><p class="help-text">Địa chỉ: ${e(modalRecord.address)}. Kích thước mặc định của bản này: 20 × 15 × 10 cm; cần kiểm tra phù hợp kiện hàng trước khi dùng GHN.</p></form>`, formFooter('Tạo vận đơn', 'shipment-form')); }
function shipmentDetail(id) {
  const s = find('shipments', id), o = find('orders', s.orderId); modalKind = 'shipment-detail'; modalRecord = s; const allowed = { pickup_pending: [['in_transit', 'Đã bàn giao hãng'], ['cancelled', 'Đã hủy vận đơn']], in_transit: [['delivered', 'Giao thành công'], ['delivery_failed', 'Giao thất bại'], ['returning', 'Đang hoàn về']], delivery_failed: [['in_transit', 'Giao lại'], ['returning', 'Hoàn về']], returning: [['returned', 'Đã nhận & kiểm hàng hoàn']], unknown: [['pickup_pending', 'Đã đối soát: có vận đơn'], ['cancelled', 'Đã xác minh: không có vận đơn']] };
  modal('Vận đơn ' + e(s.tracking || o.code), `<div class="row between" style="margin-bottom:17px">${badge(s.status)}${badge(s.carrier === 'demo' ? 'demo' : s.settlement)}</div><div class="detail-list"><div class="row"><span>Đơn hàng</span><strong>${e(o.code)}</strong></div><div class="row"><span>Thu hộ</span><strong>${money(s.cod)}</strong></div><div class="row"><span>Phí hãng</span><strong>${money(s.fee)}</strong></div><div class="row"><span>Net dự kiến</span><strong>${money(Math.max(0, s.cod - s.fee))}</strong></div></div>${s.error ? `<div class="notice" style="margin-top:15px">${e(s.error)}</div>` : ''}<hr class="divider">${allowed[s.status] && s.carrier !== 'viettelpost' ? `<form id="shipment-status-form"><div class="form-error"></div>${select('Cập nhật theo thực tế', 'status', allowed[s.status], allowed[s.status][0][0])}${s.status === 'unknown' ? field('Mã vận đơn đã kiểm tra', 'tracking', s.tracking) : ''}${s.carrier === 'ghn' ? '<label class="check-label"><input type="checkbox" name="verified" required>Tôi đã kiểm tra/cập nhật tương ứng trên GHN</label>' : ''}<p class="help-text">Nhận hàng hoàn sẽ nhập lại tồn toàn bộ kiện. Chỉ xác nhận sau khi đã nhận và kiểm tra hàng bán được.</p><div class="form-actions"><button class="btn primary">Cập nhật trạng thái</button></div></form>` : ''}<div class="row wrap" style="margin-top:17px">${btn('In phiếu nội bộ', 'print-label', 'note', '', id)}${s.status === 'delivered' && s.settlement !== 'settled' ? btn('Đối soát COD', 'settle', 'wallet', 'primary', id) : ''}</div><hr class="divider"><h3>Lịch sử kiện</h3>${(s.history || []).map(h => `<div class="audit-row row between"><span>${e(labels[h.status] || h.status)}</span><small class="muted">${date(h.at)} ${time(h.at)}</small></div>`).join('')}`);
}
function canDeleteRemotePublication(p, ch) { return p?.status === 'published' && !!p.externalId && !!ch && !!S.providers[ch.provider]?.delete && (p.mode === 'api' || !p.mode); }
function publicationIcon(label,action,name,kind='',id=''){return `<button type="button" class="publication-icon ${kind==='danger'?'danger':''}" data-action="${action}" data-id="${e(id)}" aria-label="${e(label)}" title="${e(label)}">${icon(name,19)}</button>`;}
function remoteDeleteButton(p, ch) { return publicationIcon(S.providers[ch.provider].deleteMode === 'unpublish' ? 'Gỡ xuất bản trên nền tảng' : 'Xóa bài trên nền tảng', 'delete-remote-publication', 'close', 'danger', p.id); }
async function publicationDetail(id) {
  if(!await loadPublishingDetail('publications',id))return;
  const p = find('publications', id), ch = find('connections', p.connectionId), content = p.contentId && find('contents', p.contentId);
  const canDeleteRemote = canDeleteRemotePublication(p, ch), localDeleted = !!p.contentId && !content;
  const cleanup = localDeleted && p.status === 'published' ? `<div class="notice publication-remote-cleanup"><div><strong>Nội dung đã được xóa khỏi hệ thống.</strong><p class="help-text">Bản ghi lịch sử vẫn được giữ lại. ${canDeleteRemote ? 'Nếu bài vẫn còn trên nền tảng, bạn có thể xóa riêng bài đó tại đây.' : 'Không thể xóa từ xa vì lịch sử không còn đủ định danh hoặc nền tảng chưa hỗ trợ thao tác này.'}</p></div>${canDeleteRemote ? remoteDeleteButton(p, ch) : ''}</div>` : '';
  const queuedEditor=(p.status==='scheduled'||p.textRuleBlocked)&&ch?.provider!=='tiktok'?`<form id="queued-variant-form"><div class="form-error"></div><input type="hidden" name="publicationId" value="${e(p.id)}"><input type="hidden" name="version" value="${p.version}"><p class="help-text">Chỉ sửa ${e(connectionName(ch))}. Giữ nguyên tác vụ và lịch ${date(p.scheduleAt)} ${time(p.scheduleAt)}.</p>${platformTextIssues(ch?.provider,p).map(i=>`<p style="color:#92400e">⚠ ${e(i.message)}</p>`).join('')}${field('Tiêu đề riêng cho kênh','title',p.title||'')}<label>Nội dung riêng cho kênh<textarea name="caption" class="input" rows="8">${e(p.caption||'')}</textarea></label><button class="publication-icon" type="submit" aria-label="Lưu riêng kênh · giữ lịch đăng" title="Lưu riêng kênh · giữ lịch đăng">${icon('check',19)}</button></form>`:'';
  modal('Chi tiết đích đăng', `<div class="publication-detail">${queuedEditor}<div class="row between" style="margin-bottom:17px"><div class="row">${social(ch?.provider)}<strong>${e(connectionName(ch))}</strong></div>${badge(p.status)}</div><h3>${e(p.title)}</h3><p class="help-text" style="white-space:pre-wrap;margin-top:12px">${e(p.caption)}</p><div class="row wrap" style="margin:17px 0"><span class="badge">${date(p.scheduleAt)} · ${time(p.scheduleAt)}</span></div>${p.status==='published'&&socialCan(ch?.provider,'metrics')?`<section style="margin:16px 0"><strong>Số liệu từ nền tảng</strong><p class="help-text">${p.metrics?Object.entries(p.metrics.values).map(([k,v])=>e(({views:'Lượt xem',likes:'Like',replies:'Bình luận',reposts:'Repost',quotes:'Trích dẫn',shares:'Chia sẻ',score:'Điểm Reddit (không phải số Like)',upvoteRatio:'Tỷ lệ Upvote',crossposts:'Crosspost',bookmarks:'Lượt lưu'})[k]||k)+': '+e(v)).join(' · ')+' · Cập nhật '+date(p.metrics.checkedAt)+' '+time(p.metrics.checkedAt):'Chưa lấy số liệu.'}</p>${publicationIcon('Cập nhật số liệu','publication-metrics','refresh','',p.id)}</section>`:''}${cleanup}${p.autoComment?.enabled?`<div class=notice>Tự động comment: ${e(({sent:'Đã gửi',sending:'Đang gửi',retry:'Chờ thử lại',failed:'Không gửi được',unknown:'Cần kiểm tra trên bài gốc',skipped:'Bỏ qua theo khả năng nền tảng'})[p.autoCommentStatus]||'Chờ đăng thành công')}${p.autoCommentError?' · '+e(p.autoCommentError):''}${p.autoCommentWarning?' · '+e(p.autoCommentWarning):''}</div>`:''}${p.error ? `<div class="notice">${e(p.error)}</div>` : ''}${p.url ? `<a class="publication-icon" href="${e(p.url)}" target="_blank" rel="noopener" aria-label="Mở bài đã đăng" title="Mở bài đã đăng">${icon('eye',19)}</a>` : ''}<div class="row wrap" style="margin-top:17px">${publicationIcon('Sao chép caption', 'copy-caption', 'copy', '', p.id)}${content ? publicationIcon('Nhân bản bài', 'duplicate-content', 'copy', '', p.contentId) : ''}${(p.assets || []).map(id => { const a = find('assets', id); return a ? `<a class="publication-icon" href="${e(a.url)}" download="${e(a.name)}" aria-label="Tải ${e(a.name)}" title="Tải ${e(a.name)}">${icon('download',19)}</a>` : ''; }).join('')}${publicationIcon('Mở nền tảng', 'open-platform', 'arrow', '', ch?.provider)}</div>${['awaiting_manual', 'unknown', 'processing'].includes(p.status) ? `<form id="publication-confirm-form" data-publication-id="${e(p.id)}" data-publication-action="${p.status === 'awaiting_manual' ? 'confirm' : 'resolve'}" style="margin-top:20px"><div class="form-error"></div>${field('URL bài đã kiểm tra / hoàn tất đăng', 'url', '', 'url', 'required placeholder="https://…"')}<button class="publication-icon" type="submit" aria-label="Xác nhận đã đăng" title="Xác nhận đã đăng">${icon('check',19)}</button></form>` : ''}<div class="row wrap" style="margin-top:17px">${p.status === 'scheduled' ? publicationIcon('Đăng ngay', 'publish-now', 'send', 'primary', p.id) : ''}${['failed', 'blocked'].includes(p.status) ? publicationIcon('Thử lại đích này', 'retry-publication', 'refresh', 'primary', p.id) : ''}${['scheduled', 'awaiting_manual', 'failed', 'blocked'].includes(p.status) ? publicationIcon('Hủy đích đăng', 'cancel-publication', 'close', 'danger', p.id) : ''}${canDeleteRemote && !localDeleted ? remoteDeleteButton(p, ch) : ''}</div></div>`);
}
function finishUpload(xhr,resolve,reject){
 let data;try{data=xhr.responseText?JSON.parse(xhr.responseText):{};}catch{
  const title=xhr.responseText?.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim(),status=xhr.status||0;
  const message=status===413?'Video vượt giới hạn upload của máy chủ hoặc proxy triển khai.':status===502||status===503||status===504?'Máy chủ triển khai bị gián đoạn hoặc hết thời gian khi nhận video.':status===401||status===403?'Phiên đăng nhập không còn hợp lệ. Tải lại trang rồi thử lại.':`Máy chủ trả phản hồi không hợp lệ khi upload${status?' (HTTP '+status+')':''}${title?' · '+title:''}.`;
  reject(new Error(message));return;
 }
 if(xhr.status<200||xhr.status>=300){reject(new Error(data.error||`Upload thất bại (HTTP ${xhr.status}).`));return;}navigationSnapshots.clear();resolve(data);
}
async function uploadFileInChunks(file, notice) {
  const chunkSize = 4 * 1024 * 1024;
  const total = Math.ceil(file.size / chunkSize);
  const uploadId = crypto.randomUUID();
  let result = null;
  for (let index = 0; index < total; index += 1) {
    const start = index * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    const query = new URLSearchParams({ uploadId, index: String(index), total: String(total) });
    const response = await fetch(`/api/upload/chunk?${query}`, {
      method: 'POST',
      headers: {
        'Content-Type': file.type,
        'X-Filename': encodeURIComponent(file.name),
        'X-CSRF-Token': S.user.csrf,
        'X-Upload-Offset': String(start)
      },
      body: file.slice(start, end, file.type)
    });
    const raw = await response.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; }
    catch {
      const title = raw.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
      throw new Error(`Máy chủ trả phản hồi không hợp lệ khi upload (HTTP ${response.status})${title ? ' · ' + title : ''}.`);
    }
    if (!response.ok) throw new Error(data.error || `Upload thất bại (HTTP ${response.status}).`);
    result = data;
    notice.textContent = `Đang tải ${file.name} · ${Math.round(end / file.size * 100)}%`;
  }
  return result;
}
function jobsModal(items = S.publications) { modal('Tác vụ xuất bản', `<div class="table-wrap"><table><thead><tr><th>NỘI DUNG / KÊNH</th><th>THỜI GIAN</th><th>TRẠNG THÁI</th><th></th></tr></thead><tbody>${items.sort((a, b) => new Date(b.scheduleAt) - new Date(a.scheduleAt)).map(p => `<tr><td><strong>${e(p.title)}</strong><div class="muted">${e(find('connections', p.connectionId)?.name)}</div></td><td>${date(p.scheduleAt)} ${time(p.scheduleAt)}</td><td>${badge(p.status)}</td><td>${btn('Mở', 'publication', 'right', 'small', p.id)}</td></tr>`).join('')}</tbody></table>${items.length ? '' : empty('Chưa có tác vụ', 'Lên lịch hoặc đăng ngay một nội dung.')}</div>`, '', true); }
function customerDetail(id) { const c = find('customers', id); modal('Hồ sơ khách hàng', `<div class="row" style="margin-bottom:20px">${avatar(c.name)}<div><h2>${e(c.name)}</h2><p class="muted small">${e(c.phone)} · ${e(c.email)}</p></div></div><p class="help-text">${e(c.address)}</p><div style="margin:15px 0">${(c.tags || []).map(t => `<span class="tag">${e(t)}</span>`).join(' ')}</div><p class="help-text" style="white-space:pre-wrap">${e(c.note || 'Chưa có ghi chú.')}</p><hr class="divider"><h3>Lịch sử đơn hàng</h3>${S.orders.filter(o => o.customerId === id).map(o => `<div class="scheduled-row"><div class="grow"><strong>${e(o.code)}</strong><div class="muted small">${money(o.total)}</div></div>${badge(o.status)}${btn('Xem', 'order-detail', 'right', 'small', o.id)}</div>`).join('') || '<p class="help-text" style="margin-top:12px">Chưa có đơn hàng.</p>'}<hr class="divider"><h3>Hội thoại liên quan</h3>${S.conversations.filter(v => v.customerId === id).map(v => `<div class="doc-line"><button class="text-btn" data-action="open-conversation" data-id="${v.id}">${e(find('connections', v.connectionId)?.name)} ${icon('right', 13)}</button><p>${e(v.lastMessage)}</p></div>`).join('') || '<p class="help-text">Chưa có hội thoại.</p>'}`, `${btn('Gộp khách', 'merge-customer', 'users', '', id)}${btn('Chỉnh sửa', 'edit-customer', 'edit', '', id)}${btn('Lên đơn', 'new-order', 'plus', 'primary', id)}`); }
async function uploadFiles(files, composer = false) {
  if(composer&&$('#content-form')?.dataset.simpleComposer&&files.some(file=>!/^image\/(jpeg|png|webp)$|^video\/(mp4|webm|quicktime)$/.test(file.type))){toast('Chỉ chọn ảnh JPG, PNG, WebP hoặc video MP4, WebM, MOV.',true);return;}
  for (const file of files) {
    const notice = document.createElement('p'); notice.className = 'help-text upload-progress'; notice.textContent = `Đang tải ${file.name}…`; ($('.modal-body') || $('#page')).append(notice); try {
      const asset = file.size > 4 * 1024 * 1024
        ? await uploadFileInChunks(file, notice)
        : await new Promise((resolve, reject) => { const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/upload'); xhr.setRequestHeader('Content-Type', file.type); xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name)); xhr.setRequestHeader('X-CSRF-Token', S.user.csrf); xhr.upload.onprogress = p => { if (p.lengthComputable) notice.textContent = `Đang tải ${file.name} · ${Math.round(p.loaded / p.total * 100)}%`; }; xhr.onload = () => finishUpload(xhr,resolve,reject); xhr.onerror = () => reject(new Error('Mất kết nối khi upload. Vui lòng chọn lại file để tải.')); xhr.onabort=()=>reject(new Error('Upload đã bị hủy.'));xhr.send(file); }); S.assets.unshift(asset); if (composer) { draftAssets.push(asset.id); syncContentType(asset); $('#upload-list').innerHTML = assetPreviews(); $('#preview-media').innerHTML = composerCover({ assets: draftAssets }); } toast('Đã lưu ' + file.name);
    } catch (err) { toast(err.message, true); } finally { notice.remove(); }
  } if (!composer) await refresh();
}
async function uploadAsset(file,conversationId) {
  const notice = document.createElement('p'); notice.className = 'help-text upload-progress'; notice.textContent = `Đang tải ${file.name}…`; ($('.modal-body') || $('#page')).append(notice); try {
    return await new Promise((resolve, reject) => { const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/upload'+(conversationId?'?conversationId='+encodeURIComponent(conversationId):'')); xhr.setRequestHeader('Content-Type', file.type); xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name)); xhr.setRequestHeader('X-CSRF-Token', S.user.csrf); xhr.onload = () => finishUpload(xhr,resolve,reject); xhr.onerror = () => reject(new Error('Mất kết nối khi upload. Vui lòng chọn lại file để tải.')); xhr.onabort=()=>reject(new Error('Upload đã bị hủy.'));xhr.send(file); });
  } finally { notice.remove(); }
}
function commentPreviewHTML(id=$('#reply-form')?.dataset.id) { return (commentDraftMedia.get(id)||[]).map(id=>{const a=find('assets',id);if(!a)return '';const media=a.type==='video'?commentVideoHTML(a):`<img src="${e(a.url)}" alt="${e(a.name)}">`;return `<div class="comment-media-preview">${media}<span title="${e(a.name)}">${e(a.name)}</span><button type="button" data-action="comment-remove-media" data-id="${e(id)}" aria-label="Bỏ media" title="Bỏ media">×</button></div>`;}).join(''); }
async function uploadCommentAsset(file){
 const c=find('conversations',$('#reply-form')?.dataset.id);if(!file||!c)return;
 try{
  const threads=find('connections',c.connectionId)?.provider==='threads';
  if(threads&&(!file.type.startsWith('image/')||(commentDraftMedia.get(c.id)||[]).length>=10))throw Error('Threads hỗ trợ tối đa 10 ảnh.');
  const asset=await uploadAsset(file,c.id);
  S.assets.unshift(asset);
  const current=commentDraftMedia.get(c.id)||[];
  commentDraftMedia.set(c.id,threads?[...current,asset.id].slice(0,10):[asset.id]);
  if($('#reply-form')?.dataset.id===c.id)paintCommentDraftMedia(c.id);
 }catch(error){toast(error.message,true);}
}
function paintCommentDraftMedia(id){
 const box=$('#comment-reply-preview');
 if(box)box.innerHTML=commentPreviewHTML(id);
 updateCommentSend();
}
function chooseUpload() { const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/mp4'; input.multiple = true; input.onchange = () => uploadFiles([...input.files]); input.click(); }
async function boot() {
  if(['inbox','comments','content','calendar'].includes(route))$('#app').innerHTML=routeSkeleton();
  try {
    const initialView=stateView(),notificationTarget=initialView==='inbox'?new URLSearchParams(location.search).get('conversation'):'',notificationWindow=notificationTarget?window.__notificationChatWindowPromise:null,initial=await requestState(stateParams(initialView)).then(value=>({value}),error=>({error}));if(initial.error&&![401,403].includes(initial.error.status))throw initial.error;const b=initial.value?.user?{user:initial.value.user}:await api('/bootstrap'); if (b.user) { if(initial.error?.status===403){route='calendar';location.hash='calendar';S=adoptState(await requestState(stateParams('calendar')));render();return;}if(initial.error)throw initial.error;if(pagedConversations(initialView))lastListFetch=Date.now();S=adoptState(initial.value);const prefetched=window.__notificationChatWindow;if(prefetched?.conversationId===notificationTarget)adoptNotificationChatWindow(notificationTarget,prefetched.data);if(stateView()!==initialView)await refresh();else{updateChatNotifications(S.notifications||[]);render();}if(notificationWindow&&!prefetched)void notificationWindow.then(data=>{if(data&&route==='inbox'&&selectedConversation===notificationTarget&&adoptNotificationChatWindow(notificationTarget,data))render();});document.getElementById('app').dataset.ready='true'; registerTools();queueInboxPrefetch(); const params = new URLSearchParams(location.search); if (params.has('oauth')) { toast(params.get('message') || (params.get('oauth') === 'success' ? 'Đã kết nối tài khoản.' : 'Kết nối thất bại.'), params.get('oauth') !== 'success'); history.replaceState(null, '', location.pathname + location.hash); } return; } $('#app').innerHTML = `<div class="login-screen"><section class="login-story"><div class="brand"><span class="brand-mark">m</span><div class="brand-word">mộc.</div></div><h1>Một nơi cho<br>mọi điều bạn<br>tạo nên.</h1><p>Sáng tạo nội dung, kết nối khách hàng và chăm chút từng đơn hàng. Nhẹ nhàng hơn mỗi ngày.</p><div class="login-art">${thumb({ color: 'sage' })}${thumb({ color: 'sand' })}${thumb({ color: 'peach' })}</div></section><section class="login-form-wrap"><form class="login-form" id="auth-form" data-setup="${b.setup}"><h2>${b.setup ? 'Không gian mới của bạn' : 'Chào mừng trở lại'}</h2><p>${b.setup ? 'Tạo tài khoản chủ hệ thống để bắt đầu.' : 'Đăng nhập để tiếp tục câu chuyện của bạn.'}</p><div class="form-error"></div>${b.setup ? field('Tên của bạn', 'name', '', 'text', 'required autocomplete="name"') + field('Tên workspace', 'workspace', 'Mộc Workspace', 'text', 'required') : ''}${field('Email hoặc số điện thoại', 'email', '', 'text', 'required autocomplete="username"')}${field('Mật khẩu' + (b.setup ? ' (tối thiểu 10 ký tự)' : ''), 'password', '', 'password', `required minlength="${b.setup ? 10 : 1}" autocomplete="${b.setup ? 'new-password' : 'current-password'}"`)}${b.setup ? '<label class="check-label"><input name="demo" type="checkbox" checked>Thêm dữ liệu mẫu để trải nghiệm</label><p class="help-text" style="margin-bottom:18px">Kênh mẫu không đăng bài hay gửi tin ra bên ngoài. Bạn có thể bắt đầu với dữ liệu trống bằng cách bỏ chọn.</p>' : ''}<button class="btn primary full" type="submit">${b.setup ? 'Tạo không gian làm việc' : 'Đăng nhập'} ${icon('right', 16)}</button><div class="login-footer"><a href="/terms.html" target="_blank" rel="noopener">Điều khoản sử dụng</a> · <a href="/privacy.html" target="_blank" rel="noopener">Chính sách riêng tư</a></div></form></section></div>`;
  } catch (err) { $('#app').innerHTML = empty('Chưa kết nối được máy chủ', e(err.message)) + '<div class="row" style="justify-content:center"><button class="btn primary" data-action="retry-load">Thử tải lại</button></div>'; }
}
function registerTools() { if (!document.modelContext?.registerTool) return; try { document.modelContext.registerTool({ name: 'list_local_content', description: 'Read content in the currently authenticated local workspace. Does not publish.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, untrustedContentHint: true }, execute: async () => { const state=await requestState(new URLSearchParams({view:'workspace'}),S.user.id); return state.contents.map(c => ({ id: c.id, title: c.title, status: contentStatus(c,state) })); } }); } catch { } }
window.addEventListener('hashchange', () => { const next=location.hash.slice(1)||'dashboard';if(next!==route){clearTimeout(searchTimer);resetConversationCursor();}routeLoadError=null; route=next; filter = route==='comments'&&find('conversations',selectedConversation)?.kind!=='comment'?commentDefaultFilter:'all'; query = ''; render(); });
window.addEventListener('online', () => toast('Đã có kết nối mạng.')); window.addEventListener('offline', () => toast('Mất kết nối mạng. Giữ nguyên trang để không mất bản soạn.', true));
if ('serviceWorker' in navigator){
 navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
 navigator.serviceWorker.addEventListener('message',event=>{if(event.data?.type!=='hub-open-notification')return;let target;try{target=new URL(event.data.url,location.origin);}catch{return;}if(target.origin!==location.origin||target.username||target.password)return;
  if(!S?.user){location.assign(target.href);event.ports?.[0]?.postMessage({handled:true});return;}
  rememberInboxDraft();closeModal();history.pushState(null,'',target.href);route=target.hash.slice(1)||'dashboard';filter='all';query='';commentChannels=null;
  event.ports?.[0]?.postMessage({handled:true});
  const conversation=target.searchParams.get('conversation');selectedConversation=conversation||null;notificationMessage=target.searchParams.get('message');
  if(!conversation||S.conversations.some(c=>c.id===conversation)){render();void refreshBackground().catch(err=>toast(err.message,true));}
  else{const page=$('#page');page?.classList.add('page-loading');void refresh().catch(err=>toast(err.message,true)).finally(()=>$('#page')?.classList.remove('page-loading'));}
 });
}
document.addEventListener('submit', async event => {
  const form = event.target; if (!(form instanceof HTMLFormElement)||form.id.startsWith('access-')||form.dataset.commerceForm||form.dataset.ordersForm||form.id==='order-detail-editor') return; event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const error = form.querySelector('.form-error'); if (error) error.textContent = ''; const buttons = [...form.querySelectorAll('button[type=submit],button:not([type])'), ...$$(`[form="${form.id}"]`)]; buttons.forEach(b => b.disabled = true);
  try {
    if (form.id === 'auth-form') { const setup = form.dataset.setup === 'true'; const u = await api(setup ? '/setup' : '/login', { method: 'POST', body: { ...data, demo: form.demo?.checked || false } }); S = { user: u }; localStorage.setItem('mega_sso_email', data.email); localStorage.removeItem('mega_sso_password'); await refresh(); registerTools();queueInboxPrefetch(); return; }
    if (form.id === 'record-form') {
      const kind = modalKind, id = modalRecord?.id; let payload = { ...data }; if (['customers'].includes(kind)) { payload.tags = (data.tags || '').split(',').map(s => s.trim()).filter(Boolean); payload.consent = !!form.consent?.checked; }
      if (kind === 'products') { payload.active = !!form.active.checked; for (const key of ['price', 'cost', 'stock', 'weight']) payload[key] = Number(payload[key]); }
      if (kind === 'workflows') payload.enabled = !!form.enabled.checked;
      if (kind === 'campaigns') payload.budget = Number(data.budget || 0);
      if (kind === 'tasks' && data.dueAt) payload.dueAt = new Date(data.dueAt + '+07:00').toISOString();
      if (id) payload.version = modalRecord.version; await api(`/records/${kind}${id ? '/' + id : ''}`, { method: id ? 'PATCH' : 'POST', body: payload }); closeModal(); await refresh(); toast('Đã lưu thay đổi.'); return;
    }
    if (form.id === 'content-form') {
      const simple=!!form.dataset.simpleComposer;
      if(simple&&event.submitter?.value==='schedule'&&form.querySelector('.publish-schedule-panel').classList.contains('hidden')){form.querySelector('.publish-schedule-panel').classList.remove('hidden');form.elements.scheduleAt.required=true;form.elements.scheduleAt.focus();return;}
      if(simple){updateNewComposer(form);data.type=form.elements.namedItem('type').value;if(event.submitter?.value==='schedule'&&!data.scheduleAt)throw Error('Chọn thời gian đăng.');if(event.submitter?.value!=='schedule')form.elements.scheduleAt.required=false;}

      if ($('.upload-progress')) throw new Error('Chờ tải media hoàn tất.'); const editing = !!modalRecord, intent = event.submitter?.value || 'draft'; const channels = [...form.querySelectorAll('[name=channels]:checked')].map(x => x.value); const variants = {}; for (const id of channels) { const caption = form.elements.namedItem('variant_' + id)?.value; const type=form.elements.namedItem('variant_type_'+id)?.value;const variant=simple?{}:{...(modalRecord?.variants?.[id]||{})};delete variant.caption;delete variant.type;if(caption)variant.caption=caption;if(type)variant.type=type;if(Object.keys(variant).length)variants[id]=variant; }
      if(!await confirmAutoComment(form,S.connections,S.assets))return;
      const payload = { autoComment:readAutoComment(form), title: data.title, caption: data.caption, type: data.type, visibility: simple?'public':data.visibility || 'public', campaignId: simple?(modalRecord?.campaignId||''):data.campaignId, productId: simple?modalRecord?.productId:data.productId, mediaUrl: simple?(modalRecord?.mediaUrl||''):data.mediaUrl, channels, variants, assets: draftAssets, color: modalRecord?.color || 'sage', ...(modalRecord ? { version: modalRecord.version } : {}) };
      const tiktokChannels=intent==='draft'||intent==='update'?[]:channels.map(id=>find('connections',id)).filter(ch=>ch?.provider==='tiktok'&&ch.status==='connected'&&ch.mode!=='demo');
      const {version:ignoredVersion,...draftData}=payload;
      const fingerprint=JSON.stringify([intent,data.scheduleAt||'',draftData]);
      const cached=tiktokChannels.length&&form.tiktokReview?.fingerprint===fingerprint&&form.tiktokReview.content.version===modalRecord?.version;
      const c=cached?form.tiktokReview.content:await api('/records/contents'+(modalRecord?'/'+modalRecord.id:''),{method:modalRecord?'PATCH':'POST',body:payload});
      modalRecord=c;
      let tiktok;
      if(tiktokChannels.length){
        let box=form.querySelector('[data-tiktok-review]');
        if(!box){
          box=document.createElement('div');
          box.dataset.tiktokReview='';
          form.querySelector('.form-error').after(box);
        }
        if(!cached||Date.now()-form.tiktokReview.openedAt>19*60000){
          box.replaceChildren();
          const reviews=await Promise.all(tiktokChannels.map(ch=>api(`/contents/${c.id}/tiktok-review`,{method:'POST',body:{version:c.version,channelId:ch.id}})));
          if(!form.isConnected)return;
          form.tiktokReview={content:c,fingerprint,openedAt:Date.now(),confirm:false};
          const submitter=event.submitter;
          tiktokReviewUI(box,c,tiktokChannels,reviews,()=>{form.tiktokReview.confirm=true;form.requestSubmit(submitter);});
          return;
        }
        const confirmed=form.tiktokReview.confirm;
        form.tiktokReview.confirm=false;
        if(!confirmed&&!form.dataset.warningAcknowledgement){box.scrollIntoView({block:'nearest'});return;}
        tiktok=readTikTokReview(box);
      }else form.querySelector('[data-tiktok-review]')?.remove();
      if (intent === 'update') { const result = await api(`/contents/${c.id}/update-published`, { method: 'POST', body: {} }); closeModal(); await refresh(); const counts = result.updatedByProvider || {}; const detail = Object.entries(counts).map(([provider, count]) => `${count} bài ${S.providers[provider]?.label || provider}`).join(', '); toast(`Đã cập nhật ${detail || result.updated + ' bài viết'}.`); return; }
      if (intent !== 'draft') { if (!data.scheduleAt && intent !== 'now') throw new Error('Chọn thời gian đăng.'); const publishInput = { version: c.version, ...(tiktok?{tiktok}:{}), reviewWarnings:true,advisoryRules:simple,warningAcknowledgement:form.dataset.warningAcknowledgement||'',immediate: intent === 'now', scheduleAt: intent === 'now' ? new Date().toISOString() : new Date(data.scheduleAt + '+07:00').toISOString() }; const review = await api(`/contents/${c.id}/preflight`, { method: 'POST', body: publishInput }); if (!review.ok||review.requiresAcknowledgement) { showPublishReview(form,review,intent);return; } await api(`/contents/${c.id}/schedule`, { method: 'POST', body: publishInput }); }
      closeModal(); await refresh(); toast(intent === 'draft' ? (editing ? 'Đã lưu thay đổi bài viết.' : 'Đã lưu bản nháp.') : intent === 'now' ? 'Đã đưa các đích vào hàng đợi. Xem kết quả ở Lịch.' : 'Đã cập nhật lịch cho các đích đăng.'); return;
    }
    if (form.id === 'reply-form') { await sendCommentDraft(form,data); return; }
    if (form.id === 'workspace-form') { await api('/records/settings/general', { method: 'PATCH', body: { ...data, version: S.settings.version } }); await refresh(); toast('Đã lưu tên workspace.'); return; }
    if (form.id === 'order-form') { await ensureOrderAddress(form); Object.assign(data,Object.fromEntries(new FormData(form))); delete data.productSearch; validateShippingForm(form); const order = await savedShippingOrder(form, { api }) || await api('/orders', { method: 'POST', body: { ...data, salesChannel: 'online', freeShipping: form.freeShipping.checked, bankTransfer: form.bankTransfer.checked, items: orderItems, conversationId: route === 'inbox' ? selectedConversation : null } }); await completeOrderShipping(form, order, { api }); toast(orderCreatedMessage(form, order)); closeModal(); await refresh(); navigate('orders'); return; }
    if (form.id === 'shipment-form') { await api(`/orders/${modalRecord.id}/shipments`, { method: 'POST', body: data }); closeModal(); await refresh(); navigate('shipping'); toast('Đã tạo bản ghi vận đơn.'); return; }
    if (form.id === 'shipment-status-form') { const id = modalRecord.id; await api(`/shipments/${id}/action`, { method: 'POST', body: { ...data, verified: !!form.verified?.checked } }); await refresh(); shipmentDetail(id); toast('Đã cập nhật kiện.'); return; }
    if(form.id==='queued-variant-form'){await api(`/publications/${data.publicationId}/action`,{method:'POST',body:{action:'edit_queued',version:Number(data.version),title:data.title,caption:data.caption}});await refresh();await publicationDetail(data.publicationId);toast('Đã lưu riêng kênh, giữ nguyên hàng đợi và giờ đăng.');return;}
    if (form.id === 'publication-confirm-form') { const {publicationId,publicationAction}=form.dataset; await api(`/publications/${encodeURIComponent(publicationId)}/action`, { method: 'POST', body: { action: publicationAction, url: data.url } }); await refresh(); await publicationDetail(publicationId); toast('Đã ghi nhận xác nhận thủ công.'); return; }
    if (form.id === 'demo-message-form') { const c = await api('/conversations/demo', { method: 'POST', body: data }); closeModal(); await refresh(); selectedConversation = c.id; navigate('inbox'); return; }
    if (form.id === 'integration-form') { await api('/integrations', { method: 'POST', body: { ...data, type: modalKind } }); closeModal(); await refresh(); toast('Đã lưu cấu hình mã hóa.'); return; }
    if (form.id === 'payment-form') { const id = modalRecord.id; await api(`/orders/${id}/action`, { method: 'POST', body: { ...data, action: modalKind, version: modalRecord.version } }); await refresh(); orderDetail(id); toast('Đã ghi nhận giao dịch.'); return; }
    if (form.id === 'settle-form') { const id = modalRecord.id; await api(`/shipments/${id}/action`, { method: 'POST', body: { ...data, action: 'settle' } }); await refresh(); shipmentDetail(id); toast('Đã ghi nhận kết quả đối soát.'); return; }
    if (form.id === 'return-form') { const id = modalRecord.id; const items = modalRecord.items.map(i => ({ productId: i.productId, quantity: Number(form.elements.namedItem('qty_' + i.productId).value), restock: !!form.elements.namedItem('restock_' + i.productId).checked })).filter(i => i.quantity > 0); await api(`/orders/${id}/action`, { method: 'POST', body: { action: 'return', items, reason: data.reason } }); await refresh(); orderDetail(id); toast('Đã ghi phiếu nhận hàng hoàn. Hoàn tiền là thao tác riêng.'); return; }
    if (form.id === 'user-form') { await api('/users', { method: 'POST', body: data }); closeModal(); await refresh(); toast('Đã thêm thành viên.'); return; }
    if (form.id === 'password-form') { await api('/password', { method: 'POST', body: data }); closeModal(); S = null; await boot(); toast('Đã đổi mật khẩu. Vui lòng đăng nhập lại.'); return; }
    if (form.id === 'workflow-test-form') { const result = await api('/workflows/test', { method: 'POST', body: { id: modalRecord.id, text: data.text } }); $('#workflow-test-result').innerHTML = `<div class="notice ${result.matched ? 'success' : ''}">${result.matched ? 'Khớp điều kiện. Sẽ ' + e(result.action) + ': ' + e(result.value) : 'Không khớp điều kiện.'} Chỉ thử, chưa thực hiện hành động.</div>`; return; }
    if (form.id === 'merge-form') { const source=form.dataset.source,target=form.elements.target.selectedOptions[0]; await api('/customers/merge', { method:'POST',body:{source,target:target.value,sourceVersion:Number(form.dataset.version),targetVersion:Number(target.dataset.version),confirm:data.confirm==='on'} }); closeModal(); await refresh(); toast('Đã gộp quan hệ đơn/hội thoại và lưu audit.'); return; }
    if (form.id === 'import-form') { let rows; try { rows = JSON.parse(data.rows); } catch { throw new Error('Nội dung cần là mảng JSON hợp lệ.'); } const result = await api('/import/customers', { method: 'POST', body: { rows } }); $('#import-result').innerHTML = `<div class="notice">Đã thêm ${result.filter(r => r.ok).length}/${result.length} khách.</div>${result.filter(r => !r.ok).map(r => `<p class="help-text red">${e(r.error)}</p>`).join('')}`; await refresh(); return; }
  } catch (err) { if (error) error.textContent = err.message; else toast(err.message, true); } finally { buttons.forEach(b => b.disabled = false); }
});

document.addEventListener('click', async event => {
  if(event.target.closest('.published-destinations a'))return;
  document.querySelectorAll('.composer-channel-picker[open]').forEach(picker=>{if(!picker.contains(event.target))picker.open=false;});
  document.querySelectorAll('[data-library-picker][open]').forEach(picker=>{if(!picker.contains(event.target))picker.open=false;});
  if(event.target.closest('.channel-card a'))return;
  const libraryNav=event.target.closest('[data-action=library-page]');if(libraryNav){contentLibraryPage=Number(libraryNav.dataset.id);const y=scrollY;try{if(!await refreshLibrary())return;}catch(error){toast(error.message,true);return;}scrollTo({top:Math.min(y,document.querySelector('.library-filters')?.getBoundingClientRect().top+scrollY||0),behavior:'instant'});return;}
  const routeEl = event.target.closest('[data-route]'); if (routeEl) { event.preventDefault(); navigate(routeEl.dataset.route); return; } const target = event.target.closest('[data-action]'); if (!target) return; event.preventDefault(); const action = target.dataset.action, id = target.dataset.id;
  if (action === 'toggle-sidebar') { if(window.matchMedia('(max-width:760px), (hover:none) and (pointer:coarse) and (max-width:1400px)').matches){document.body.classList.remove('menu-open');return;} document.body.classList.toggle('sidebar-collapsed'); localStorage.setItem('hub-sidebar-collapsed', String(document.body.classList.contains('sidebar-collapsed'))); return; }
  try {
    if(action==='toggle-order-status-auto-send'){
      target.disabled=true;
      const enabled=target.getAttribute('aria-checked')!=='true';
      try {
        const settings=await api('/records/settings/general',{method:'PATCH',body:{orderStatusAutoSend:enabled,version:S.settings.version}});
        S.settings=settings;
        document.querySelector('[data-action="toggle-order-status-auto-send"]')?.setAttribute('aria-checked',String(enabled));
        toast(enabled?'Đã bật tự gửi tin theo trạng thái đơn.':'Đã tắt tự gửi tin theo trạng thái đơn.');
      } finally {target.disabled=false;}
      return;
    }
    if(action==='open-published-content'){
      let targets=publishedContentTargets(id,S.publications,S.connections,contentLibraryFilters.providers);
      const missing=targets.filter(t=>!t.url&&['instagram','threads'].includes(t.channel?.provider)&&t.publication.externalId);
      if(missing.length){modal('Bài viết đã đăng','<p role="status">Đang lấy liên kết bài đã đăng…</p>');const loadingDialog=document.querySelector('#modal-root .modal');await Promise.allSettled(missing.map(async t=>{const p=await api('/publications/'+encodeURIComponent(t.publication.id)+'/permalink',{method:'POST'});if(p){const index=S.publications.findIndex(x=>x.id===p.id);if(index>=0)S.publications[index]=p;}}));if(document.querySelector('#modal-root .modal')!==loadingDialog)return;targets=publishedContentTargets(id,S.publications,S.connections,contentLibraryFilters.providers);}

      if(!missing.length&&targets.length===1&&targets[0].url){window.open(targets[0].url,'_blank','noopener,noreferrer');return;}
      modal('Bài viết đã đăng',`<div class="published-destinations">${targets.map(({publication:p,channel:ch,url})=>url?`<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${social(ch?.provider)}<span>${e(connectionName(ch))}</span>${icon('arrow',16)}</a>`:`<div>${social(ch?.provider)}<span>${e(connectionName(ch))} · Chưa có liên kết bài đã đăng</span>${publicationIcon('Chi tiết đích đăng','publication','eye','',p.id)}</div>`).join('')||'<p class="help-text">Chưa có liên kết bài đã đăng trên nền tảng. Bạn có thể kiểm tra đích đăng trong lịch sử xuất bản.</p>'}</div>`);return;
    }
    if(action==='composer-schedule'){const form=$('#content-form');form.querySelector('.publish-schedule-panel').classList.remove('hidden');target.type='submit';delete target.dataset.action;form.elements.scheduleAt.required=true;form.elements.scheduleAt.focus();return;}
    if(action==='composer-library'){const box=$('#composer-library');box.hidden=!box.hidden;target.setAttribute('aria-expanded',String(!box.hidden));return;}
    if(action==='composer-pc'){$('#content-upload').click();return;}
    if(action==='library-search'){librarySearchOpen=!librarySearchOpen;render();if(librarySearchOpen)document.querySelector('.library-filters input[type=search]')?.focus();return;}
    if(action==='library-history-sort'){libraryHistorySort={key:id,direction:libraryHistorySort.key===id?-libraryHistorySort.direction:1};const y=scrollY;if(await refreshLibrary())scrollTo(0,y);return;}
    if(action==='retry-module'){delete routeModules[id]?.error;render();return;}
    if(action==='retry-page'){routeLoadError=null;render();return;}
    if(action==='channel-details'){openChannelDetails(id);return;}
    if(action==='locate-channel'){
      const card=channelCard(id);
      card?.scrollIntoView({block:'center'});
      card?.focus({preventScroll:true});
      return;
    }
    if (action === 'retry-load') { target.disabled = true; try { await boot(); } finally { target.disabled = false; } return; }
    if (action === 'menu') { document.body.classList.toggle('menu-open'); return; }
    if (action === 'filter') {
     filter=id;clearTimeout(searchTimer);resetConversationCursor();
     if(pagedConversations(route)&&S.conversationPage){if(route==='comments')selectedConversation=null;else query='';await refreshConversationList();return;}
     if(route==='comments'){
      const wasSelected=selectedConversation;selectedConversation=null;commentListLimit=150;
      if(!wasSelected&&paintCommentList())return;
     }else{
      query='';
      if(route==='inbox'&&paintInboxList()){const input=$('#page-search');if(input)input.value='';return;}
     }
     render();return;
    }
    if(action==='clear-comment-channels'){
     commentChannels=null;selectedConversation=null;commentListLimit=150;resetConversationCursor();
     if(S.conversationPage)await refreshConversationList();else render();
     return;
    }
    if(action==='clear-comment-search'||action==='clear-comment-filters'){
     clearTimeout(searchTimer);query='';commentListLimit=150;resetConversationCursor();
     if(action==='clear-comment-filters'){filter='all';commentTags=[];commentTagsOpen=false;commentChannels=null;const picker=$('#comment-channel-picker');if(picker)picker.open=false;}
     if(S.conversationPage){
      const clearingSearch=action==='clear-comment-search',input=$('#page-search');
      if(clearingSearch&&input){input.value='';input.focus();}
      await refreshConversationList({search:clearingSearch});return;
     }
     if(action==='clear-comment-search'){
      const input=$('#page-search');if(input)input.value='';
      if(!paintCommentList())render();
      $('#page-search')?.focus();
     }else render();
     return;
    }
    if (action === 'toggle-zalo-guide') { const g = $('#zalo-guide-content'); if (g) g.style.display = g.style.display === 'none' ? 'block' : 'none'; return; }
    if (action === 'close-modal') { closeModal(); return; }
    if (action === 'new-content' || action === 'edit-content') { if(S.dashboardCompact){route='content';filter='all';history.replaceState(null,'','#content');await refresh();}await contentModal(id); return; }
    if (action === 'select-all-channels' || action === 'clear-all-channels') { $$('#content-form [name=channels]').forEach(input => input.checked = action === 'select-all-channels');updateComposerHints(); return; }
    if (action === 'schedule-preset') {
      const input = $('#content-form [name=scheduleAt]'), date = vnDate(); date.setDate(date.getDate() + Number(target.dataset.offset || 0));
      const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; input.value = `${day}T${target.dataset.time}`; return;
    }
    if (action === 'duplicate-content') {
      if(!await loadPublishingDetail('contents',id))return;
      const source = find('contents', id); if (!source) return; const copy = await api('/records/contents', { method: 'POST', body: { autoComment:source.autoComment,title: `Bản sao · ${source.title}`, caption: source.caption, type: source.type, visibility: source.visibility || 'public', campaignId: source.campaignId, productId: source.productId, mediaUrl: source.mediaUrl, channels: source.channels || [], variants: source.variants || {}, assets: source.assets || [], color: source.color || 'sage' } }); await refresh(); await contentModal(copy.id); toast('Đã tạo bản sao ở trạng thái nháp.'); return;
    }
    if (action === 'delete-content') {
      const content = find('contents', id); if (!content) return;
      const remotePosts = S.publications.filter(p => p.contentId === id && p.status === 'published' && p.mode === 'api' && S.providers[find('connections', p.connectionId)?.provider]?.delete);
      const counts = remotePosts.reduce((result, p) => { const provider = find('connections', p.connectionId)?.provider; result[provider] = (result[provider] || 0) + 1; return result; }, {});
      const targets = Object.entries(counts).map(([provider, count]) => `${count} bài ${S.providers[provider]?.label || provider}`).join(', ');
      const message = remotePosts.length ? `Xóa bài viết “${content.title}” khỏi hệ thống và xóa ${targets} trên nền tảng? Chỉ khi API xác nhận thành công, bản ghi trên web mới được xóa.` : `Xóa bài viết “${content.title}” khỏi hệ thống? Các tác vụ chưa đăng sẽ được hủy; bài trên nền tảng không hỗ trợ xóa từ web vẫn được giữ lại.`;
      if (!confirm(message)) return;
      const result = await api(`/records/contents/${id}`, { method: 'DELETE', body: { deleteRemote: remotePosts.length > 0 } }); await refresh(); const deleted = result.remoteDeletedByProvider || {}; const detail = Object.entries(deleted).map(([provider, count]) => `${count} bài ${S.providers[provider]?.label || provider}`).join(', '); toast(detail ? `Đã xóa bài viết khỏi hệ thống và xóa ${detail} trên nền tảng.` : 'Đã xóa bài viết khỏi hệ thống; không có bài nền tảng nào được xóa.'); return;
    }
    if (action === 'publish-mode') {
      const form = $('#content-form'), mode = target.dataset.mode; form.dataset.publishMode = mode;
      $$('.publish-mode', form).forEach(button => button.classList.toggle('active', button.dataset.mode === mode));
      $('.publish-schedule-panel', form)?.classList.toggle('hidden', mode !== 'schedule');
      const primary = $('#publish-primary'), published = form.dataset.published === 'true'; if (primary) { primary.value = mode === 'schedule' ? 'schedule' : published ? 'update' : 'now'; primary.innerHTML = `${icon(mode === 'schedule' ? 'calendar' : published ? 'edit' : 'send', 16)}<span>${mode === 'schedule' ? 'Lên lịch đăng' : published ? 'Cập nhật bài viết' : 'Đăng bài ngay'}</span>`; }
      if (mode === 'schedule') form.scheduleAt?.focus(); return;
    }
    const editMap = { 'customer': 'customers', 'product': 'products', 'campaign': 'campaigns', 'template': 'templates', 'knowledge': 'knowledge', 'workflow': 'workflows', 'task': 'tasks', 'connection': 'connections' };
    const edit = action.match(/^(new|edit)-(.+)$/); if (edit && editMap[edit[2]]) { const provider = target.dataset.provider; recordModal(editMap[edit[2]], id, provider ? { provider, name: S.providers[provider]?.label || provider, mode: S.providers[provider]?.publish ? 'api' : 'assisted' } : {}); return; }
    if (action === 'remove-asset') { draftAssets = draftAssets.filter(a => a !== id); $('#upload-list').innerHTML = assetPreviews(); $('#preview-media').innerHTML = composerCover({ assets: draftAssets });updateComposerHints(); return; }
    if(action==='comment-remove-media'){
     const conversationId=$('#reply-form')?.dataset.id;if(!conversationId)return;
     commentDraftMedia.set(conversationId,(commentDraftMedia.get(conversationId)||[]).filter(assetId=>assetId!==id));
     paintCommentDraftMedia(conversationId);return;
    }
    if (action === 'select-comment-post') { selectedCommentPost = id; selectedConversation = window.innerWidth > 980 ? (commentPostGroups().find(g => g.key === id)?.conversations[0]?.id || null) : null; render(); return; }
    if (action === 'back-comment-posts') { selectedConversation = null; selectedCommentPost = null; render(); return; }
    if (action === 'back-comments') { threadLayout.back(); return; }
    if(action==='comment-private-chat'){const source=find('conversations',id);if(!source)return;const cached=S.conversations.find(c=>c.id===source.privateConversationId||c.privateReplySourceId===source.id);target.disabled=true;target.setAttribute('aria-busy','true');try{const peer=cached||await api('/comments/conversations/'+encodeURIComponent(id)+'/private-chat',{method:'POST',body:{}});const existing=find('conversations',peer.id);if(existing)Object.assign(existing,peer);else S.conversations.push(peer);source.privateConversationId=peer.id;route='inbox';filter='all';query='';selectedConversation=peer.id;history.replaceState(null,'','#inbox');render();void refreshLiveInbox();}finally{target.disabled=false;target.removeAttribute('aria-busy');}return;}
    if(action==='comment-reply-current'){commentReplyTargets.set(id,'current');selectedConversation=id;render();$('#reply-form textarea')?.focus();return;}
    if(action==='comment-reply-target'){const c=find('conversations',$('#reply-form')?.dataset.id),choice=target.dataset.target;if(!c||!['parent','current'].includes(choice))return;if(choice==='parent'&&!commentContexts.get(c.id)?.parent?.id){toast('Chưa đọc được bình luận gốc.',true);return;}commentReplyTargets.set(c.id,choice);render();$('#reply-form textarea')?.focus();return;}
    if(action==='sync-comments'){
     if(commentSyncPending)return;
     commentSyncPending=true;render();
     try{const r=await api('/comments/sync',{method:'POST',body:{}});commentSyncAt=0;toast('Đã bắt đầu đồng bộ '+r.started+' kênh.');}
     finally{commentSyncPending=false;if(route==='comments')render();}
     return;
    }
    if (action === 'react-comment') { if(Date.now()<commentReactionSuppress)return;if(target.closest('.modal-backdrop'))closeModal();await toggleCommentLike(id);return; }
    if(action==='delete-comment'||action==='share-comment'){
     const message=S.messages.find(m=>m.id===id);
     if(!message||message.deletedAt||['share-comment','delete-comment'].some(a=>commentBusy(a,id))||commentLikePending.has(id))return;
     const deleting=action==='delete-comment';
     if(!deleting&&(message.sharedExternalId||['sending','unknown'].includes(message.shareStatus)))return;
     const c=find('conversations',message.conversationId),ch=find('connections',c?.connectionId);
     const platform=S.providers?.[ch?.provider]?.label||ch?.provider||'nền tảng';
     if(deleting&&!confirm(ch?.mode==='demo'?'Xóa bình luận mẫu này?':`Xóa bình luận này trên ${platform}? Thao tác không thể hoàn tác.`))return;
     await runCommentAction(action,id,async()=>{
      const result=await api(`/messages/${encodeURIComponent(id)}${deleting?'':'/share'}`,{method:deleting?'DELETE':'POST',...(deleting?{}:{body:{}})});
      const local=S.messages.find(m=>m.id===id);
      if(local)Object.assign(local,deleting?{deletedAt:result.deletedAt||new Date().toISOString()}:{sharedExternalId:result.id,shareStatus:'accepted'});
      await refresh();
      toast(deleting?'Đã xóa bình luận.':'Đã chia sẻ trên nền tảng.');
     });
     return;
    }
    if(action==='resolve-comment'){
     const c=find('conversations',id);if(!c)return;
     const status=c.status==='resolved'?'open':'resolved';
     await runCommentAction(action,id,async()=>{
      const updated=await api('/conversations/'+encodeURIComponent(id),{method:'PATCH',body:{status,version:c.version,...(status==='resolved'?{unread:false}:{})}});
      if(updated)S.conversations=S.conversations.map(c=>c.id===id?{...c,...updated}:c);
      toast(status==='resolved'?'Đã hoàn tất bình luận.':'Đã mở lại bình luận.');
     });
     return;
    }
    if (action === 'toggle-content-asset') { const adding = !draftAssets.includes(id); draftAssets = adding ? [...draftAssets, id] : draftAssets.filter(a => a !== id); target.classList.toggle('selected', draftAssets.includes(id)); if (adding) syncContentType(find('assets', id)); $('#upload-list').innerHTML = assetPreviews(); $('#preview-media').innerHTML = composerCover({ assets: draftAssets }); return; }
    if (action === 'upload-media') { chooseUpload(); return; }
    if (action === 'show-connections') { navigate('settings'); return; }
    if (action === 'profile') { navigate('settings'); filter = 'workspace'; render(); return; }
    if(action==='dashboard-calendar-prev'||action==='dashboard-calendar-next'){dashboardCalendarOffset=action==='dashboard-calendar-prev'?-1:0;render();return;}
    if(action==='dashboard-day-toggle'||action==='calendar-day-toggle'){const expanded=action==='dashboard-day-toggle'?expandedDashboardDays:expandedCalendarDays;expanded.has(id)?expanded.delete(id):expanded.add(id);render();return;}
    if (action === 'prev-month' || action === 'next-month') { calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + (action === 'prev-month' ? -1 : 1), 1); render(); return; }
    if (action === 'today') { calendarDate = vnDate(); render(); return; }
    if (action === 'job-list') { jobsModal(S.publishingCompact?(accessAllowed(S.user,'menu.content')?(await api('/publications/jobs')).publications:[]):[...S.publications]); return; }
    if(action==='copy-plan-open'){route='content';filter='copy';history.replaceState(null,'','#content');render();window.dispatchEvent(new CustomEvent('copy:open-plan',{detail:{id}}));return;}
    if (action === 'content-jobs') { if(!await loadPublishingDetail('contents',id))return; jobsModal(S.publications.filter(p => p.contentId === id)); return; }
    if (action === 'day-jobs') { jobsModal(S.publications.filter(p => calendarMatches(p,calendarSelection)&&calendarChannelMatches([p.connectionId],calendarChannels)&&vnDate(p.scheduleAt).toDateString() === new Date(id).toDateString())); return; }
    if(action==='publication-metrics'){await api(`/publications/${id}/metrics`,{method:'POST'});await refresh();await publicationDetail(id);return;}
    if (action === 'publication') { await publicationDetail(id); return; }
    if (action === 'copy-caption') { await navigator.clipboard.writeText(find('publications', id).caption); toast('Đã sao chép caption.'); return; }
    if (action === 'open-platform') { const urls = { facebook: 'https://www.facebook.com/', facebook_personal: 'https://www.facebook.com/', instagram: 'https://www.instagram.com/', threads: 'https://www.threads.net/', tiktok: 'https://www.tiktok.com/tiktokstudio/upload', youtube: 'https://studio.youtube.com/', zalo: 'https://oa.zalo.me/', zalo_personal: 'https://chat.zalo.me/', x: 'https://x.com/compose/post', reddit: 'https://www.reddit.com/submit', mastodon: 'https://mastodon.social/', tumblr: 'https://www.tumblr.com/', bluesky: 'https://bsky.app/', meta_business: 'https://business.facebook.com/', google_business: 'https://business.google.com/', blogger: 'https://www.blogger.com/', devto: 'https://dev.to/new' }; window.open(urls[id] || 'https://www.facebook.com/', '_blank', 'noopener'); return; }
    if (action === 'retry-publication' || action === 'cancel-publication' || action === 'publish-now') { await api(`/publications/${id}/action`, { method: 'POST', body: { action: action === 'retry-publication' ? 'retry' : action === 'publish-now' ? 'publish_now' : 'cancel' } }); await refresh(); await publicationDetail(id); toast(action === 'publish-now' ? 'Đã chuyển tác vụ sang đăng ngay.' : 'Đã cập nhật tác vụ.'); return; }
    if (action === 'delete-remote-publication') { const p = find('publications', id), ch = find('connections', p?.connectionId); if (!p || !ch) return; const unpublish = S.providers[ch.provider]?.deleteMode === 'unpublish'; if (!confirm(unpublish ? `Gỡ bài “${p.title}” khỏi DEV.to công khai và chuyển về bản nháp?` : `Xóa vĩnh viễn bài “${p.title}” trên ${connectionName(ch)}? Thao tác này không thể hoàn tác.`)) return; await api(`/publications/${id}/action`, { method: 'POST', body: { action: 'delete_remote' } }); await refresh(); await publicationDetail(id); toast(unpublish ? `Đã gỡ xuất bản bài trên ${connectionName(ch)}.` : `Đã xóa bài trên ${connectionName(ch)}.`); return; }
    if(action==='conversation-page'){await changeConversationPage(S.conversationPage?.[id]);return;}
    if(action==='more-comments'){commentListLimit+=150;render();return;}
    if(action==='older-chat'){await loadOlderChat(id);return;}
    if(action==='dashboard-order'){await openOrderEditor(id);return;}
    if (action === 'open-conversation') {
      const thread=find('conversations',id);
      const destination=(thread?.kind||target.dataset.conversationKind)==='comment'?'comments':'inbox';
      const unread=(destination==='comments'&&thread?(commentListModel().groupById.get(id)?.conversations||[thread]):[thread])
        .filter(c=>c?.unread);
      threadLayout.open(id,destination);
      closeModal();selectedConversation=id;route=destination;
      if(location.hash!=='#'+route)location.hash=route;
      render();
      const read=new Map();
      await Promise.all(unread.map(async c=>{
        const path='/chat/conversations/'+encodeURIComponent(c.id);
        let updated;
        try{updated=await api(path+'/read',{method:'POST',body:{}});}
        catch(error){
          if(error.status!==404)throw error;
          try{updated=await api('/conversations/'+encodeURIComponent(c.id),{method:'PATCH',body:{unread:false,version:c.version}});}
          catch(conflict){if(conflict.status!==409)throw conflict;updated=(await api(path+'/live?limit=1')).conversation;}
        }
        read.set(c.id,updated);
      }));
      if(read.size){
        S.conversations=S.conversations.map(c=>read.has(c.id)&&read.get(c.id)?.version>=c.version?{...c,...read.get(c.id)}:c);
        if(S.conversationPage)await refreshInbox(true);else if(activeThreadId()===id)render();
      }
      return;
    }
    if (action === 'back-inbox') { threadLayout.back(); return; }
    if (action === 'resolve-chat' || action === 'pending-chat') { const c = find('conversations', id); await api(`/conversations/${id}`, { method: 'PATCH', body: { status: action === 'pending-chat' ? 'pending' : c.status === 'resolved' ? 'open' : 'resolved', version: c.version } }); await refresh(); toast('Đã cập nhật hội thoại.'); return; }
    if(action==='comment-library'){await openCommentLibrary();return;}
    if(action==='comment-template-block'){useCommentTemplate(id);return;}
    if (action === 'reply-templates' && route==='comments') { openCommentTemplates();return; }
    if (action === 'reply-templates') { if(!await loadChatResources('replies'))return;modal('Chọn mẫu trả lời', S.templates.map(t => `<div class="doc-line"><h3>${e(t.name)}</h3><p>${e(t.text)}</p>${btn('Dùng mẫu này', 'use-template', 'copy', 'small', t.id)}</div>`).join('') || empty('Chưa có mẫu', 'Thêm mẫu trong Cài đặt → Tri thức & mẫu.')); return; }
    if (action === 'use-template') { const template = find('templates', id); const conv = find('conversations', $('#reply-form')?.dataset.id); const customer = find('customers', conv?.customerId); const text = template.text.replaceAll('{{name}}', customer?.name || 'bạn'); closeModal(); $('#reply-form textarea').value = text; $('#reply-form textarea').focus(); return; }
    if (action === 'demo-message') { modalKind = 'demo-message'; modal('Tạo tương tác mẫu', `<form id="demo-message-form"><div class="form-error"></div>${select('Kênh mẫu', 'connectionId', S.connections.filter(c => c.mode === 'demo').map(c => [c.id, c.name]), '')}${select('Khách hàng', 'customerId', S.customers.filter(c => !c.mergedInto).map(c => [c.id, c.name]), '')}${select('Loại tương tác', 'kind', [['message', 'Tin nhắn'], ['comment', 'Bình luận']], 'message')}${select('Sản phẩm liên quan', 'productId', [['', 'Không chọn'], ...S.products.map(p => [p.id, p.name])], '')}${area('Nội dung khách gửi', 'text', '', 'required')}<p class="help-text">Chỉ tạo dữ liệu trải nghiệm trên máy; không gửi tin nhắn cho ai.</p></form>`, formFooter('Tạo tương tác', 'demo-message-form')); return; }
    if (action === 'new-order') { closeModal(); orderModal(id); return; }
    if (action === 'remove-order-item') { orderItems = orderItems.filter(i => i.productId !== id); renderOrderItems(); return; }
    if (action === 'order-detail') { orderDetail(id); return; }
    if (action === 'confirm-order' || action === 'cancel-order') { await api(`/orders/${id}/action`, { method: 'POST', body: { action: action === 'confirm-order' ? 'confirm' : 'cancel' } }); await refresh(); orderDetail(id); toast(action === 'confirm-order' ? 'Đã xác nhận đơn và giữ tồn.' : 'Đã hủy đơn và giải phóng hàng giữ.'); return; }
    if (action === 'new-shipment') { shipmentModal(id); return; }
    if (action === 'shipment-detail') { shipmentDetail(id); return; }
    if (action === 'payment' || action === 'refund') { modalKind = action === 'payment' ? 'pay' : 'refund'; modalRecord = find('orders', id); modal(action === 'payment' ? 'Ghi nhận đã nhận tiền' : 'Ghi nhận hoàn tiền', `<form id="payment-form"><div class="form-error"></div>${field('Số tiền thực tế (₫)', 'amount', action === 'payment' ? modalRecord.total - modalRecord.paid : modalRecord.paid, 'number', `min="1" max="${action === 'payment' ? modalRecord.total - modalRecord.paid : modalRecord.paid}" required`)}${field('Mã giao dịch / lý do *', 'reference', '', 'text', 'required')}${action==='payment'&&modalRecord.conversationId?`<details><summary>Đối soát biên lai từ Chat</summary><label>Tin nhắn ảnh<select class="input" name="receiptMessageId" disabled><option value="">Đang tải ảnh từ Chat…</option></select></label><button type="button" class="btn small" data-action="scan-order-receipt" disabled>Đọc số tiền từ ảnh</button><p id="receipt-ocr-result" role="status" class="help-text"></p>${field('Số tiền đọc từ biên lai (₫)','receiptAmount','','number','min="1" step="1"')}<p class="help-text">Nhập số tiền đọc từ ảnh sau khi kiểm tra giao dịch trong tài khoản nhận.</p></details>`:''}<div class="notice">${icon('wallet', 18)}Chỉ ghi nhận sau khi bạn đã kiểm tra giao dịch thực tế. Thao tác này không chuyển tiền qua ngân hàng.</div></form>`, formFooter('Xác nhận ghi sổ', 'payment-form'));
      const receipts=document.querySelector('#payment-form [name=receiptMessageId]');
      if(receipts)receipts.addEventListener('change',()=>{
        const form=receipts.form;
        form.elements.receiptAmount.value='';
        form.querySelector('#receipt-ocr-result').textContent='';
        form.querySelector('[data-action=scan-order-receipt]').disabled=!receipts.value;
      });
      if(receipts)api('/orders/'+encodeURIComponent(id)+'/receipt-messages').then(rows=>{
        receipts.innerHTML='<option value="">'+(rows.length?'Chọn ảnh biên lai':'Chưa có ảnh phù hợp')+'</option>'+rows.map(row=>`<option value="${e(row.id)}">${e(date(row.createdAt)+' '+time(row.createdAt)+(row.text?' · '+row.text:''))}</option>`).join('');
        receipts.disabled=!rows.length;
      }).catch(error=>{receipts.options[0].textContent=error.message;});
      return; }
    if(action==='scan-order-receipt'){
      const form=target.closest('form'),receipt=form.elements.receiptMessageId,amount=form.elements.receiptAmount;
      const result=form.querySelector('#receipt-ocr-result'),messageId=receipt.value;
      target.disabled=true;
      result.textContent='Đang đọc số tiền trên ảnh…';
      try{
        const scan=await api('/orders/'+encodeURIComponent(modalRecord.id)+'/receipt-ocr',{
          method:'POST',body:{messageId},signal:AbortSignal.timeout(25000)
        });
        if(!form.isConnected||receipt.value!==messageId)return;
        if(scan.amount===null){result.textContent=scan.reason;return;}
        amount.value=scan.amount;
        result.textContent=scan.amount===Number(form.elements.amount.value)
          ? 'Số tiền đọc từ ảnh khớp số tiền ghi sổ. Kiểm tra giao dịch trước khi xác nhận.'
          : 'Số tiền đọc từ ảnh lệch số tiền ghi sổ. Kiểm tra lại giao dịch.';
      }catch(error){if(form.isConnected&&receipt.value===messageId)result.textContent=error.message;}
      finally{target.disabled=!receipt.value;}
      return;
    }
    if (action === 'settle') { modalKind = 'settle'; modalRecord = find('shipments', id); modal('Đối soát COD', `<form id="settle-form"><div class="form-error"></div><p class="help-text" style="margin-bottom:15px">Dự kiến: thu hộ ${money(modalRecord.cod)} − phí ${money(modalRecord.fee)} = ${money(Math.max(0, modalRecord.cod - modalRecord.fee))}.</p>${field('Tiền thực về shop (₫)', 'amount', Math.max(0, modalRecord.cod - modalRecord.fee), 'number', 'min="0" required')}${field('Tham chiếu quyết toán', 'reference', '', 'text', 'required')}<p class="help-text">Số lệch sẽ được đánh dấu cần đối soát. Chỉ xác nhận sau khi tiền đã về.</p></form>`, formFooter('Ghi nhận đối soát', 'settle-form')); return; }
    if (action === 'return-order') { modalKind = 'return'; modalRecord = find('orders', id); modal('Nhận hàng hoàn', `<form id="return-form"><div class="form-error"></div>${modalRecord.items.map(i => { const done = S.returns.filter(r => r.orderId === id).flatMap(r => r.items).filter(r => r.productId === i.productId).reduce((a, r) => a + r.quantity, 0); return `<div class="doc-line">${field(e(i.name) + ` (đã hoàn ${done}/${i.quantity})`, 'qty_' + i.productId, 0, 'number', `min="0" max="${i.quantity - done}"`)}<label class="check-label"><input type="checkbox" name="restock_${i.productId}" checked>Hàng bán được, nhập lại tồn</label></div>`; }).join('')}${area('Lý do hoàn *', 'reason', '', 'required')}<p class="help-text">Không tự hoàn tiền khi nhận hàng. Ghi giao dịch hoàn tiền riêng sau khi xử lý thực tế.</p></form>`, formFooter('Nhận & cập nhật tồn', 'return-form')); return; }
    if (action === 'quote-shipping') { const f = $('#shipment-form'); target.disabled = true; const r = await api('/shipping/quote', { method: 'POST', body: { orderId: modalRecord.id, toDistrict: f.toDistrict.value, toWard: f.toWard.value } }); f.fee.value = r.data?.total || 0; toast('Báo phí GHN: ' + money(r.data?.total)); return; }
    if (action === 'print-label') { const s = find('shipments', id), o = find('orders', s.orderId), c = find('customers', o.customerId); modal('Phiếu giao hàng nội bộ', `<div class="print-label"><strong>${e(S.settings.name)}</strong><h2>${e(s.tracking || o.code)}</h2><p>${s.carrier === 'demo' ? 'PHIẾU MẪU — KHÔNG GỬI HÀNG' : 'PHIẾU NỘI BỘ — KHÔNG THAY NHÃN HÃNG'}</p><hr><p><strong>Người nhận:</strong> ${e(c?.name)}</p><p>${e(o.phone)}</p><p>${e(o.address)}</p><hr>${o.items.map(i => `<p>${i.quantity} × ${e(i.name)}</p>`).join('')}<hr><h3>Thu hộ: ${money(s.cod)}</h3><p>Đơn ${e(o.code)}</p></div>`, btn('In phiếu', 'print', 'note', 'primary')); return; }
    if (action === 'print') { window.print(); return; }
    if (action === 'customer-detail') { customerDetail(id); return; }
    if (action === 'merge-customer') {
      const customer=find('customers',id);
      const preview=await api('/customers/merge?source='+encodeURIComponent(id));
      const choices=preview.matches.filter(row=>!row.conflict);
      const blocked=preview.matches.filter(row=>row.conflict);
      modal('Gộp hồ sơ khách',`<p><strong>${e(customer.name)}</strong> · ${preview.conversations} hội thoại · ${preview.orders} đơn</p>${blocked.map(row=>`<p class="help-text">${e(row.name)} · ${e(row.conflict)}</p>`).join('')}${choices.length?`<form id="merge-form" data-source="${e(id)}" data-version="${e(preview.version)}"><div class="form-error" role="alert"></div><label>Hồ sơ đích<select name="target" class="input" required><option value="">Chọn hồ sơ</option>${choices.map(row=>`<option value="${e(row.id)}" data-version="${e(row.version)}">${e(row.name+' · '+(row.phone||'')+' · Khớp '+row.matchedBy)}</option>`).join('')}</select></label><label class="check-label"><input type="checkbox" name="confirm" required>Tôi đã xác minh đây là cùng một khách hàng</label></form>`:'<p>Chưa có hồ sơ đủ điều kiện gộp theo SĐT hoặc Zalo ID.</p>'}`,choices.length?formFooter('Duyệt gộp', 'merge-form'):'');
      return;
    }
    if (action === 'import-customers') { modal('Nhập khách hàng từ JSON', `<form id="import-form"><div class="form-error"></div><p class="help-text" style="margin-bottom:15px">Dán mảng tối đa 1.000 khách. Trùng số điện thoại sẽ bỏ qua. Không tự bật đồng ý marketing.</p>${area('Dữ liệu', 'rows', '[\n  {"name":"Tên khách","phone":"0900000000","email":"","address":""}\n]', 'required style="min-height:210px"')}<div id="import-result"></div></form>`, formFooter('Nhập khách hàng', 'import-form')); return; }
    if (action === 'new-connection' || action === 'edit-connection') { modalKind = 'connections'; modalRecord = action === 'edit-connection' ? find('connections', id) : null; const initialProvider = modalRecord?.provider || target.dataset.provider || 'zalo_personal', initialMode = (modalRecord?.mode==='assisted'?'assisted':'api'); modal(modalRecord ? 'Sửa kênh kết nối' : 'Thêm kênh mới', `<form id="record-form"><div class="form-error"></div>${select('Nền tảng', 'provider', Object.entries(S.providers).map(([k, v]) => [k, v.label]), initialProvider)}<p class="help-text" id="provider-hint" style="margin-top:-10px;margin-bottom:15px">${e(S.providers[initialProvider].hint)}${initialProvider === 'zalo_personal' ? ` <a href="#" data-action="toggle-zalo-guide" style="color:var(--primary);text-decoration:none" title="Xem hướng dẫn chi tiết">${icon("help", 15)}</a>` : ''}</p><div id="zalo-guide-content" style="display:none;background:var(--surface-sunken);padding:12px;border-radius:8px;margin-top:-5px;margin-bottom:15px;font-size:13px"><p style="margin:0 0 8px 0;font-weight:600">Cách lấy Cookie Zalo Web:</p><ol style="margin:0;padding-left:20px;line-height:1.5"><li>Mở tab mới, vào <strong>chat.zalo.me</strong> và đăng nhập.</li><li>Bấm <strong>F12</strong> mở DevTools &gt; chọn tab <strong>Network</strong>.</li><li>Bấm <strong>F5</strong> tải lại trang.</li><li>Bấm vào một request bất kỳ (ví dụ: <code>sticker_detail</code>, <code>poll</code>...).</li><li>Bên phải chọn tab <strong>Headers</strong> &gt; <strong>Request Headers</strong>.</li><li>Tìm dòng <strong>cookie:</strong>, chuột phải vào giá trị dài ngoằng đó chọn <strong>Copy value</strong> rồi dán vào ô Token bên dưới.</li></ol></div>${field('Tên hiển thị (Tự do)', 'name', modalRecord?.name || S.providers[initialProvider].label, 'text', 'required')}${select('Chế độ', 'mode', [['api', 'API thực tế'], ['assisted', 'Hỗ trợ đăng thủ công']], initialMode)}<div class="api-fields ${initialMode === 'api' ? '' : 'hidden'}">${field('Access Token / API Key / Zalo Cookie (Tùy kênh)', 'token', '', 'password', 'autocomplete="new-password" placeholder="Token hoặc mật khẩu ứng dụng (Bluesky)..."')}${field('Tài khoản cần kết nối (handle hoặc ID)', 'expectedAccount', modalRecord?.expectedAccount || '', 'text', 'autocomplete="off"')}${field('Liên kết hồ sơ', 'profileUrl', modalRecord?.profileUrl || '', 'url')}${field('Account ID / Page ID (Tùy kênh)', 'accountId', modalRecord?.accountId || '', 'text', 'placeholder="ID..."')}${field('Cấu hình API bổ sung (JSON)', 'config', modalRecord?.config || '', 'text', 'placeholder="{}"')}</div></form>`, formFooter(modalRecord ? 'Lưu thay đổi' : 'Thêm kênh', 'record-form')); return; }
    if (Object.hasOwn(connectionActionEndpoint,action)) { await runConnectionCheck(id,action); return; }
    if (action === 'disconnect-connection') { const connection = find('connections', id); if (!connection) return; modalRecord = connection; modal('Ngắt kết nối nền tảng', `<div class="stack"><p>Bạn có chắc muốn ngắt kết nối <strong>${e(connectionIdentity(connection,connectionPlatform(connection)).label)}</strong>?</p><div class="notice">Token và thông tin xác thực lưu trên máy sẽ bị xóa. Các lịch đăng chưa chạy của kênh sẽ bị hủy; nội dung, bài đã đăng và lịch sử hội thoại vẫn được giữ để truy vết.</div></div>`, `${btn('Hủy', 'close-modal')}${btn('Ngắt kết nối', 'confirm-disconnect-connection', 'close', 'danger', connection.id)}`); return; }
    if (action === 'confirm-disconnect-connection') { target.disabled = true; await api(`/records/connections/${id}`, { method: 'DELETE', body: {} }); closeModal(); await refresh(); toast('Đã ngắt kết nối nền tảng và xóa thông tin xác thực cục bộ.'); return; }
    if (action === 'delete-connection') { const connection = find('connections', id); if (!connection) return; modalRecord = connection; modal('Xóa kết nối', `<div class="stack"><p>Xóa <strong>${e(connectionIdentity(connection,connectionPlatform(connection)).label)}</strong> khỏi danh sách kênh?</p><div class="notice">Kết nối sẽ bị ẩn khỏi Cài đặt và không thể chọn để đăng bài. Lịch sử nội dung và hội thoại vẫn được giữ để truy vết.</div></div>`, `${btn('Hủy', 'close-modal')}${btn('Xóa kết nối', 'confirm-delete-connection', 'close', 'danger', connection.id)}`); return; }
    if (action === 'confirm-delete-connection') { target.disabled = true; await api(`/records/connections/${id}`, { method: 'DELETE', body: { remove: true } }); closeModal(); await refresh(); toast('Đã xóa kết nối khỏi danh sách.'); return; }
    if (action === 'oauth-help') { const provider = target.dataset.provider, config = S.oauthConfiguration?.[provider], missing = config?.missing || []; modal('Chưa đủ cấu hình OAuth', `<div class="stack"><p>Để kết nối <strong>${e(S.providers[provider]?.label || provider)}</strong>, thêm các biến sau vào file <span class="mono">.env</span> rồi khởi động lại máy chủ:</p><div class="notice"><strong>${e(missing.join('\n'))}</strong></div>${config?.callback ? `<p class="help-text">Callback cần khai báo tại nền tảng:<br><span class="mono">${e(config.callback)}</span></p>` : ''}</div>`, btn('Đóng', 'close-modal', '', 'primary')); return; }
    if (action === 'quick-oauth' || action === 'oauth-connect' || action==='oauth-continue') {
      target.style.opacity = '0.5'; const provider = target.dataset.provider; let connection = id ? find('connections', id) : S.connections.find(c => !c.deletedAt && c.provider === provider && c.status !== 'connected');
      if (!connection) { const p = S.providers[provider]; connection = await api('/records/connections', { method: 'POST', body: { name: p.label, provider, mode: p.publish ? 'api' : 'assisted' } }); }
      const result = await api(`/connections/${connection.id}/oauth/start`, { method: 'POST', body: {} }); location.assign(result.url); return;
    }
    if (action === 'sync-zalo' || action === 'sync-zalo-older') {
      const previousHTML=target.innerHTML;
      target.disabled = true; target.innerHTML = 'Đang đồng bộ...';
      try {
        const r = await api(`/connections/${id}/sync-zalo`, { method: 'POST', body: { older: action === 'sync-zalo-older' } });
        toast(r.message || 'Đã đồng bộ xong.');
        await refresh();
      } catch (e) { toast('Lỗi: ' + e.message, true); }
      finally { if(target.isConnected){target.disabled=false;target.innerHTML=previousHTML;} }
      return;
    }
    if (action === 'disconnect-zalo') {
      if (!confirm('Bạn có chắc chắn muốn hủy kết nối Zalo này không?')) return;
      target.disabled = true; target.innerHTML = 'Đang hủy...';
      try {
        const r = await api(`/connections/${id}/disconnect-zalo`, { method: 'POST', body: {} });
        toast(r.message || 'Đã hủy kết nối.');
        await refresh();
      } catch (e) { toast('Lỗi: ' + e.message, true); }
      return;
    }
    if (action === 'quick-zalo-qr') {
      target.style.opacity = '0.5';
      try {
        let c = id ? S.connections.find(x => x.id===id&&x.provider==='zalo_personal') : S.connections.find(x => x.provider === 'zalo_personal' && x.status !== 'connected');
        if(id&&!c)throw Error('Không tìm thấy kết nối Zalo cần khôi phục.');
        if(id&&c.status==='connected'&&c.listenerState==='listening')throw Error('Kênh Zalo đang nhận tin.');
        if (!c) {
          c = await api('/records/connections', { method: 'POST', body: { name: 'Zalo cá nhân', provider: 'zalo_personal', mode: 'api', status: 'pending' } });
        }
        const channelId = c.id;
        const r = await api(`/connections/${encodeURIComponent(channelId)}/zalo-qr`, { method: 'POST', body: {} });
        const imgSrc = r.image.startsWith('data:') ? r.image : 'data:image/png;base64,' + r.image;
        modal('Quét mã QR Zalo', `<div style="text-align:center;padding:15px"><p>Mở ứng dụng Zalo trên điện thoại và quét mã bên dưới để kết nối với hệ thống.</p><img src="${imgSrc}" id="zalo-qr-img" style="max-width:250px;border-radius:10px;margin:20px auto;display:block;border:1px solid var(--line)"><p class="muted small">Nếu mã QR hết hạn (khoảng 1-2 phút), hãy đóng hộp thoại và tạo lại mã mới.</p></div>`);
        const checkInterval = setInterval(async () => {
          if (!$('#zalo-qr-img')) { clearInterval(checkInterval); return; }
          try {
            const state = await api('/state');
            const conn = state.connections.find(x => x.id === channelId);
            if (conn?.status==='connected'&&conn.listenerState==='listening') {
              clearInterval(checkInterval);
              S = state;
              closeModal();
              toast('Đã kết nối Zalo thành công!');
              render();
            }
          } catch (e) { }
        }, 2500);
      } catch (e) { toast('Lỗi: ' + e.message, true); }
      finally { target.style.opacity = '1'; }
      return;
    }
    if (action === 'ai-config' || action === 'shipping-config') { modalKind = action === 'ai-config' ? 'ai' : 'shipping'; modal(action === 'ai-config' ? 'Cấu hình AI' : 'Cấu hình GHN', `<form id="integration-form"><div class="form-error"></div>${field('API token (để trống = giữ nguyên)', 'token', '', 'password', 'autocomplete="new-password"')}${action === 'ai-config' ? field('Model ID bạn có quyền sử dụng', 'model', S.integrations.aiModel || '', 'text', 'required') : field('GHN Shop ID', 'shopId', '', 'text', 'required')}<p class="help-text">Khóa lưu mã hóa phía máy chủ, không gửi lại trình duyệt. Các yêu cầu thực tế có thể phát sinh phí nhà cung cấp.</p></form>`, formFooter('Lưu cấu hình', 'integration-form')); return; }
    if(action==='ai-reply'&&route==='comments'){
     const form=$('#reply-form');if(form?.dataset.id!==id)return;
     const original=form.elements.text.value,targetType=form.elements.replyTarget.value;
     await runCommentAction(action,id,async()=>{
      const result=await api('/comments/conversations/'+encodeURIComponent(id)+'/suggest',{method:'POST',body:{replyTarget:targetType}});
      const current=$('#reply-form');
      if(route!=='comments'||current?.dataset.id!==id)return;
      if(current.elements.text.value!==original||current.elements.replyTarget.value!==targetType){toast('Bản nháp đã thay đổi. Bấm Gợi ý AI để tạo lại.');return;}
      current.elements.text.value=result.text;
      current.elements.text.dispatchEvent(new Event('input',{bubbles:true}));
      toast('Đã tạo bản nháp AI. Kiểm tra trước khi gửi.',false,{connectionName:result.connectionName});
     });
     return;
    }
    if (action === 'ai-content' || action === 'ai-reply') {
      if (action === 'ai-reply') {
        const form=$('#reply-form'),conversationId=id||form?.dataset.id;
        if(!conversationId||form?.dataset.id!==conversationId)return;
        const original=form.elements.text.value;
        target.disabled=true;
        const r=await api('/chatbot/conversations/'+encodeURIComponent(conversationId)+'/suggest',{method:'POST',body:{}});
        const current=$('#reply-form');
        if(route!=='inbox'||current?.dataset.id!==conversationId)return;
        if(r.needsStaff){toast(r.reason,true);return;}
        if(current.elements.text.value!==original){toast('Bản nháp đã thay đổi. Bấm Gợi ý AI để tạo lại.');return;}
        current.elements.text.value=r.text;
        current.elements.text.dispatchEvent(new Event('input',{bubbles:true}));
        for(const assetId of r.assetIds||[])attachLibraryMedia(conversationId,assetId);
        render();
        toast('Đã chọn mẫu trả lời. Kiểm tra bản nháp trước khi gửi.',false,{connectionName:r.connectionName});
        return;
      }
      if (!S.integrations.ai) { toast('Cấu hình API key và model ở Cài đặt → AI & vận chuyển để dùng AI.', true); return; } target.disabled = true;
      const text = action === 'ai-content' ? $('#content-form textarea[name=caption]').value : $('#reply-form textarea').value;
      const prompt = action === 'ai-content' ? `Soạn caption tiếng Việt ngắn, tự nhiên, kèm hashtag phù hợp cho: ${$('#content-form input[name=title]').value}. Bản nháp hiện có: ${text}` : `Soạn câu trả lời phù hợp cho tin nhắn mới nhất của khách. ${text ? 'Nhân viên ghi chú: ' + text : ''}`;
      const r = await api('/ai/draft', { method: 'POST', body: { kind: action === 'ai-content' ? 'content' : 'reply', prompt, ...(id ? { conversationId: id } : {}) } });
      const fieldEl = action === 'ai-content' ? $('#content-form textarea[name=caption]') : $('#reply-form textarea'); if (fieldEl) { fieldEl.value = r.text; fieldEl.dispatchEvent(new Event('input', { bubbles: true })); toast('Đã tạo bản nháp AI. Kiểm tra trước khi dùng.'); } return;
    }
    if (action === 'test-workflow') { modalKind = 'workflow-test'; modalRecord = find('workflows', id); modal('Thử quy tắc', `<form id="workflow-test-form"><div class="form-error"></div>${area('Nội dung sự kiện thử', 'text', 'Khách hỏi giá sản phẩm')}<div id="workflow-test-result"></div></form>`, formFooter('Chạy thử', 'workflow-test-form')); return; }
    if (action === 'new-user') { modalKind = 'user'; modal('Thêm thành viên', `<form id="user-form"><div class="form-error"></div>${field('Tên', 'name', '', 'text', 'required')}${field('Email', 'email', '', 'email', 'required')}${field('Mật khẩu ban đầu', 'password', '', 'password', 'required minlength="10" autocomplete="new-password"')}${select('Vai trò', 'role', [['manager', 'Quản lý'], ['editor', 'Biên tập nội dung'], ['support', 'CSKH / bán hàng'], ['warehouse', 'Kho / vận chuyển'], ['viewer', 'Chỉ xem']], 'support')}</form>`, formFooter('Thêm thành viên', 'user-form')); return; }
    if (action === 'toggle-user') { const u = S.users.find(u => u.id === id); await api(`/users/${id}`, { method: 'PATCH', body: { active: !u.active } }); await refresh(); toast('Đã cập nhật quyền đăng nhập.'); return; }
    if (action === 'password') { modal('Đổi mật khẩu', `<form id="password-form"><div class="form-error"></div>${field('Mật khẩu hiện tại', 'current', '', 'password', 'required autocomplete="current-password"')}${field('Mật khẩu mới (ít nhất 10 ký tự)', 'password', '', 'password', 'required minlength="10" autocomplete="new-password"')}</form>`, formFooter('Đổi mật khẩu', 'password-form')); return; }
    if (action === 'logout') { await disableDeviceNotifications(); await api('/logout', { method: 'POST', body: {} }); S = null; await boot(); return; }
    if (action === 'retry-notifications') { openNotifications(); return; }
    if (action === 'notifications') { openNotifications(); return; }
    if (action === 'open-notification') { closeModal();target.closest('.toast')?.remove();filter='all';query='';commentChannels=null; const conv = target.dataset.conv,message=target.dataset.message; if (conv) { selectedConversation = conv;notificationMessage=message||null;route = S.conversations.find(c => c.id === conv)?.kind === 'comment'||target.dataset.notificationRoute==='comments' ? 'comments' : 'inbox';const u=new URL(location.href);u.searchParams.set('conversation',conv);if(message)u.searchParams.set('message',message);else u.searchParams.delete('message');u.hash=route;history.pushState(null,'',u); } else {route = target.dataset.notificationRoute || 'dashboard';location.hash = route;} render(); return; }
    if (action === 'read-notifications') { await notificationFeed.markRead(); paintNotifications(); return; }
    if (action === 'backup') { target.disabled = true; const r = await api('/backup', { method: 'POST', body: {} }); modal('Đã tạo bản sao database', `<p class="small">${e(r.name)}</p><p class="help-text" style="margin-top:15px">${e(r.note)}</p>`); return; }
    if (action === 'export') { const res = await fetch('/api/export'); if (!res.ok) { const r = await res.json(); throw new Error(r.error); } const blob = await res.blob(); downloadBlob(blob, 'moc-export-' + new Date().toISOString().slice(0, 10) + '.json'); toast('Đã xuất dữ liệu không chứa khóa bí mật.'); return; }
    if (action === 'audit') { const rows = await api('/audit'); modal('Nhật ký hoạt động', rows.map(r => `<div class="audit-row"><div class="row between"><strong>${e(r.action)}</strong><span class="muted">${date(r.created_at)} ${time(r.created_at)}</span></div><p class="muted">${e(S.users.find(u => u.id === r.actor)?.name || r.actor)} · ${e(r.entity)}</p></div>`).join('') || empty('Chưa có hoạt động', 'Nhật ký được ghi khi bạn làm việc.')); return; }
  } catch (err) { toast(err.message, true); } finally { target.disabled = false; paintNotifications(); }
});
function downloadBlob(blob, name) { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
document.addEventListener('keydown',event=>{const cover=event.target.closest('.card-cover[data-action="open-published-content"]');if(cover&&event.target===cover&&['Enter',' '].includes(event.key)){event.preventDefault();cover.click();}});
document.addEventListener('input',event=>{
 const el=event.target;if(!el.matches('[data-library-date]'))return;
 const before=el.value.slice(0,el.selectionStart).replace(/\D/g,'').length,digits=el.value.replace(/\D/g,'').slice(0,6);
 el.value=[digits.slice(0,2),digits.slice(2,4),digits.slice(4,6)].filter(Boolean).join('/');
 let caret=0,count=0;while(caret<el.value.length&&count<before){if(/\d/.test(el.value[caret]))count++;caret++;}el.setSelectionRange(caret,caret);el.setCustomValidity('');
});
document.addEventListener('change', async event => {
  const el = event.target; try {
    if(el.matches('[data-library-all],[data-library-option]')){
      const picker=el.closest('[data-library-picker]'),kind=picker.dataset.libraryPicker;
      if(el.hasAttribute('data-library-all'))picker.querySelectorAll('[data-library-option]').forEach(input=>input.checked=el.checked);
      const inputs=[...picker.querySelectorAll('[data-library-option]')],values=inputs.filter(input=>input.checked).map(input=>input.value);
      contentLibraryFilters[kind]=values.length===inputs.length?null:values;contentLibraryPage=0;if(!await refreshLibrary())return;const next=document.querySelector('[data-library-picker="'+kind+'"]');next.open=true;next.querySelector('[data-library-all]').indeterminate=values.length>0&&values.length<inputs.length;return;
    }
    if(el.matches('[data-library-date]')){
      const value=parseLibraryDate(el.value),kind=el.dataset.libraryDate;
      if(!value||(kind==='from'?contentLibraryFilters.to&&value>contentLibraryFilters.to:contentLibraryFilters.from&&value<contentLibraryFilters.from)){el.setCustomValidity('Nhập DD/MM/YY hợp lệ, ngày bắt đầu không sau ngày kết thúc.');el.reportValidity();return;}
      el.setCustomValidity('');contentLibraryFilters[kind]=value;contentLibraryPage=0;await refreshLibrary();return;
    }
    if(el.matches('[data-comment-tag]')){commentListLimit=150;commentTags=[...el.closest('.comment-tag-filter').querySelectorAll('[data-comment-tag]:checked')].map(x=>x.value);commentTagsOpen=true;resetConversationCursor();if(S.conversationPage)await refreshConversationList();else render();return;}
    if(el.id==='comment-library-upload'){for(const file of [...el.files])await uploadCommentAsset(file);closeModal();return;}
    if(el.matches('[data-calendar-channel],[data-calendar-channels-all]')){const picker=el.closest('.calendar-channel-filter');if(el.hasAttribute('data-calendar-channels-all'))picker.querySelectorAll('[data-calendar-channel]').forEach(b=>b.checked=el.checked);const ids=[...picker.querySelectorAll('[data-calendar-channel]:checked')].map(b=>b.dataset.calendarChannel);calendarChannels=ids.length===S.connections.length?null:ids;render();const next=document.querySelector('.calendar-channel-filter');next.open=true;next.querySelector('[data-calendar-channels-all]').indeterminate=calendarChannels!==null&&calendarChannels.length>0;return;}
    if(el.matches('[data-calendar-type],[data-calendar-all]')){const picker=el.closest('.calendar-filter');if(el.hasAttribute('data-calendar-all'))picker.querySelectorAll('[data-calendar-type]').forEach(b=>b.checked=el.checked);calendarSelection=[...picker.querySelectorAll('[data-calendar-type]:checked')].map(b=>b.dataset.calendarType);render();const next=document.querySelector('.calendar-filter');if(next){next.open=true;const all=next.querySelector('[data-calendar-all]');all.indeterminate=calendarSelection.length>0&&calendarSelection.length<4;}return;}
    if (el.id === 'content-upload') { await uploadFiles([...el.files], true); el.value = ''; return; }
    if(el.matches('[data-comment-channel]')){commentListLimit=150;commentChannels=toggleCommentChannel(commentChannels,availableCommentChannels(S.connections),el.dataset.commentChannel,el.checked);selectedConversation=null;resetConversationCursor();if(S.conversationPage)await refreshConversationList();else render();return;}
    if (el.id === 'comment-upload') { await uploadCommentAsset(el.files[0]); el.value = ''; return; }
    if (el.name === 'provider' && modalKind === 'connections') { $('#provider-hint').innerHTML = e(S.providers[el.value].hint) + (el.value === 'zalo_personal' ? ` <a href="#" data-action="toggle-zalo-guide" style="color:var(--primary);text-decoration:none" title="Xem hướng dẫn chi tiết">${icon("help", 15)}</a>` : ''); const g = $('#zalo-guide-content'); if (g) g.style.display = 'none'; }
    if (el.name === 'mode' && modalKind === 'connections') $('.api-fields').classList.toggle('hidden', el.value !== 'api');
    if (el.name === 'carrier' && $('#ghn-fields')) $('#ghn-fields').classList.toggle('hidden', el.value !== 'ghn');
    if (el.name === 'productSelector' && el.value) { const found = orderItems.find(i => i.productId === el.value); if (found) found.quantity++; else orderItems.push({ productId: el.value, quantity: 1 }); el.value = ''; renderOrderItems(); }
    if (el.name === 'customerId' && $('#order-form')) { const c = find('customers', el.value); $('#order-form').phone.value = c?.phone || ''; $('#order-form').address.value = c?.address || ''; }
    if (el.classList.contains('item-quantity')) { const q = Number(el.value); if (!Number.isInteger(q) || q < 1) { el.value = 1; throw new Error('Số lượng ít nhất là 1.'); } orderItems.find(i => i.productId === el.dataset.id).quantity = q; renderOrderItems(); }
    if (el.classList.contains('workflow-toggle')) { const w = find('workflows', el.dataset.id); await api('/records/workflows/' + w.id, { method: 'PATCH', body: { enabled: el.checked, version: w.version } }); await refresh(); }
    if (el.classList.contains('task-toggle')) { const t = find('tasks', el.dataset.id); await api('/records/tasks/' + t.id, { method: 'PATCH', body: { status: el.checked ? 'done' : 'open', version: t.version } }); await refresh(); }
    if (el.id === 'assignee-select') { const c = find('conversations', el.dataset.id); await api('/conversations/' + c.id, { method: 'PATCH', body: { assignee: el.value, version: c.version } }); await refresh(); }
  } catch (err) { toast(err.message, true); }
});
let searchTimer; document.addEventListener('input', event => {
  const el = event.target;
  if(route==='comments'&&el.matches('#reply-form textarea')){commentDrafts.set(el.form.dataset.id,el.value);updateCommentSend(el.form);}
  if (el.id === 'page-search') {
   if(!pagedConversations(route)||!S.conversationPage)query=el.value;
   if(route==='comments')commentListLimit=150;
   clearTimeout(searchTimer);
   const searchRoute=route;
   searchTimer=setTimeout(async()=>{
    if(searchRoute!==route)return;
    if(route==='content'&&S.contentPage){
     contentLibraryPage=0;
     try{if(!await refreshLibrary()||query!==el.value)return;}catch(error){toast(error.message,true);return;}
    }
    if(pagedConversations(route)&&S.conversationPage){
     if(query.trim()===el.value.trim()&&snapshotRequestKeys.get(S)===snapshotCacheKey(stateParams(route)))return;
     query=el.value;resetConversationCursor();void refreshConversationList({search:true});return;
    }
    if(route==='comments'&&paintCommentList()||route==='inbox'&&paintInboxList())return;
    render();
    const input=$('#page-search');
    if(input&&input.value!==query)input.value=query;
    input?.focus();input?.setSelectionRange(query.length,query.length);
   },150);
  }
  if(el.closest('#content-form')?.dataset.simpleComposer&&!el.matches('[data-composer-all]'))updateComposerHints();
  if (el.name === 'caption' && $('#preview-caption')) { $('#preview-caption').textContent = el.value; if(!el.closest('[data-simple-composer]'))$('#char-count').textContent = el.value.length + ' ký tự'; }
  if (el.name === 'transferAmount') el.dataset.manual = 'true'; if (['discount', 'shippingFee', 'freeShipping', 'bankTransfer'].includes(el.name)) updateTotals();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeModal(); if (event.key === 'Tab' && $('.modal')) { const focusables = $$('.modal button:not(:disabled),.modal input:not([type=hidden]),.modal select,.modal textarea,.modal a[href]').filter(el => el.offsetParent !== null); const first = focusables[0], last = focusables.at(-1); if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } }
  if(event.key==='Enter'&&event.target.id==='global-search'){
    event.preventDefault();
    const keyword=event.target.value.trim();
    contentLibraryFilters={from:'',to:'',statuses:null,providers:null};
    librarySearchOpen=true;
    navigate('content',keyword);
  }
});
let backgroundPollAt=Date.now();
setInterval(async () => { if(realtimeConnected()&&Date.now()-backgroundPollAt<45000)return;if (!S?.conversations || stateLoads || Date.now() < stateRetryAfter || document.hidden || document.body.dataset.mediaUploading || $('.modal') || document.activeElement?.matches('input,textarea,select') ||route==='phacdo')return; backgroundPollAt=Date.now();try { await (pagedConversations(route)?refreshInbox():refreshBackground()); } catch { } }, 15000);
initDeviceNotifications({ getS: () => S, api, toast, openSettings: () => { closeModal(); filter = 'notifications'; route = 'settings'; history.replaceState(null, '', '#settings'); document.body.classList.remove('menu-open'); render(); } });
initQuickReplies({ get state() { return S; }, api, refresh, render, modal, closeModal, toast });
initConversationTags({ get state() { return S; }, api, refresh, render, modal, closeModal, toast });
initCustomerDirectory({get state(){return S;},api,refresh,render,modal,closeModal,toast,openConversation:id=>{selectedConversation=id;route='inbox';location.hash='inbox';render();}});
initCare({ get state() { return S; }, route:()=>route, api, refresh, refreshInbox, syncRealtimeState:(event)=>{void refreshLiveInbox();if(event!=='open'||Date.now()-lastListFetch>1200)queueInboxRefresh();}, refreshBackground, render, modal, closeModal, toast, openConversation: id => { selectedConversation = id; route = 'inbox'; location.hash = 'inbox'; render(); } });
initStudentCareSettings({ get state() { return S; }, api, refresh, toast, modal, closeModal });
initCopy({ get state() { return S; }, api, refresh, render, modal, closeModal, toast, openContent: id => {void contentModal(id).catch(error=>toast(error.message,true));} });
initCommerce({get state(){return S;},route:()=>route,api,refresh,render,modal,closeModal,toast});
initShipping({ chatMessages, avatar, get state() { return S; }, route: () => route, api, refresh, render, modal, closeModal, toast, openConversation:id=>{selectedConversation=id;route='inbox';location.hash='inbox';render();} });
const loadInbox = initInbox({ get state() { return S; }, route: () => route, api, refresh, refreshLiveInbox, loadFullChat, loadChatResources, chatResourcesReady, removeConversations, reloadFilters:()=>{resetConversationCursor();return refreshConversationList();}, render, modal, closeModal, toast, openConversation: id => { selectedConversation = id; route = 'inbox'; location.hash = 'inbox'; render(); } });

initMedia({ get state() { return S; }, api, refresh, render, modal, closeModal, toast, newPost: id => { contentModal(); draftAssets = [id]; syncContentType(find('assets', id)); $('#upload-list').innerHTML = assetPreviews(); $('#preview-media').innerHTML = composerCover({ assets: draftAssets }); }, attachChat: (c, id) => { selectedConversation = c; route = 'inbox'; location.hash = 'inbox'; attachLibraryMedia(c, id); render(); } });
initBot({ get state() { return S; }, route: () => route, api, refresh, render, modal, closeModal, toast, openConversation: id => { selectedConversation = id; route = 'inbox'; location.hash = 'inbox'; render(); } });
const threadLayout=initThreadLayout({route:()=>route,selection:()=>selectedConversation,select:id=>{selectedConversation=id;},render,remember:()=>{if(route==='inbox')rememberInboxDraft();const form=$('#reply-form');if(route==='comments'&&form)commentDrafts.set(form.dataset.id,form.elements.text.value);}});
const notificationFeed=createNotificationFeed({getState:()=>S,api,changed:updateChatNotifications});
function notificationHTML(){return (S.notifications||[]).map(n=>`<article class="notification-item ${n.route||n.conversationId?'clickable':''}" ${n.route||n.conversationId?`data-action="open-notification" data-notification-route="${e(n.route||'dashboard')}" data-conv="${e(n.conversationId||'')}" data-message="${e(n.messageId||'')}"`:''}><div class="row between"><h3>${e(n.title)}</h3>${n.read?'':'<span class="tag">Mới</span>'}</div><p>${e(n.body)}</p><small class="muted">${date(n.createdAt)} ${time(n.createdAt)}</small></article>`).join('')||empty('Không có thông báo','Các nhắc việc quan trọng sẽ xuất hiện ở đây.');}
function paintNotifications(){const list=$('#notification-panel-list');if(!list)return;const html=notificationHTML();if(list.innerHTML!==html)list.innerHTML=html;const b=$('[data-action=read-notifications]');if(b)b.disabled=!(notificationFeed.summary()?.unreadCount??(S.notifications||[]).some(n=>!n.read));const meta=$('#notification-panel-meta'),summary=notificationFeed.summary();if(meta&&summary)meta.textContent=`Hiển thị ${S.notifications.length} thông báo gần đây · ${summary.unreadCount.toLocaleString('vi-VN')} chưa đọc · Cập nhật lúc ${time(summary.updatedAt)}`;}
function openNotifications(){S.notifications=notificationFeed.reconcile(S.notifications);modal('Thông báo','<p id="notification-panel-meta" class="help-text"></p><div class="notification-list" id="notification-panel-list"></div><p id="notification-panel-status" class="help-text" role="status"></p>',btn('Đánh dấu đã đọc','read-notifications','check','primary')+'<button class="btn" data-device-notifications="settings">Cài đặt thông báo thiết bị</button>');paintNotifications();const status=$('#notification-panel-status');status.textContent='Đang cập nhật…';void notificationFeed.sync({force:true}).then(()=>{if(status.isConnected)status.textContent='';}).catch(()=>{if(status.isConnected){status.innerHTML='Chưa cập nhật được. <button type="button" class="btn small" data-action="retry-notifications">Thử lại</button>';}});}

boot();

// Passive notification updates must never open details or replay a backlog of toasts.
// The bell and device badge remain live; the user opens the notification list explicitly.
function unreadDeviceConversations(state){
 if(state.conversationPage)return state.unreadDeviceConversations||0;
 const ids=new Set(state.notificationConversationIds);
 return state.conversations.filter(c=>c.unread&&ids.has(c.id)&&(state.snapshotView!=='inbox'||
  conversationConnected(state,c)||isUnsyncedDisconnectedChat(c,rowIndex(state.connections).get(c.connectionId)))).length;
}
function updateChatNotifications(rows) {
 if (!S?.user) return;
 rows=notificationFeed.reconcile(rows);S.notifications=rows;paintNotifications();
 const count=notificationFeed.summary()?.unreadCount??rows.filter(n=>!n.read).length;
 updateDeviceBadge(count+(S.dashboardCompact?Number(S.dashboardCounts?.unreadInbox||0):unreadDeviceConversations(S)));
 const button=document.querySelector('[data-action=notifications]');if(!button)return;
 const label=count?`Thông báo · ${count} chưa đọc`:'Thông báo';button.setAttribute('aria-label',label);button.title=label;
 let dot=button.querySelector('.notification-dot');
 if(count&&!dot){dot=document.createElement('i');dot.className='notification-dot';dot.setAttribute('aria-hidden','true');button.append(dot);}
 if(!count)dot?.remove();
}

let pollingNotifications=false,notificationRetryAt=0,notificationFailures=0,lastNotificationPoll=0;
setInterval(async()=>{if(!S?.user||pollingNotifications||document.hidden||Date.now()<notificationRetryAt||realtimeConnected()&&Date.now()-lastNotificationPoll<25000)return;pollingNotifications=true;lastNotificationPoll=Date.now();try{await notificationFeed.sync();notificationFailures=0;notificationRetryAt=0;}catch{notificationFailures++;notificationRetryAt=Date.now()+Math.min(60000,2000*2**Math.min(notificationFailures,5));}finally{pollingNotifications=false;}},5000);

async function enhanceCommentStatus(){
 if(route!=='comments'||commentSyncLoading)return;commentSyncLoading=true;
 try{if(Date.now()-commentSyncAt>30000){commentSyncRows=await api('/comments/status');commentSyncAt=Date.now();}
 const picker=$('#comment-channel-picker');if(!picker)return;
 const warning=$('.comment-sync-warning');
 if(warning){
  const status=commentSyncWarning(commentSyncRows,commentChannels);
  const summary=warning.querySelector('summary');
  summary.title=status?.channel||'';
  const fields=[
   ['.comment-sync-channel',status?.channel||''],
   ['.comment-sync-retry',commentSyncRetry(status)],
   ['.comment-sync-warning-details',status?.details||'']
  ];
  for(const [selector,text] of fields){
   const node=warning.querySelector(selector);
   if(node.textContent!==text)node.textContent=text;
  }
  warning.hidden=!status;
  if(!status)warning.open=false;
 }
 for(const row of commentSyncRows){const node=picker.querySelector(`[data-channel-status="${CSS.escape(row.id)}"]`);if(!node)continue;const health=commentChannelHealth(row);if(node.textContent!==health.text)node.textContent=health.text;node.classList.toggle('error',health.error);}

 }catch(error){console.warn('Không cập nhật được trạng thái bình luận:',error.message);}finally{commentSyncLoading=false;}
}
let calendarPaintMinute=Math.floor(Date.now()/60000);
setInterval(()=>{const minute=Math.floor(Date.now()/60000);if(minute===calendarPaintMinute)return;calendarPaintMinute=minute;if(S?.user&&!document.hidden&&['dashboard','calendar'].includes(route)&&!document.querySelector('#modal-root .modal'))render();},10000);
let commentPollAt=0;
setInterval(()=>{
 if(route!=='comments'||document.hidden||realtimeConnected()&&Date.now()-commentPollAt<30000)return;
 commentPollAt=Date.now();
 void enhanceCommentStatus();void enhanceCommentContext();
},10000);

function commentContextPanel(context,target){return commentContextHTML(context,target);}
function localCommentDetail(c){
 const root=S.messages.find(m=>m.conversationId===c.id&&m.externalId===c.externalCommentId)||S.messages.find(m=>m.conversationId===c.id&&m.direction==='incoming');
 const parentId=root?.parentCommentId&&root.parentCommentId!==c.postId?root.parentCommentId:'';
 const m=parentId&&S.messages.find(m=>m.externalId===parentId&&S.conversations.find(x=>x.id===m.conversationId)?.connectionId===c.connectionId);
 return {conversationId:c.id,post:{text:c.postTitle||'',url:c.postUrl||'',createdAt:c.postCreatedAt||'',media:c.postMedia||[]},current:{likes:root?.likeCount??null},parentId,parent:m?{id:m.externalId,text:m.text,name:m.senderName||S.customers.find(p=>p.id===S.conversations.find(c=>c.id===m.conversationId)?.customerId)?.name,createdAt:m.createdAt,likes:m.likeCount??null}:null,errors:[]};
}
async function enhanceCommentContext(){
 if(route!=='comments')return;const slot=$('#comment-context-slot'),id=slot?.dataset.id;if(!id||commentContextLoading.has(id))return;
 const cached=commentContexts.get(id);if(cached&&!cached.refreshing&&Date.now()-Date.parse(cached.loadedAt||0)<60000)return;
 commentContextLoading.add(id);try{const data=await api('/comments/conversations/'+encodeURIComponent(id)+'/context');if(data.refreshing){data.refreshAttempts=(cached?.refreshAttempts||0)+1;setTimeout(()=>{if(route==='comments'&&$('#comment-context-slot')?.dataset.id===id)void enhanceCommentContext();},Math.min(8000,500*2**Math.min(data.refreshAttempts,4)));}commentContexts.set(id,data);const current=$('#comment-context-slot');if(route==='comments'&&current?.dataset.id===id){const media=[...current.querySelectorAll('[data-comment-media]')];paintCommentApp(current,commentContextPanel(data,commentReplyTargets.get(id)||'current',current.querySelector('details')?.open),media.length>0);}}catch(error){const current=$('#comment-context-slot');if(current?.dataset.id===id){let note=document.createElement('p');note.className='help-text';note.textContent=error.message;current.append(note);}}finally{commentContextLoading.delete(id);}
}


document.addEventListener('click',event=>{for(const picker of document.querySelectorAll('.calendar-filter[open]'))if(!picker.contains(event.target))picker.open=false;});
document.addEventListener('keydown',event=>{if(event.key==='Escape')document.querySelectorAll('.calendar-filter[open]').forEach(p=>p.open=false);});

initDashboardOverview({get state(){return S;},route:()=>route,api});

initCommunicationCampaigns({get state(){return S;},route:()=>route,api,refresh,render,modal,closeModal,toast,openConversation:id=>{selectedConversation=id;route='inbox';location.hash='inbox';render();}});

document.addEventListener('click',event=>{const picker=document.querySelector('#comment-channel-picker[open]');if(picker&&!picker.contains(event.target))picker.open=false;});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){const picker=document.querySelector('#comment-channel-picker');if(picker)picker.open=false;}});

function commentTagFilterHTML(){return `<details class="comment-tag-filter" ${commentTagsOpen?'open':''}><summary>Thẻ${commentTags.length?' · '+commentTags.length:''} ▾</summary><div class="comment-tag-options">${(S.tags||[]).map(t=>`<label><input type="checkbox" data-comment-tag aria-label="${e(t.name)}" value="${e(t.name)}" ${commentTags.includes(t.name)?'checked':''}><span class="chat-list-tag" style="${chatTagStyle(t.color)}">${e(t.name)}</span></label>`).join('')||'<p>Chưa có thẻ</p>'}</div></details>`;}
async function openCommentLibrary(){const c=find('conversations',$('#reply-form')?.dataset.id);if(!c||!await loadChatResources('media')||route!=='comments'||$('#reply-form')?.dataset.id!==c.id)return;const threads=find('connections',c.connectionId)?.provider==='threads';mediaPicker({get state(){return S;},api,modal,closeModal,toast},c,commentDraftMedia.get(c.id)||[],ids=>{if($('#reply-form')?.dataset.id!==c.id)return;commentDraftMedia.set(c.id,ids);paintCommentDraftMedia(c.id);},{maxSelected:threads?10:1,...(threads?{types:['image'],accept:'image/jpeg,image/png,image/webp'}:{}),uploadInputId:'comment-library-upload'});}
function openCommentTemplates(){
 modal('Mẫu trả lời bình luận',`<div class="comment-template-list">${publicCommentTemplates.map(t=>`<section><strong>${e(t.name)}</strong><button type="button" class="comment-template-choice" data-action="comment-template-block" data-id="${e(t.id)}"><span>${e(t.text)}</span></button></section>`).join('')}</div>`,'',true);
}
function useCommentTemplate(id){
 const template=publicCommentTemplates.find(t=>t.id===id),form=$('#reply-form');
 if(!template||!form||route!=='comments')return;
 closeModal();
 form.elements.text.value=template.text;
 form.elements.text.dispatchEvent(new Event('input',{bubbles:true}));
 form.elements.text.focus();
}
async function runCommentAction(action,id,run){
 if(commentBusy(action,id))return;
 const key=commentActionKey(action,id);
 commentActionPending.add(key);if(route==='comments')render();
 try{await run();}
 finally{commentActionPending.delete(key);if(route==='comments'){render();if(S.conversationPage)queueInboxRefresh();}}
}
function updateCommentSend(form=$('#reply-form')){
 if(route!=='comments'||!form)return;
 const button=form.querySelector('[type=submit]');
 if(button){
  const sending=commentSending.has(form.dataset.id);
  button.disabled=!commentDraftReady(form.elements.text.value,commentDraftMedia.get(form.dataset.id)||[],sending);
  button.setAttribute('aria-busy',sending);
  button.title=button.disabled&&!sending?'Nhập nội dung hoặc đính kèm media để gửi':'';
 }
}
document.addEventListener('toggle',event=>{if(event.target.matches?.('.comment-tag-filter'))commentTagsOpen=event.target.open;},true);
document.addEventListener('click',event=>{const d=$('.comment-tag-filter[open]');if(d&&!d.contains(event.target)){d.open=false;commentTagsOpen=false;}});
function paintCommentSend(){
 if(!mobileComposerFocused()){render();return;}
 const form=$('#reply-form');commentDrafts.set(form.dataset.id,form.elements.text.value);
 const template=document.createElement('template');template.innerHTML=commentsPage();
 const feed=$('.comment-feed-scroll'),next=template.content.querySelector('.comment-feed-scroll');
 if(feed&&next){const bottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<60;paintCommentApp(feed,next.innerHTML,true);if(bottom)feed.scrollTop=feed.scrollHeight;}
 const button=form.querySelector('[type=submit]'),sending=commentSending.has(form.dataset.id);updateCommentSend(form);button.innerHTML=(sending?'Đang gửi…':'Gửi')+' '+commentSendIcons();enhanceThreadLayout();
}
async function sendCommentDraft(form,data){
 const c=find('conversations',form.dataset.id);if(!c||commentSending.has(c.id))return;
 const assets=[...(commentDraftMedia.get(c.id)||[])],text=String(data.text||'');if(!commentDraftReady(text,assets,false))return;
 const id='comment-pending-'+crypto.randomUUID();
 commentSending.add(c.id);commentDrafts.delete(c.id);commentDraftMedia.delete(c.id);form.elements.text.value='';const preview=$('#comment-reply-preview');if(preview)preview.innerHTML='';
 const pending={id,conversationId:c.id,direction:'outgoing',text,attachments:assets.map(id=>find('assets',id)).filter(Boolean),status:'sending',createdAt:new Date().toISOString()};commentPendingMessages.set(id,pending);S.messages.push(pending);paintCommentSend();
 try{const send=()=>api(`/conversations/${c.id}/messages`,{method:'POST',body:{text,note:false,version:c.version,assetIds:assets,replyTarget:data.replyTarget||'current'}});let sent;try{sent=await send();}catch(error){if(error.status!==409||!/Hội thoại vừa thay đổi/.test(error.message))throw error;const latest=await api('/chat/conversations/'+c.id+'/live?limit=1');Object.assign(c,latest.conversation);sent=await send();}const local=find('conversations',c.id);if(local&&(!sent.conversationVersion||local.version<=sent.conversationVersion)){if(sent.conversationVersion)local.version=sent.conversationVersion;local.lastCommentDirection='outgoing';local.lastMessage=text;local.lastAt=sent.createdAt||local.lastAt;local.unread=false;}commentPendingMessages.delete(id);S.messages=S.messages.filter(m=>m.id!==id);mergeChatWindow(c.id,{messages:[sent]});}
 catch(err){
  const pending=S.messages.find(m=>m.id===id);
  if(pending)Object.assign(pending,{status:err.unknown?'unknown':'failed',error:err.message});
  const current=$('#reply-form'),sameThread=current?.dataset.id===c.id;
  const draftText=sameThread?current.elements.text.value:commentDrafts.get(c.id);
  if(!draftText?.trim()&&!(commentDraftMedia.get(c.id)||[]).length){
   commentDrafts.set(c.id,text);commentDraftMedia.set(c.id,assets);
   if(sameThread){current.elements.text.value=text;paintCommentDraftMedia(c.id);}
  }
  toast(err.message,true);
 }
 finally{commentSending.delete(c.id);paintCommentSend();void refreshLiveInbox();queueInboxRefresh();}
}
const commentLikePending=new Set();let commentReactionSuppress=0,commentReactionHold=null;
async function toggleCommentLike(id){const m=S.messages.find(m=>m.id===id);if(!m||m.deletedAt||commentLikePending.has(id)||commentBusy('delete-comment',id))return;const before={...m};commentLikePending.add(id);Object.assign(m,commentLikeState(m,!m.liked));render();try{const updated=await api(`/messages/${id}/react`,{method:'POST',body:{like:m.liked}});const current=S.messages.find(x=>x.id===id);if(current)Object.assign(current,updated);}catch(err){const current=S.messages.find(x=>x.id===id);if(current)Object.assign(current,before);toast(err.message,true);}finally{commentLikePending.delete(id);render();}}
function commentReactions(id){const m=S.messages.find(m=>m.id===id),c=find('conversations',m?.conversationId),url=m?.permalink||c?.postUrl;modal('Cảm xúc bình luận',`<div class="comment-reaction-options"><button type="button" class="btn" data-action="react-comment" data-id="${e(id)}">${icon('thumb-up',20)} Like</button>${['❤️','🥰','😆','😮','😢','😡'].map(emoji=>url?`<a class="comment-reaction-native" href="${e(url)}" target="_blank" rel="noopener noreferrer" title="Chọn cảm xúc trên Facebook">${emoji}</a>`:'').join('')}</div><p>Like được gửi trực tiếp. Các cảm xúc khác mở bình luận trên Facebook để chọn.</p>`);}
function cancelCommentHold(){if(commentReactionHold)clearTimeout(commentReactionHold.timer);commentReactionHold=null;}
document.addEventListener('pointerdown',event=>{const b=event.target.closest('[data-action="react-comment"]');if(!b||b.disabled||event.button!==0||b.closest('.modal-backdrop'))return;const message=S.messages.find(m=>m.id===b.dataset.id),channel=find('connections',find('conversations',message?.conversationId)?.connectionId);if(channel?.provider!=='facebook'&&channel?.mode!=='demo')return;cancelCommentHold();commentReactionHold={x:event.clientX,y:event.clientY,timer:setTimeout(()=>{commentReactionSuppress=Date.now()+900;cancelCommentHold();commentReactions(b.dataset.id);},550)};});
document.addEventListener('pointermove',event=>{if(commentReactionHold&&Math.hypot(event.clientX-commentReactionHold.x,event.clientY-commentReactionHold.y)>10)cancelCommentHold();});
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,cancelCommentHold,true);
document.addEventListener('contextmenu',event=>{const b=event.target.closest('[data-action="react-comment"]');if(b){const message=S.messages.find(m=>m.id===b.dataset.id),channel=find('connections',find('conversations',message?.conversationId)?.connectionId);if(channel?.provider!=='facebook'&&channel?.mode!=='demo')return;event.preventDefault();cancelCommentHold();commentReactionSuppress=Date.now()+900;commentReactions(b.dataset.id);}});

document.addEventListener('keydown',event=>{const card=event.target.closest('.channel-card[data-action="channel-details"]');if(card&&event.target===card&&['Enter',' '].includes(event.key)){event.preventDefault();card.click();}});

initAccessManagement({get state(){return S;},api,refresh,render,modal,closeModal,toast,icon});

window.addEventListener('message',event=>{const frame=document.querySelector('.plan-editor-frame');if(event.origin!==location.origin||event.source!==frame?.contentWindow||event.data?.type!=='workspace:access')return;if(!accessAllowed(S.user,'settings.access')){toast('Bạn không có quyền quản lý tài khoản.',true);return;}history.pushState(null,'','#settings');route='settings';filter='access';query='';document.body.classList.remove('menu-open');render();});

initAutoComment({get state(){return S;},api,modal,toast,async loadMedia(){
 if(!S.publishingCompact)return true;
 const current=S,data=await api('/contents/media');
 if(S!==current)return false;
 S.assets=[...new Map([...data.assets,...S.assets].map(a=>[a.id,a])).values()];
 return true;
}});
