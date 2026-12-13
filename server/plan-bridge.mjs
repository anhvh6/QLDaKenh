import {calendarDayKey} from '../public/calendar-model.js';
import {listPlanSources,getPlanSource} from './plan-sources.mjs';
import { randomUUID,createHash } from 'node:crypto';
import { all,get,put,transaction,audit,notification,now } from './store.mjs';
import { fail,permission,required,number } from './domain.mjs';
import { readPlanCatalog,readPlanProfile,readPublishedPlan,readLearnerActivity,publishStudyPlan } from './supabase.mjs';
import { assertChannel,assertCustomer,planFor } from './taophacdo.mjs';
import {learnerPhoneFromChat} from './learner-message-facts.mjs';

import {paidLessonStart} from './plan-fulfillment-rules.mjs';

function planOriginChat(customer,conversationId){
 const chat=conversationId&&get('conversations',conversationId);
 if(chat&&chat.customerId===customer?.id&&!chat.deletedAt&&chat.kind!=='comment'&&Number(chat.threadType)!==1)return chat;
}

function chatLearnerFields(h,customer,saved){
 const chat=planOriginChat(customer,saved?.chatOrigin?.conversationId||h.conversationId||h.learnerConversationId);
 if(!chat||(saved?.chatOrigin&&(chat.connectionId!==saved.chatOrigin.connectionId||
   String(chat.externalUserId||'')!==saved.chatOrigin.externalUserId)))return saved?.chatOrigin
    ?{chatOrigin:saved.chatOrigin,name:saved.customer.customer_name,phone:saved.chatPhone||''}:{};
 return {
  chatOrigin:{customerId:customer.id,conversationId:chat.id,connectionId:chat.connectionId,externalUserId:String(chat.externalUserId||'')},
  name:String(chat.title?.trim()||customer.name).slice(0,200),
  phone:learnerPhoneFromChat(chat.id)||saved?.chatPhone||''
 };
}

function fulfillmentSchedule(paidAt){
 return {paidAt,lessonStartsAt:paidLessonStart(paidAt).at,staffDueAt:new Date(Date.parse(paidAt)+3600000).toISOString()};
}

export function syncPlanHandoff(order,{scheduleFulfillment=true}={}){
 let handoff=all('plan_handoffs').find(row=>row.orderId===order.id&&row.source!=='chat_without_payment');
 const floor=(handoff?.planVersion?get('study_plans',handoff.canonicalId)?.accessPaymentFloor:null)??order.total;
 const eligible=order.total>0&&order.paid>=floor&&order.status!=='cancelled'&&!order.deletedAt;
 if(!eligible){
  if(handoff&&handoff.status!=='payment_review'){
   put('plan_handoffs',{...handoff,status:'payment_review',reason:'Khoản tiền đã thay đổi. Cần xác nhận thu đủ trước khi tiếp tục.'});
   audit('system','plan_payment_review',handoff.id,{orderId:order.id});
   notification('Phác đồ cần đối soát thanh toán',order.code,'phacdo',{conversationId:handoff.conversationId||undefined});
  }
  return null;
 }
 if(handoff){
  if(handoff.status==='payment_review'){
   const reschedule=scheduleFulfillment&&handoff.lessonStartsAt&&!get('study_plans',handoff.canonicalId)?.publishedAt;
   handoff=put('plan_handoffs',{...handoff,status:handoff.planVersion?'saved_local':'ready',reason:'',
    ...(reschedule?fulfillmentSchedule(now()):{})});
  }
  return handoff;
 }
 const customer=get('customers',order.customerId);
 if(!customer||order.requiresShipping===true&&!order.items?.some(item=>item.productType==='course'))return null;
 const previous=all('plan_handoffs',{readonly:true}).find(row=>row.customerId===customer.id&&row.canonicalId);
 const canonicalId=customer.planCustomerId||(customer.origin==='taophacdo'?customer.customer_id:null)||previous?.canonicalId||'C-HUB-'+randomUUID().replaceAll('-','').slice(0,16).toUpperCase();
 const course=order.items?.some(item=>item.productType==='course');
 const schedule=course&&scheduleFulfillment?{...fulfillmentSchedule(now()),consultationRequired:!!order.conversationId}:null;
 handoff=put('plan_handoffs',{orderId:order.id,orderCode:order.code,customerId:customer.id,canonicalId,status:'ready',conversationId:order.conversationId||null,paidAmount:order.paid,source:'local_confirmed_payment',planVersion:0,...schedule});
 if(schedule){
  const journey=all('journeys').find(row=>row.customerId===customer.id);
  if(!['DONG_TIEN','DANG_HOC','SAP_HET_HAN','HET_HAN','DA_XONG'].includes(journey?.stage)){
   put('journeys',{...journey,customerId:customer.id,stage:'DONG_TIEN'});
   put('journey_events',{customerId:customer.id,from:journey?.stage||'MOI',to:'DONG_TIEN',actor:'system',source:'order_payment'});
  }
 }
 audit('system','plan_handoff_ready',handoff.id,{orderId:order.id});
 notification(schedule?.consultationRequired?'Đã nhận đủ tiền · xác nhận kết quả tư vấn':'Đã nhận đủ tiền · sẵn tạo phác đồ',customer.name+' · '+order.code,'phacdo');
 return handoff;
}
export function applyConsultationToHandoff(h) {
 if(!h?.consultationRequired||h.consultationConfirmedAt||h.status==='payment_review')return h;
 const completed=all('chat_reminders',{readonly:true}).filter(r=>r.conversationId===h.conversationId&&
  r.customerId===h.customerId&&r.status!=='cancelled'&&Number.isFinite(Date.parse(r.dueAt)))
  .sort((a,b)=>Date.parse(b.dueAt)-Date.parse(a.dueAt))[0];
 if(!completed||!Number.isFinite(Date.parse(completed.consultationAnsweredAt))||!['CONSULTED','DEPOSIT','PAID'].includes(completed.consultationOutcome))return h;
 // If consultation runs late, start on the next eligible morning.
 const eligibleAt=new Date(Math.max(...[h.paidAt,completed.dueAt,completed.consultationAnsweredAt].map(Date.parse))).toISOString();
 const lessonStartsAt=paidLessonStart(eligibleAt).at;
 return put('plan_handoffs',{...h,consultationConfirmedAt:completed.consultationAnsweredAt,
  consultationReminderId:completed.id,lessonStartsAt},h.version);
}

function access(user,id){permission(user,'customers');const h=get('plan_handoffs',id);if(!h)fail('Không tìm thấy hồ sơ bàn giao phác đồ.',404);assertCustomer(user,h.customerId);const order=get('orders',h.orderId);if(h.source==='chat_without_payment')return {h,order:order||{items:[],total:0,paid:0,code:'Chưa có đơn hàng'},c:get('customers',h.customerId)};if(!order||order.deletedAt||order.paid<(get('study_plans',h.canonicalId)?.accessPaymentFloor??order.total)||order.total<=0||order.status==='cancelled')fail('Đơn chưa thu đủ hoặc đã hoàn tiền. Không thể tiếp tục tạo phác đồ.',409);return {h,order,c:get('customers',h.customerId)};}
const profileKeys=['customer_name','sdt','email','dia_chi','note','chewing_status','start_date','end_date','duration_days','video_date','ma_vd','sidebar_blocks_json','app_title','app_slogan','is_customized','require_google_auth','require_device_limit','trang_thai','is_consultation','is_deposit','deposit_amount'];
function orderProducts(order){return order.items.map(i=>({id_sp:get('products',i.productId)?.id_sp||i.sku,ten_sp:i.name,so_luong:i.quantity,don_gia:i.price,gia_nhap:get('products',i.productId)?.cost||0,thanh_tien:i.quantity*i.price}));}
function profile(h,order,c){const saved=get('study_plans',h.canonicalId);const template=get('plan_drafts',c.id);const payload={...template?.customer,customer_id:h.canonicalId,customer_name:c.name,sdt:c.phone||'',email:c.email||'',dia_chi:c.address||'',note:c.note||'',chewing_status:c.chewing_status||'',start_date:c.start_date||new Date(Date.now()+7*3600000).toISOString().slice(0,10),duration_days:Number(c.duration_days||30),end_date:c.end_date||'',video_date:c.video_date||'',ma_vd:c.ma_vd||'',sidebar_blocks_json:c.sidebar_blocks_json||[],app_title:'Phác đồ học tập cá nhân',app_slogan:'Đồng hành cùng bạn mỗi ngày',status:'ACTIVE',trang_thai:0,trang_thai_gan:'0',require_google_auth:true,require_device_limit:true,is_customized:c.is_customized===true,...c.learnerRegistration,...template?.customer,...saved?.customer,...(saved?.registrationOnly?template?.customer:{}),customer_name:c.name,san_pham:h.source==='chat_without_payment'?(saved?.customer.san_pham||template?.customer.san_pham||c.learnerRegistration?.san_pham||orderProducts(order)):orderProducts(order),gia_tien:h.source==='chat_without_payment'?(saved?.customer.gia_tien??template?.customer.gia_tien??c.learnerRegistration?.gia_tien??order.total):order.total,token:'',link:''};return {payload,saved};}
function draftAccess(user,id){permission(user,'customers');const customerId=id.slice(6);assertCustomer(user,customerId);const c=get('customers',customerId);if(!c)fail('Không tìm thấy khách hàng.',404);const order=all('orders').filter(o=>o.customerId===c.id&&o.status!=='cancelled').sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0]||{items:[],total:0,paid:0,code:'Chưa có đơn hàng'};return {c,order,h:get('plan_handoffs',id)||{id,customerId:c.id,canonicalId:c.planCustomerId||c.customer_id||'C-HUB-'+createHash('sha256').update(c.id).digest('hex').slice(0,20).toUpperCase(),status:'draft',source:'chat_without_payment',orderId:order.id||null,conversationId:null}};}
export async function editorData(user,id){const draft=id.startsWith('draft:');const {h,order,c}=draft?draftAccess(user,id):access(user,id);const {payload,saved}=profile(h,order,c);const catalog=await readPlanCatalog();let remoteProfile=null,remoteTasks=null;if(saved?.publishedAt||c.origin==='taophacdo'){remoteProfile=await readPublishedPlan(h.canonicalId);if(!remoteProfile)fail('Không tải được phác đồ từ QL Phác đồ.',422);Object.assign(payload,remoteProfile);if(saved?.registrationOnly)Object.assign(payload,get('plan_drafts',c.id)?.customer||{});remoteTasks=(await readLearnerActivity(h.canonicalId,remoteProfile.is_customized)).tasks;}if(!saved&&c.origin==='taophacdo'&&c.customer_id){try{const source=await readPlanProfile(c.customer_id);if(source)Object.assign(payload,source);}catch(err){catalog.warning=(catalog.warning||'')+' Không tải được nội dung học viên: '+err.message;}}const chatFields=chatLearnerFields(h,c,saved);if(chatFields.chatOrigin)Object.assign(payload,{customer_name:chatFields.name,sdt:chatFields.phone});const masters=catalog.tasks;const dates=[...new Map(masters.filter(t=>t.video_date).map(t=>[t.video_date+'|'+t.nhom,{video_date:t.video_date,nhom:t.nhom||''}])).values()].sort((a,b)=>b.video_date.localeCompare(a.video_date));return {handoff:h,order:{id:order.id,code:order.code,total:order.total,paid:order.paid},customer:payload,remoteUpdatedAt:remoteProfile?.updated_at||null,tasks:payload.is_customized?((saved?.registrationOnly?get('plan_drafts',c.id)?.tasks:null)||remoteTasks||saved?.tasks||get('plan_drafts',c.id)?.tasks||all('customer_tasks').filter(t=>t.customer_id===c.customer_id&&!t.is_deleted)):[],dates,products:catalog.products,catalogWarning:catalog.warning||'',version:saved?.version||0,mode:h.source==='chat_without_payment'?'chat_profile':'local_workflow',paymentEvidence:all('payments').filter(p=>p.orderId===order.id).map(({amount,reference,method,createdAt})=>({amount,reference,method,createdAt}))};}
function safeUrl(value,label='Đường dẫn bài tập'){
 const text=String(value??'').trim();if(!text||/^[-–—]+$/.test(text))return '';
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text))return text;
 let u;try{u=new URL(/^www\./i.test(text)?'https://'+text:text);}catch{fail(label+' không hợp lệ. Nhập URL bắt đầu bằng https://, mã video nội bộ hoặc để trống.');}
 if(!['https:','http:'].includes(u.protocol))fail(label+' chỉ hỗ trợ http/https.');return u.href;
}
const savingPlans=new Set();
export async function savePlan(user,id,input,masters=all('master_video_tasks'),publish=publishStudyPlan,{time=Date.now()}={}){
 const canonical=id.startsWith('draft:')?draftAccess(user,id).h.canonicalId:access(user,id).h.canonicalId;
 if(savingPlans.has(canonical))fail('Phác đồ đang được lưu. Vui lòng thử lại.',409);
 savingPlans.add(canonical);
 try{return await savePlanLocked(user,id,input,masters,publish,time);}finally{savingPlans.delete(canonical);}
}
async function savePlanLocked(user,id,input,masters,publish,time){const context=id.startsWith('draft:')?draftAccess(user,id):access(user,id);const {order,c}=context,h=applyConsultationToHandoff(context.h);const manual=h.source==='chat_without_payment';const {payload,saved}=profile(h,order,c);
 const chatFields=chatLearnerFields(h,c,saved);
 if(!c||c.deletedAt||c.mergedInto||c.purgePending)fail('Hồ sơ học viên đã thay đổi.',409);
 if(manual&&all('plan_handoffs',{readonly:true}).some(row=>row.customerId===c.id&&row.lessonStartsAt&&row.status!=='payment_review'&&row.deliveryStatus!=='sent'))
  fail('Đơn học phí đã thu đủ. Mở phác đồ từ lượt bàn giao của đơn.',409);
 if(!manual&&saved?.publishedAt&&saved.handoffId!==h.id)
  fail('Học viên đã có phác đồ. Dùng hồ sơ hiện tại để cập nhật hoặc gia hạn.',409);
 const publishing=publish!==publishStudyPlan||process.env.PLAN_REMOTE_CATALOG!=='0';
 if(publishing&&h.consultationRequired&&!h.consultationConfirmedAt&&!saved?.publishedAt)fail('Xác nhận đã tư vấn trong hội thoại trước khi xuất bản phác đồ.',409);
 if(publishing&&h.lessonStartsAt&&!saved?.publishedAt&&time<Date.parse(h.lessonStartsAt)){
  const opening=new Date(h.lessonStartsAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
  fail('Có thể xuất bản phác đồ từ '+opening+' (giờ Việt Nam).',409);
 }
 if((input.version??0)!==(saved?.version||0))fail('Phác đồ vừa được cập nhật. Tải lại để tránh ghi đè.',409);const incoming=input.customer||{};if(incoming.customer_id&&incoming.customer_id!==h.canonicalId)fail('Mã học viên không khớp đơn bàn giao.');if(!manual&&incoming.gia_tien!==undefined&&Number(incoming.gia_tien)!==order.total)fail('Giá trị đơn đã được xác nhận. Điều chỉnh tiền tại Đơn hàng, không sửa trong phác đồ.');const next={...payload};for(const k of profileKeys)if(incoming[k]!==undefined)next[k]=incoming[k];if(manual&&incoming.san_pham!==undefined){if(!Array.isArray(incoming.san_pham)||incoming.san_pham.length>100)fail('Danh sách sản phẩm không hợp lệ.');next.san_pham=incoming.san_pham.map(i=>({id_sp:String(i.id_sp||'').slice(0,100),ten_sp:required(i.ten_sp,'Tên sản phẩm',300),so_luong:number(i.so_luong,'Số lượng',1,10000),don_gia:number(i.don_gia,'Đơn giá',0,1000000000),thanh_tien:number(i.so_luong,'Số lượng',1,10000)*number(i.don_gia,'Đơn giá',0,1000000000)}));next.gia_tien=next.san_pham.reduce((n,i)=>n+i.thanh_tien,0);}if(chatFields.chatOrigin){next.customer_name=chatFields.name;next.sdt=chatFields.phone;}
 if(manual){next.customer_name=String(next.customer_name||c.name||'Học viên').slice(0,200);next.sdt=String(next.sdt||'').trim().slice(0,40);next.start_date=next.start_date||new Date(Date.now()+7*3600000).toISOString().slice(0,10);next.duration_days=next.duration_days||30;}else{next.customer_name=required(next.customer_name,'Tên học viên',200);if(!chatFields.chatOrigin)next.sdt=required(next.sdt,'Số điện thoại',40);}next.email=String(next.email||'').trim().slice(0,200);if(next.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email))fail('Email không hợp lệ.');if(publishing&&h.lessonStartsAt&&!saved?.publishedAt)next.start_date=calendarDayKey(h.lessonStartsAt);if(h.consultationConfirmedAt){next.is_consultation=true;next.is_deposit=false;}next.duration_days=number(next.duration_days,'Thời hạn học',1,3650);if(!Number.isInteger(next.duration_days))fail('Thời hạn học phải là số ngày nguyên.');const start=Date.parse(next.start_date+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(next.start_date)||!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==next.start_date)fail('Chọn ngày bắt đầu hợp lệ.');next.end_date=new Date(Date.parse(next.start_date+'T00:00:00Z')+next.duration_days*86400000).toISOString().slice(0,10);next.note=String(next.note||'').slice(0,10000);next.chewing_status=String(next.chewing_status||'').slice(0,10000);next.dia_chi=String(next.dia_chi||'').slice(0,1000);next.app_title=String(next.app_title||'').slice(0,200);next.app_slogan=String(next.app_slogan||'').slice(0,500);next.is_customized=next.is_customized===true;
 for(const flag of ['require_google_auth','require_device_limit','is_consultation','is_deposit'])if(next[flag]!==undefined&&typeof next[flag]!=='boolean')fail('Trạng thái '+flag+' không hợp lệ.');next.trang_thai=number(next.trang_thai??0,'Trạng thái gán phác đồ',0,1);if(next.deposit_amount!==undefined)next.deposit_amount=number(next.deposit_amount,'Số tiền đặt cọc',0,1000000000);
 if(!Array.isArray(next.sidebar_blocks_json)||next.sidebar_blocks_json.length>30)fail('Tối đa 30 khối bên cạnh.');next.sidebar_blocks_json=next.sidebar_blocks_json.map(b=>({id:String(b.id||randomUUID()),title:String(b.title||'').slice(0,200),content:String(b.content||'').slice(0,10000),type:b.type==='dark'?'dark':'default',video_link:safeUrl(b.video_link,'Đường dẫn khối '+(b.title||'bên cạnh')),is_chat:b.is_chat===true}));
 if(manual&&input.tasks===undefined)input={...input,tasks:[]};if(!Array.isArray(input.tasks)||input.tasks.length>1000)fail('Danh sách bài tập không hợp lệ.');let tasks=(next.is_customized?input.tasks:[]).map((t,i)=>({id:String(t.id||randomUUID()),customer_id:h.canonicalId,day:number(t.day,'Ngày bài tập',1,730),type:required(t.type||'Bài bắt buộc','Loại bài',100),title:required(t.title,'Tên bài tập',300),detail:String(t.detail||'').slice(0,10000),link:safeUrl(t.link,'Đường dẫn bài tập ngày '+t.day+' · '+(t.title||'')),nhom:next.ma_vd||'',sort_order:i,is_deleted:false}));
 // The upstream editor edits the first 30 days; preserve any later imported tasks.
 const remoteLate=saved?.publishedAt&&next.is_customized?(await readLearnerActivity(h.canonicalId,true)).tasks:null;
 const late=(remoteLate||saved?.tasks||get('plan_drafts',c.id)?.tasks||all('customer_tasks').filter(t=>t.customer_id===c.customer_id&&!t.is_deleted)).filter(t=>t.day>30);tasks=[...tasks.filter(t=>t.day<=30),...late];if(!manual&&next.is_customized&&!tasks.length)fail('Thêm ít nhất một bài tập vào phác đồ tùy chỉnh.');if(!manual&&!next.is_customized&&!masters.some(t=>t.video_date===next.video_date&&(!next.ma_vd||t.nhom===next.ma_vd)))fail('Chọn đợt video/nhóm đã nhập, hoặc bật tùy chỉnh và thêm bài tập.');
 if(!manual){
  const live=access(user,id);
  if(live.h.status==='payment_review'||live.h.lessonStartsAt!==h.lessonStartsAt||live.order.version!==order.version)
   fail('Đơn hoặc lịch mở bài đã thay đổi. Mở lại trước khi lưu.',409);
 }
 const published=await publish(next,next.is_customized?tasks:[],{expectedUpdatedAt:input.remoteUpdatedAt,creatorEmail:user.email});if(published)Object.assign(next,published);
 return transaction(()=>{put('customers',{...c,name:next.customer_name,phone:chatFields.chatOrigin&&!next.sdt?c.phone:next.sdt,email:next.email,address:next.dia_chi,planCustomerId:h.canonicalId,customer_id:h.canonicalId,is_deposit:next.is_deposit===true,deposit_amount:next.deposit_amount||0,is_consultation:next.is_consultation===true,...(manual&&Number(next.gia_tien)>0?{learnerRegistration:{...c.learnerRegistration,checkoutStage:next.is_deposit?'DEPOSIT':'PAID'}}:{}),...(c.learnerProgress?{learnerProgress:{...c.learnerProgress,manualOverride:false,planOverride:false}}:{})});const p=put('study_plans',{id:h.canonicalId,customerId:c.id,customer:next,tasks:next.is_customized?tasks:[],handoffId:id,lastOrderId:order.id||null,savedBy:user.id,createdWithoutPayment:manual||saved?.createdWithoutPayment===true,...(chatFields.chatOrigin?{chatOrigin:chatFields.chatOrigin,chatPhone:chatFields.phone}:saved?.chatOrigin?{chatOrigin:saved.chatOrigin,chatPhone:saved.chatPhone}:{}),...(published?{publishedAt:now(),remoteUpdatedAt:published.updated_at}:{}),...(saved?.accessPaymentFloor!==undefined?{accessPaymentFloor:saved.accessPaymentFloor}:{})},saved?.version);const latest=get('plan_handoffs',id)||h;const currentOrder=order.id&&get('orders',order.id);const review=!manual&&(!currentOrder||currentOrder.status==='cancelled'||currentOrder.deletedAt||currentOrder.paid<(saved?.accessPaymentFloor??currentOrder.total));put('plan_handoffs',{...latest,status:review?'payment_review':'saved_local',planVersion:p.version,savedAt:now(),savedBy:user.id,reason:review?'Khoản tiền đã thay đổi khi đang lưu phác đồ.':''});const prev=all('journeys').find(j=>j.customerId===c.id);put('journeys',{...prev,customerId:c.id,stage:manual?(prev?.stage||'MOI'):prev&&['DANG_HOC','SAP_HET_HAN','HET_HAN','DA_XONG'].includes(prev.stage)?prev.stage:published&&!review?'DANG_HOC':'DONG_TIEN',startDate:next.start_date,endDate:next.end_date,assignee:prev?.assignee||user.id});if(!manual&&published&&!review&&!['DANG_HOC','SAP_HET_HAN','HET_HAN','DA_XONG'].includes(prev?.stage))put('journey_events',{customerId:c.id,from:prev?.stage||'DONG_TIEN',to:'DANG_HOC',actor:user.id,source:'plan_publish'});if(h.conversationId)put('messages',{conversationId:h.conversationId,direction:'note',status:'internal',text:'Đã lưu phác đồ '+h.canonicalId+' · phiên bản '+p.version+' · '+next.duration_days+' ngày (localhost)',handoffId:h.id,actor:user.id});audit(user.id,'study_plan_saved',h.canonicalId,{orderId:order.id,version:p.version});return {...next,planVersion:p.version,remoteUpdatedAt:published?.updated_at||null};});
}
export async function planRoute(path,method,input,user,url){
 if(path==='/api/plans/prepare'&&method==='POST'&&input.conversationId&&!input.orderId){
  const chat=get('conversations',input.conversationId);
  const {h,c}=draftAccess(user,'draft:'+String(input.customerId||''));
  if(!chat||!planOriginChat(c,chat.id))fail('Hội thoại riêng không khớp học viên.',404);
  assertChannel(user,chat.connectionId);
  const saved=get('study_plans',h.canonicalId);
  if(h.conversationId===chat.id)return h;
  if(h.conversationId||saved&&!saved.registrationOnly)fail('Hồ sơ đã có nguồn tạo phác đồ.',409);
  return put('plan_handoffs',{...h,conversationId:chat.id},h.version);
 }
 if(path==='/api/plans/prepare'&&method==='POST'){
  permission(user,'customers');
  const order=get('orders',input.orderId);
  if(!order)fail('Không tìm thấy đơn.',404);
  assertCustomer(user,order.customerId);
  const chat=input.conversationId&&planOriginChat(get('customers',order.customerId),input.conversationId);
  if(input.conversationId&&!chat)fail('Hội thoại riêng không khớp học viên.',404);
  if(chat)assertChannel(user,chat.connectionId);
  const h=syncPlanHandoff(order);
  if(!h)fail('Chỉ tạo phác đồ sau khi đã xác nhận nhận đủ tiền.',409);
  if(chat&&!h.conversationId&&!h.learnerConversationId&&!h.planVersion)
   return put('plan_handoffs',{...h,learnerConversationId:chat.id},h.version);
  return h;
 }
 const match=path.match(/^\/api\/plans\/([^/]+)(?:\/(editor|master|save|preview|export|sources|source|resolve-fulfillment))?$/);if(!match)return undefined;const id=decodeURIComponent(match[1]),action=match[2]||'editor';
 if(action==='resolve-fulfillment'&&method==='POST'){
  if(!['owner','manager'].includes(user.role))fail('Cần quyền quản lý để xác nhận bàn giao.',403);
  const {h}=access(user,id);
  if(!h.fulfillmentIssue||h.status==='payment_review')fail('Việc bàn giao đã thay đổi.',409);
  const checkingDelivery=['sending','unknown','failed'].includes(h.deliveryStatus);
  if(checkingDelivery?!['sent','retry'].includes(input.resolution):input.resolution!=='reopen')
   fail('Xác nhận kết quả gửi sau khi kiểm tra hội thoại.',409);
  const sent=input.resolution==='sent';
  const result=transaction(()=>{
   const next=put('plan_handoffs',{...h,fulfillmentIssue:'',...(sent?{deliveryStatus:'sent',deliveredAt:now(),deliveredManually:true}:
    checkingDelivery?{deliveryStatus:null,deliveryMessageId:null}: {})},h.version);
   audit(user.id,sent?'plan_link_manually_confirmed':'plan_fulfillment_reopened',h.id,{resolution:input.resolution,previousMessageId:h.deliveryMessageId});
   return next;
  });
  return {status:result.deliveryStatus||result.status};
 }
 if(['sources','source'].includes(action)&&method==='GET'){const {c}=id.startsWith('draft:')?draftAccess(user,id):access(user,id);return action==='sources'?listPlanSources(user,c.id):getPlanSource(user,c.id,url.searchParams.get('id')||'');}
 if(id.startsWith('draft:')){draftAccess(user,id);if(action==='save'&&method==='POST')return savePlan(user,id,input,(await readPlanCatalog()).tasks);if(['preview','export'].includes(action)){/* Continue through the saved profile routes below. */}else{if(action==='editor'&&method==='GET')return editorData(user,id);if(action==='master'&&method==='GET')return (await readPlanCatalog()).tasks.filter(t=>t.video_date===url.searchParams.get('date')&&(!url.searchParams.get('group')||t.nhom===url.searchParams.get('group'))&&!t.is_deleted).sort((a,b)=>a.day-b.day||(a.sort_order||0)-(b.sort_order||0));return undefined;}}
 if(action==='editor'&&method==='GET')return editorData(user,id);
 if(action==='master'&&method==='GET'){access(user,id);const date=url.searchParams.get('date'),group=url.searchParams.get('group');return (await readPlanCatalog()).tasks.filter(t=>t.video_date===date&&(!group||t.nhom===group)&&!t.is_deleted).sort((a,b)=>a.day-b.day||(a.sort_order||0)-(b.sort_order||0));}
 if(action==='save'&&method==='POST')return savePlan(user,id,input,(await readPlanCatalog()).tasks);
 if(['preview','export'].includes(action)&&method==='GET'){const {h,order,c}=id.startsWith('draft:')?draftAccess(user,id):access(user,id);const {payload,saved}=profile(h,order,c);if(!saved)fail('Phác đồ chưa được lưu.',409);const tasks=payload.is_customized?saved.tasks:planFor(payload,(await readPlanCatalog()).tasks,[]);if(action==='preview')return {customer:payload,tasks,version:saved.version,mode:'local_workflow'};return {schema:'taophacdo.social-handoff.v1',handoffId:h.id,order:{code:order.code,total:order.total,paid:order.paid},paymentConfirmation:{source:h.source==='chat_without_payment'?'payment_not_required_for_creation':'staff_confirmed_in_local_workspace',references:all('payments').filter(p=>p.orderId===order.id&&p.amount>0).map(p=>p.reference)},customer:Object.fromEntries(Object.entries(payload).filter(([k])=>!['token','link'].includes(k))),tasks,exportedAt:now(),note:'Hồ sơ bàn giao từ localhost; cần nhân viên có quyền kiểm tra trước khi lưu ở taophacdo.'};}
 return undefined;
}
