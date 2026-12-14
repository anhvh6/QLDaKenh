import {chatResources} from './chat-snapshot-fields.mjs';
import {chatWindow} from './chat-window.mjs';
import {zaloPhoneChatRoute} from './zalo-phone-chat.mjs';
import {reminderRecipients,activeAppointmentTask} from '../public/reminder-model.js';
import { syncFacebookChat, syncFacebookConversation } from './facebook-chat.mjs';
import {createHash} from 'node:crypto';
import {studentOverview} from '../public/student-overview.js';
import {linkPreview} from './chat-link-preview.mjs';
import {consultationRoute} from './consultation-review.mjs';
import {readContactCard,refreshZaloPins,changeZaloPin} from './zalo.mjs';
import {createChatReminder,closeReminderTasks} from './chat-reminders.mjs';
import {sendContactCard} from './zalo.mjs';
import {purgeChats,purgePreview} from './customer-purge.mjs';
import {studyPlanStatus} from './plan-access.mjs';
import {learnerStages,progressFor} from '../public/learner-progress.js';
import {all,get,put,db,transaction,audit,now,chatMessageRevision} from './store.mjs';
import {permission,fail,required,reply} from './domain.mjs';
import {assertChannel,permittedChannels} from './taophacdo.mjs';
import {groupDetails,changeGroup,newGroup,friendAction,openPhoneConversation} from './zalo.mjs';
import {defaultNameSettings,nameConditions} from '../public/chat-names.js';
const groupJobs=new Set();
const friendJobs=new Set();

import {assertCareConversation,validateCareStaff} from './student-care.mjs';
export function chatConversation(user,id){
 permission(user,'inbox');const c=get('conversations',id);
 if(!c||c.deletedAt||c.kind==='comment')fail('Không tìm thấy hội thoại chat.',404);
 assertChannel(user,c.connectionId);assertCareConversation(user,c);return c;
}
export function patchChat(user,id,input){
 const c=chatConversation(user,id);if(input.version!==c.version)fail('Hội thoại đã thay đổi. Hãy tải lại.',409);
 const next={...c};
 if(input.dismissCareTask===true){const tasks=[...all('staff_handoffs').filter(t=>t.conversationId===c.id&&t.assignedStaffId===user.id&&activeAppointmentTask(t)),...all('chat_reminders').filter(t=>t.conversationId===c.id&&reminderRecipients(t).includes(user.id)&&Date.parse(t.dueAt)>Date.now())];if(tasks.some(t=>!['done','resolved','completed','cancelled'].includes(t.status)&&!t.completedAt))fail('Hãy hoàn thành nhắc việc trước khi ẩn hội thoại.');next.careTaskDismissed={...c.careTaskDismissed,[user.id]:now()};}
 for(const key of ['pinned','archived','unread'])if(input[key]!==undefined){if(typeof input[key]!=='boolean')fail('Giá trị không hợp lệ.');next[key]=input[key];}
 if(input.status!==undefined){if(!['open','pending','resolved'].includes(input.status))fail('Trạng thái không hợp lệ.');next.status=input.status;}
 if(input.tags!==undefined){if(!Array.isArray(input.tags)||input.tags.length>30||input.tags.some(t=>typeof t!=='string'||t.length>40))fail('Nhãn không hợp lệ.');next.tags=[...new Set(input.tags)];}
 if(input.assignee!==undefined||input.assigneeIds!==undefined){
  const ids=input.assigneeIds??(input.assignee?[input.assignee]:[]);
  if(!Array.isArray(ids)||ids.length>20)fail('Danh sách nhân viên không hợp lệ.');
  for(const uid of ids){const u=db.prepare('SELECT id,role FROM users WHERE id=? AND active=1').get(uid);if(!u)fail('Nhân viên không tồn tại.');permission(u,'inbox');assertChannel(u,c.connectionId);}
  next.assigneeIds=[...new Set(ids)];next.assignee=next.assigneeIds[0]||'';
  next.notificationAssignment='manual';
 }
 if(input.notificationAssignment!==undefined){if(!['stage','manual'].includes(input.notificationAssignment))fail('Chế độ phân công không hợp lệ.');next.notificationAssignment=input.notificationAssignment;if(input.notificationAssignment==='stage'){next.assigneeIds=[];next.assignee='';}}
 if(input.carePermissions!==undefined){next.carePermissions=validateCareStaff({staffPermissions:input.carePermissions}).staffPermissions;}
 const result=put('conversations',next,input.version);audit(user.id,'chat_updated',id,{fields:Object.keys(input).filter(k=>k!=='version')});return result;
}
export async function chatRoute(path,method,input,user,url){
 if(path==='/api/chat/resources'&&method==='GET'){
  permission(user,'inbox');
  const kind=url?.searchParams.get('kind');
  if(!['replies','media'].includes(kind))fail('Loại dữ liệu hội thoại không hợp lệ.');
  return chatResources(user,kind);
 }
 const phoneChat=await zaloPhoneChatRoute(path,method,input,user);if(phoneChat!==undefined)return phoneChat;
 if(path==='/api/chat/channel-status'&&method==='GET'){
  permission(user,'read');return all('connections').filter(c=>{try{assertChannel(user,c.id);return c.status==='connected';}catch{return false;}}).map(c=>({id:c.id,provider:c.provider,name:c.name,messaging:!!['facebook','instagram','zalo','zalo_personal'].includes(c.provider),webhook:get('facebook_webhook_status',c.id)||null,sync:get('facebook_chat_sync',c.id)||null}));
 }
 const syncChannel=path.match(/^\/api\/chat\/channels\/([^/]+)\/sync$/);
 if(syncChannel&&method==='POST'){permission(user,'inbox');assertChannel(user,syncChannel[1]);const ch=get('connections',syncChannel[1]);if(!['facebook','instagram'].includes(ch?.provider))fail('Kênh này chưa hỗ trợ đồng bộ tin nhắn Meta.');void syncFacebookChat(ch).catch(()=>{});return {started:true};}

 if(path==='/api/chat/filter-preferences'&&['GET','POST'].includes(method)){
  permission(user,'read');const id='chat-filter-'+user.id;
  if(method==='GET')return {filters:get('settings',id)?.filters||null};
  const filters=input.filters;if(!filters||typeof filters!=='object'||Array.isArray(filters)||JSON.stringify(filters).length>12000)fail('Bộ lọc không hợp lệ.');
  if(filters.connectionIds!==null&&(!Array.isArray(filters.connectionIds)||filters.connectionIds.length>100||filters.connectionIds.some(id=>typeof id!=='string')))fail('Danh sách kênh không hợp lệ.');
  for(const key of ['tags','assignees'])if(filters[key]!==undefined&&(!Array.isArray(filters[key])||filters[key].length>100||filters[key].some(v=>typeof v!=='string'||v.length>200)))fail('Điều kiện lọc không hợp lệ.');
  const enums={type:['all','personal','group','stranger'],phone:['all','yes','no'],reply:['all','waiting','read-waiting'],archive:['active','archived','all'],sort:['newest','oldest','waiting'],dateField:['lastAt','createdAt'],tagMode:['any','all'],assigneeMode:['any','all']};
  for(const [key,values] of Object.entries(enums))if(filters[key]!==undefined&&!values.includes(filters[key]))fail('Điều kiện lọc không hợp lệ.');
  for(const channel of filters.connectionIds||[])assertChannel(user,channel);
  const saved=Object.fromEntries(Object.entries(filters).filter(([key])=>['type','phone','reply','archive','pinned','connectionIds','tags','tagMode','assignees','assigneeMode','dateField','from','to','sort','customerId'].includes(key)));
  put('settings',{id,filters:saved});return {filters:saved};
 }

 if(path==='/api/chat/conversation-presence'&&method==='POST'){
  permission(user,'inbox');if(!Array.isArray(input.ids)||input.ids.length>5000||input.ids.some(id=>typeof id!=='string'))fail('Danh sách hội thoại không hợp lệ.');
  const allowed=permittedChannels(user),rows=db.prepare("SELECT id,json_extract(data,'$.connectionId') AS channel FROM records WHERE kind='conversations' AND id IN (SELECT value FROM json_each(?)) AND json_extract(data,'$.deletedAt') IS NULL AND coalesce(json_extract(data,'$.purgePending'),0)=0").all(JSON.stringify(input.ids)),visible=new Set(rows.filter(r=>!allowed||allowed.has(r.channel)).map(r=>r.id));
  return {removedIds:input.ids.filter(id=>!visible.has(id))};
 }
 const unpin=path.match(/^\/api\/chat\/conversations\/([^/]+)\/platform-pins\/([^/]+)$/);
 if(unpin&&method==='DELETE'){const c=chatConversation(user,unpin[1]);await changeZaloPin(c,null,false,decodeURIComponent(unpin[2]));audit(user.id,'zalo_message_unpinned',c.id,{topicId:unpin[2]});return get('conversations',c.id);}
 const markRead=path.match(/^\/api\/chat\/conversations\/([^/]+)\/read$/);if(markRead&&method==='POST'){permission(user,'inbox');const c=get('conversations',markRead[1]);if(!c||c.deletedAt||c.remoteDeleted)fail('Không tìm thấy hội thoại.',404);assertChannel(user,c.connectionId);if(c.kind!=='comment')assertCareConversation(user,c);return c.unread?put('conversations',{...c,unread:false}):c;}
 const live=path.match(/^\/api\/chat\/conversations\/([^/]+)\/live$/);
 if(live&&method==='GET'){
  permission(user,'inbox');const candidate=get('conversations',live[1]);
  const conversation=candidate?.kind==='comment'?candidate:chatConversation(user,live[1]);
  if(conversation.deletedAt||conversation.remoteDeleted)fail('Không tìm thấy hội thoại.',404);
  assertChannel(user,conversation.connectionId);
  if(conversation.kind!=='comment'){void refreshZaloPins(conversation);void syncFacebookConversation(get('connections',conversation.connectionId),conversation).catch(()=>{});}
  // Check a covering index before loading potentially large media/quote payloads.
  const revision=createHash('sha256').update(JSON.stringify(conversation)).update(String(chatMessageRevision(conversation.id))).update(url?.searchParams.get('limit')||'full').update(url?.searchParams.get('before')||'').digest('hex');if(url?.searchParams.get('since')===revision)return {unchanged:true,revision};
  if(url?.searchParams.has('limit'))return {conversation,...chatWindow(conversation.id,url.searchParams,conversation.platformPins||[]),revision};
  const messages=db.prepare("SELECT id,data,version FROM records WHERE kind='messages' AND json_extract(data,'$.conversationId')=? ORDER BY json_extract(data,'$.createdAt'),id").all(conversation.id).map(r=>({...JSON.parse(r.data),id:r.id,version:r.version}));return {conversation,messages,revision};
 }
 const preview=path.match(/^\/api\/chat\/messages\/([^/]+)\/link-preview$/);if(preview&&method==='POST'){const m=get('messages',preview[1]);if(!m||m.deletedAt)fail('Không tìm thấy tin nhắn.',404);chatConversation(user,m.conversationId);return linkPreview(m,input.url);}

 const review=consultationRoute(path,method,input,user);if(review!==undefined)return review;
 if(path==='/api/chat/delete/preview'&&method==='POST')return purgePreview(user,input);
 if(path==='/api/chat/delete'&&method==='POST')return purgeChats(user,input);
 let taskMatch=path.match(/^\/api\/chat\/conversations\/([^/]+)\/(task-staff|staff-tasks)$/);
 if(taskMatch){const c=chatConversation(user,taskMatch[1]);const staff=db.prepare('SELECT id,name,role,active FROM users WHERE active=1').all().filter(u=>['owner','manager','support'].includes(u.role)).filter(u=>{try{assertChannel(u,c.connectionId);return true;}catch{return false;}});
 if(taskMatch[2]==='task-staff'&&method==='GET')return {users:staff.map(({id,name})=>({id,name}))};
 if(taskMatch[2]==='staff-tasks'&&method==='POST'){if(input.version!==c.version)fail('Hội thoại vừa thay đổi, hãy tải lại.',409);if(!staff.some(u=>u.id===input.assignedStaffId))fail('Nhân viên không có quyền xử lý kênh này.',403);const message=input.messageId?get('messages',input.messageId):null;if(input.messageId&&(!message||message.deletedAt||message.conversationId!==c.id||!['incoming','outgoing','note'].includes(message.direction)))fail('Tin nhắn nhắc việc phải thuộc hội thoại này.');const text=String(input.text||'').trim();if(text.length>5000||(!text&&!message))fail('Nhập nội dung cần xử lý.');const task=put('staff_handoffs',{source:'mention',conversationId:c.id,customerId:c.customerId,assignedStaffId:input.assignedStaffId,actor:user.id,messageId:message?.id||null,questions:message?[{id:message.id,text:message.text,createdAt:message.createdAt}]:[],reason:text||'Xử lý tin nhắn được nhắc',status:'open'});put('notifications',{id:'chat-reminder:task:'+task.id,title:'Nhắc việc mới',body:task.reason,route:'inbox',conversationId:c.id,recipientId:task.assignedStaffId,read:false});audit(user.id,'mention_task_created',task.id);return task;}}

 const retryMatch=path.match(/^\/api\/chat\/messages\/([^/]+)\/retry$/);
 if(retryMatch&&method==='POST'){
  const m=get('messages',retryMatch[1]);if(!m||m.deletedAt)fail('Không tìm thấy tin nhắn.',404);
  const c=chatConversation(user,m.conversationId);
  if(m.version!==input.version)fail('Tin nhắn đã thay đổi. Hãy tải lại.',409);
  if(m.orderStatusDraftId)fail('Tin trạng thái đơn được xử lý trong lịch sử gửi của đơn.',409);
  if(m.direction!=='outgoing'||m.status!=='failed'||m.retryMessageId)fail('Chỉ gửi lại tin đã thất bại rõ ràng và chưa được gửi lại.',409);
  return reply(user,c.id,{version:c.version,text:m.text,mentions:m.mentions||[],assetIds:(m.attachments||[]).map(a=>a.assetId),retryOf:m.id,humanAgent:input.humanAgent===true});
 }
 if(!path.startsWith('/api/chat/'))return;
 permission(user,'inbox');
 const progressMatch=path.match(/^\/api\/chat\/conversations\/([^/]+)\/progress$/);
 if(progressMatch&&method==='POST'){
  const c=chatConversation(user,progressMatch[1]);if(c.threadType===1)fail('Chọn hồ sơ học viên cụ thể, không gán tiến trình cho cả nhóm.');
  const p=get('customers',c.customerId);if(!p)fail('Không tìm thấy khách.',404);if(input.customerVersion!==p.version)fail('Hồ sơ đã thay đổi. Mở lại tiến trình.',409);
  if(['NEW','APPOINTMENT','CONSULTED'].includes(input.stage)&&!studentOverview({customers:all('customers'),conversations:all('conversations'),messages:all('messages')},p).hasHistory)fail('Tiến trình tư vấn cần có lịch sử chat.');if(!learnerStages[input.stage])fail('Tiến trình không hợp lệ.');const note=String(input.note||'').trim();if(note.length>2000)fail('Ghi chú quá dài.');
  const current=progressFor({journeys:all('journeys'),orders:all('orders'),chatPlanSummaries:all('study_plans').map(r=>{const o=get('orders',r.lastOrderId);return {customerId:r.customerId,startDate:r.customer?.start_date,endDate:r.customer?.end_date,status:studyPlanStatus(r,o)};}),chatNameSettings:get('settings','chat-names')},p);
  if(['STUDYING','EXPIRING','EXPIRED'].includes(input.stage)&&(current.source!=='plan'||current.stage!==input.stage))fail('Bước học phải khớp phác đồ đã kích hoạt và thời hạn. Hãy cập nhật phác đồ trước.');
  if(current.source==='plan'&&input.stage!==current.stage)fail('Phác đồ đang xác định tiến trình. Cập nhật phác đồ trước khi chuyển bước.');
  const next={stage:input.stage,source:'staff',updatedBy:user.id,updatedAt:now(),note};
  if(input.stage==='DEPOSIT'){const amount=Number(input.depositAmount);if(!Number.isInteger(amount)||amount<=0||amount>1e12)fail('Nhập số tiền cọc hợp lệ.');if(input.paymentConfirmed!==true)fail('Xác nhận đã kiểm tra giao dịch đặt cọc.');next.depositAmount=amount;next.paymentReference=String(input.paymentReference||'').slice(0,200);}
  if(input.stage==='APPOINTMENT'){const at=Date.parse(input.appointmentAt);if(!Number.isFinite(at))fail('Nhập lịch tư vấn cụ thể.');next.appointmentAt=new Date(at).toISOString();}
  if(input.stage==='CONSULTED'&&!note)fail('Ghi nhận kết quả tư vấn trước khi chuyển bước.');
  if(input.stage==='PAID'){const amount=Number(input.paidAmount),fee=Number(input.courseFee);if(!Number.isInteger(amount)||amount<0||!Number.isInteger(fee)||fee<=0||fee>1e12||amount>1e12)fail('Nhập học phí và số tiền đã kiểm tra.');if(input.paymentConfirmed!==true)fail('Xác nhận đã kiểm tra thanh toán.');if(amount<fee&&(input.paidOverride!==true||!note))fail('Số tiền ít hơn học phí: chọn Đã thanh toán đủ và ghi lý do chính sách.');next.paidAmount=amount;next.courseFee=fee;next.paidOverride=amount<fee;next.paymentReference=String(input.paymentReference||'').slice(0,200);}
  return transaction(()=>{const result=put('customers',{...p,learnerProgress:{...p.learnerProgress,...next}},p.version);put('journey_events',{customerId:p.id,from:current.stage,to:input.stage,actor:user.id,reason:note,source:'chat_progress'});audit(user.id,'learner_progress_updated',p.id,{from:current.stage,to:input.stage});return result;});
 }
 if(path==='/api/chat/name-settings'&&method==='PUT'){
  if(user.role!=='owner')fail('Chỉ chủ hệ thống được cấu hình màu tên.',403);
  const prev=get('settings','chat-names');if(input.version!==(prev?.version||0))fail('Cấu hình đã thay đổi. Hãy tải lại.',409);
  if(!Number.isInteger(input.expiringDays)||input.expiringDays<1||input.expiringDays>90)fail('Ngưỡng sắp hết hạn phải từ 1–90 ngày.');
  if(!Array.isArray(input.rules)||input.rules.length>50)fail('Tối đa 50 quy tắc.');
  const ids=new Set(),rules=input.rules.map(r=>{if(!r||typeof r!=='object')fail('Quy tắc không hợp lệ.');if(typeof r.id!=='string'||! /^[a-zA-Z0-9_-]{1,100}$/.test(r.id)||ids.has(r.id))fail('Mã quy tắc không hợp lệ hoặc trùng.');ids.add(r.id);if(!Object.hasOwn(nameConditions,r.condition)||!/^#[0-9a-f]{6}$/i.test(r.color)||typeof r.enabled!=='boolean')fail('Điều kiện hoặc màu không hợp lệ.');return {id:r.id,label:required(r.label,'Tên trạng thái',80),color:r.color,condition:r.condition,enabled:r.enabled,...validateCareStaff(r),value:r.condition==='tag'?required(r.value,'Tên nhãn',40):''};});
  const result=put('settings',{id:defaultNameSettings.id,expiringDays:input.expiringDays,rules},prev?.version);audit(user.id,'chat_name_settings_updated',result.id);return result;
 }
 const cardDetails=path.match(/^\/api\/chat\/messages\/([^/]+)\/card$/);if(cardDetails&&method==='GET'){const m=get('messages',cardDetails[1]);if(!m||m.deletedAt||!m.contactCard)fail('Không tìm thấy danh thiếp.',404);const c=chatConversation(user,m.conversationId);if(m.contactCard.qrCodeImage&&m.contactCard.phone)return m.contactCard;const contact=m.contactId?get('conversations',m.contactId):null,person=contact?.connectionId===c.connectionId?get('customers',contact.customerId):null;const card=await readContactCard(c.connectionId,m.contactCard.userId||(person?contact.externalUserId:''),{...m.contactCard,phone:m.contactCard.phone||person?.phone||'',avatar:m.contactCard.avatar||person?.zaloAvatar||person?.avatar||''});const current=get('messages',m.id);if(current&&!current.deletedAt)put('messages',{...current,contactCard:card});return card;}
 const friendStatus=path.match(/^\/api\/chat\/conversations\/([^/]+)\/friend-status$/);if(friendStatus&&method==='GET'){const c=chatConversation(user,friendStatus[1]),ch=get('connections',c.connectionId);if(c.threadType===1||ch?.provider!=='zalo_personal'||ch.mode!=='api')return {supported:false};if(c.friendSyncedAt&&Date.now()-Date.parse(c.friendSyncedAt)<60000)return {supported:true,conversation:c};const key=c.connectionId+':'+c.externalUserId;if(friendJobs.has(key))return {supported:true,conversation:c};friendJobs.add(key);try{const result=await friendAction(c.connectionId,c.externalUserId,'sync');return {supported:true,conversation:put('conversations',{...get('conversations',c.id),...result,friendSyncedAt:now()})};}finally{friendJobs.delete(key);}}
 let nameMatch=path.match(/^\/api\/chat\/conversations\/([^/]+)\/(rename|name-statuses|friend)$/);
 if(nameMatch&&['POST','PATCH'].includes(method)){
  const c=chatConversation(user,nameMatch[1]),action=nameMatch[2],p=get('customers',c.customerId);
  if(input.version!==c.version)fail('Hội thoại đã thay đổi. Hãy mở lại thao tác.',409);
  if(action==='rename'){
   const name=required(input.name,'Tên hiển thị',200);
   if(c.threadType!==1&&input.customerVersion!==p?.version)fail('Hồ sơ khách đã thay đổi. Hãy mở lại thao tác.',409);
   return transaction(()=>{if(c.threadType!==1){if(!p)fail('Không tìm thấy hồ sơ khách.',404);put('customers',{...p,name,nameEditedLocally:true},p.version);}const result=put('conversations',{...c,...(c.threadType===1?{title:name,localGroupName:true}:{title:undefined})},c.version);audit(user.id,'chat_display_name_updated',c.id,{scope:c.threadType===1?'conversation':'customer'});return result;});
  }
  if(c.threadType===1)fail('Chỉ áp dụng cho chat cá nhân.');
  if(action==='name-statuses'){
   if(!p)fail('Không tìm thấy hồ sơ khách.',404);if(input.customerVersion!==p.version)fail('Hồ sơ khách đã thay đổi. Hãy mở lại thao tác.',409);
   const rules=(get('settings','chat-names')||defaultNameSettings).rules,ids=input.statusIds;
   if(!Array.isArray(ids)||ids.length>50||ids.some(id=>!rules.some(r=>r.id===id&&r.condition==='manual')))fail('Chỉ gán các trạng thái thủ công đã cấu hình.');
   const result=put('customers',{...p,chatStatusIds:[...new Set(ids)]},p.version);audit(user.id,'chat_name_statuses_updated',p.id);return result;
  }
  const ch=get('connections',c.connectionId);if(ch?.provider!=='zalo_personal'||ch.mode!=='api'||ch.status!=='connected')fail('Cần kênh Zalo cá nhân API đã kết nối.');
  if(!['request','remove','sync'].includes(input.action))fail('Thao tác kết bạn không hợp lệ.');
  if(input.action!=='sync'&&input.confirm!==true)fail('Cần xác nhận thao tác trên Zalo.');
  const key=c.connectionId+':'+c.externalUserId;if(friendJobs.has(key))fail('Đang cập nhật quan hệ Zalo.',409);friendJobs.add(key);
  try{const result=await friendAction(c.connectionId,c.externalUserId,input.action,String(input.message||'').slice(0,250));const current=get('conversations',c.id);const updated=put('conversations',{...current,...result,friendSyncedAt:now()});audit(user.id,'zalo_friend_'+input.action,c.id);return updated;}finally{friendJobs.delete(key);}
 }
 if(path==='/api/chat/open-phone'&&method==='POST'){permission(user,'inbox');assertChannel(user,input.connectionId);const ch=get('connections',input.connectionId);if(!ch)fail('Không tìm thấy kênh',404);const raw=String(input.phone||'').replace(/[\s().-]/g,'');const country=String(input.countryCode||'84');if(!/^\d{1,3}$/.test(country)||!/^\+?\d{8,15}$/.test(raw))fail('Số điện thoại không hợp lệ');const phone=raw.startsWith('+')?raw.slice(1):raw.startsWith('0')?country+raw.slice(1):raw.startsWith(country)?raw:country+raw;const canonical=v=>{let n=String(v||'').replace(/\D/g,'');return n.startsWith('0')?'84'+n.slice(1):n;};const existing=all('conversations').find(c=>c.connectionId===ch.id&&c.kind!=='comment'&&c.threadType!==1&&canonical(get('customers',c.customerId)?.phone||get('customers',c.customerId)?.sdt)===phone);if(existing)return existing;if(ch.provider!=='zalo_personal'||ch.mode!=='api'||ch.status!=='connected')fail('Chưa tìm thấy số này trong danh bạ kênh. Tìm tài khoản mới theo số điện thoại hiện hỗ trợ kênh Zalo cá nhân đã kết nối.');const c=await openPhoneConversation(ch.id,phone);audit(user.id,'chat_open_by_phone',c.id);return c;}
 if(path==='/api/chat/groups'&&method==='POST'){
  if(!['owner','manager'].includes(user.role))fail('Cần quyền quản lý để tạo nhóm Zalo.',403);
  assertChannel(user,input.connectionId);const ch=get('connections',input.connectionId);if(ch?.provider!=='zalo_personal'||ch.mode!=='api')fail('Chọn kênh Zalo API.');
  const name=required(input.name,'Tên nhóm',50);let ids=input.memberIds;if(input.seedConversationId){const seed=chatConversation(user,input.seedConversationId);if(seed.connectionId!==ch.id||seed.threadType===1||!seed.externalUserId)fail('Hội thoại khách hàng không hợp lệ.');ids=Array.isArray(ids)?[...new Set([...ids,seed.externalUserId])]:ids;}if(!Array.isArray(ids)||new Set(ids).size<2||ids.length>100)fail('Chọn 2–100 thành viên.');
  for(const id of ids)if(!all('conversations').some(c=>c.connectionId===ch.id&&c.threadType!==1&&c.externalUserId===id))fail('Thành viên chưa có trong danh bạ đã đồng bộ.');
  if(input.confirm!==true)fail('Cần xác nhận tạo nhóm trên Zalo.');if(groupJobs.has(ch.id))fail('Đang xử lý nhóm trên kênh này.',409);groupJobs.add(ch.id);
  try{const c=await newGroup(ch.id,name,[...new Set(ids)]);audit(user.id,'zalo_group_created',c.id);return c;}finally{groupJobs.delete(ch.id);}
 }
 if(path==='/api/chat/bulk'&&method==='POST'){
  if(!Array.isArray(input.items)||!input.items.length||input.items.length>100)fail('Chọn 1–100 hội thoại.');
  return transaction(()=>input.items.map(item=>patchChat(user,item.id,{...input.patch,version:item.version})));
 }
 let match=path.match(/^\/api\/chat\/conversations\/([^/]+)$/);
 if(match&&method==='PATCH')return patchChat(user,match[1],input);
 match=path.match(/^\/api\/chat\/conversations\/([^/]+)\/group$/);
 if(match&&method==='POST'){
  const c=chatConversation(user,match[1]);if(c.threadType!==1)fail('Đây không phải hội thoại nhóm.');
  const connection=get('connections',c.connectionId);if(connection?.provider!=='zalo_personal'||connection.mode!=='api')fail('Đồng bộ thành viên chỉ khả dụng với nhóm Zalo API.');
  const details=await groupDetails(c.connectionId,c.externalUserId);const current=get('conversations',c.id);
  return put('conversations',{...current,group:details,groupNeedsSync:false,title:current.localGroupName?current.title:(details.name||current.title)});
 }
 match=path.match(/^\/api\/chat\/conversations\/([^/]+)\/group-action$/);
 if(match&&method==='POST'){
  if(!['owner','manager'].includes(user.role))fail('Cần quyền quản lý để thay đổi nhóm Zalo.',403);
  const c=chatConversation(user,match[1]),ch=get('connections',c.connectionId);if(c.threadType!==1||ch?.provider!=='zalo_personal'||ch.mode!=='api')fail('Chỉ áp dụng với nhóm Zalo API.');
  if(input.version!==c.version)fail('Thông tin nhóm đã thay đổi. Mở lại hộp thao tác.',409);
  const action=input.action;if(!['rename','add','remove','leave','disband'].includes(action))fail('Thao tác nhóm không hợp lệ.');
  if(input.confirm!==true)fail('Cần xác nhận thay đổi nhóm trên Zalo.');
  if(['leave','disband'].includes(action)&&input.confirmName!==(c.title||c.group?.name))fail('Nhập chính xác tên nhóm để xác nhận.');
  if(action==='rename')input.name=required(input.name,'Tên nhóm',50);
  if(['add','remove'].includes(action)&&(!Array.isArray(input.memberIds)||!input.memberIds.length||input.memberIds.length>100||input.memberIds.some(id=>typeof id!=='string'||!/^\d+$/.test(id))))fail('Danh sách thành viên không hợp lệ.');
  if(groupJobs.has(c.connectionId))fail('Đang xử lý nhóm trên kênh này.',409);groupJobs.add(c.connectionId);
  try{await changeGroup(c.connectionId,c.externalUserId,action,input);audit(user.id,'zalo_group_'+action,c.id);return put('conversations',{...get('conversations',c.id),...(action==='rename'?{title:input.name,localGroupName:false}:{}),...(['leave','disband'].includes(action)?{archived:true,groupUnavailable:true}:{}),groupNeedsSync:true});}finally{groupJobs.delete(c.connectionId);}
 }

 match=path.match(/^\/api\/chat\/conversations\/([^/]+)\/card$/);
 if(match&&method==='POST'){
  const c=chatConversation(user,match[1]),ch=get('connections',c.connectionId),contact=get('conversations',input.contactId);
  if(ch?.provider!=='zalo_personal'||ch.mode!=='api')fail('Danh thiếp gốc hiện hỗ trợ Zalo API.');
  if(!contact||contact.deletedAt||contact.threadType===1||contact.connectionId!==c.connectionId||!contact.externalUserId||contact.isFriend!==true)fail('Chọn bạn bè trên cùng kênh.');
  if(input.version!==c.version)fail('Hội thoại đã thay đổi.',409);
  const p=get('customers',contact.customerId),card=await readContactCard(c.connectionId,contact.externalUserId,{name:p?.name,phone:p?.phone,avatar:p?.zaloAvatar||p?.avatar}),message=put('messages',{conversationId:c.id,direction:'outgoing',senderType:'human',senderId:user.id,text:'[Danh thiếp] '+(p?.name||contact.externalUserId),status:'sending',contactId:contact.id,messageType:'chat.recommended',contactCard:card});
  try{const sent=await sendContactCard(c.connectionId,c.externalUserId,c.threadType,contact.externalUserId,card.phone||'');if(!sent?.msgId)throw Error('Zalo không trả mã tin danh thiếp.');put('conversations',{...get('conversations',c.id),lastMessage:message.text,lastAt:now()});audit(user.id,'chat_contact_card',message.id);return put('messages',{...message,status:'sent',externalId:String(sent.msgId)});}catch(err){put('messages',{...message,status:'unknown',error:String(err.message).slice(0,500)});const error=Object.assign(new Error('Chưa xác nhận gửi danh thiếp. Kiểm tra trên Zalo trước khi gửi lại.'),{status:502,unknown:true});throw error;}
 }
 match=path.match(/^\/api\/chat\/conversations\/([^/]+)\/reminders$/);
 if(match&&method==='POST'){
  return createChatReminder(user,chatConversation(user,match[1]),input);
 }
 match=path.match(/^\/api\/chat\/reminders\/([^/]+)$/);
 if(match&&method==='PATCH'){
  const r=get('chat_reminders',match[1]);if(!r)fail('Không tìm thấy nhắc hẹn.',404);chatConversation(user,r.conversationId);
  if(input.version!==r.version)fail('Nhắc hẹn đã thay đổi. Hãy tải lại.',409);
  if(!['done','cancelled'].includes(input.status))fail('Trạng thái không hợp lệ.');
  const result=put('chat_reminders',{...r,status:input.status,completedAt:now()},input.version);closeReminderTasks(r.id);audit(user.id,'chat_reminder_updated',r.id);return result;
 }
 match=path.match(/^\/api\/chat\/messages\/([^/]+)$/);
 if(match&&method==='PATCH'){
  const m=get('messages',match[1]);if(!m||m.deletedAt)fail('Không tìm thấy tin nhắn.',404);chatConversation(user,m.conversationId);
  if(input.version!==m.version&&!(typeof input.expectedPinned==='boolean'&&Boolean(m.pinned)===input.expectedPinned))fail('Tin nhắn đã thay đổi. Hãy tải lại.',409);
  if(typeof input.pinned!=='boolean')fail('Trạng thái ghim không hợp lệ.');
  const c=chatConversation(user,m.conversationId),ch=get('connections',c.connectionId);
  if(ch?.provider==='zalo_personal'&&ch.mode==='api'&&m.direction!=='note'){
   await changeZaloPin(c,m,input.pinned);const current=get('messages',m.id);audit(user.id,input.pinned?'zalo_message_pinned':'zalo_message_unpinned',m.id);return put('messages',{...current,pinned:false,pinnedBy:null},current.version);
  }
  return put('messages',{...m,pinned:input.pinned,pinnedBy:input.pinned?user.id:null},m.version);
 }
 fail('Chức năng chat không tồn tại.',404);
}
