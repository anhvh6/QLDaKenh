import {all,audit,get,put} from './store.mjs';
import {fail,permission} from './domain.mjs';
import {assertAccess} from './access-control.mjs';
import {assertChannel,assertCustomer,normalizePhone} from './taophacdo.mjs';
import {directoryLearnerSource,directoryCanonicalLinks} from './learner-directory-source.mjs';
import {deletedLearner} from '../public/learner-progress.js';

export const contactName=value=>String(value||'').trim().normalize('NFC').toLocaleLowerCase('vi');
const searchText=value=>contactName(value).normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d');
export const activeContact=customer=>customer&&!customer.deletedAt&&!customer.mergedInto&&!customer.purgePending;
export const privatePlanChat=(chat,channel)=>chat?.externalUserId&&!chat.deletedAt&&!chat.groupUnavailable&&
 chat.kind!=='comment'&&Number(chat.threadType)!==1&&!(chat.privateReplyCommentId&&!chat.lastInboundAt)&&
 ['facebook','zalo','zalo_personal'].includes(channel?.provider)&&channel.status==='connected';

export function learnerContactIndex(){
 const customers=new Map(all('customers',{readonly:true}).filter(activeContact).map(row=>[row.id,row]));
 const channels=new Map(all('connections',{readonly:true}).map(row=>[row.id,row]));
 const chats=new Map(all('conversations',{readonly:true}).map(row=>[row.id,row]));
 const byCustomer=new Map();
 for(const chat of chats.values()){
  if(!customers.has(chat.customerId)||!privatePlanChat(chat,channels.get(chat.connectionId)))continue;
  if(!byCustomer.has(chat.customerId))byCustomer.set(chat.customerId,[]);
  byCustomer.get(chat.customerId).push(chat);
 }
 return {customers,channels,chats,byCustomer,links:new Map(all('learner_contact_links',{readonly:true}).map(row=>[row.id,row]))};
}

export function resolveLearnerLink(index,id,customer,origin){
 const saved=index.links.get(id);
 const effective=saved||origin||{customerId:customer?.id};
 const target=index.customers.get(effective.customerId);
 const available=index.byCustomer.get(target?.id)||[];
 const chats=effective.conversationId
  ?available.filter(chat=>chat.id===effective.conversationId&&
    (!effective.connectionId||chat.connectionId===effective.connectionId&&String(chat.externalUserId||'')===effective.externalUserId))
  :available;
 return {saved,target,chats,linked:!!effective.conversationId||!!saved?.customerId||!!chats.length,
  explicit:!!saved?.customerId,fromChat:!saved&&!!origin?.conversationId};
}

export const planChatOrigin=(plan,handoff,customerId)=>plan?.chatOrigin||
 (handoff?.conversationId?{customerId,conversationId:handoff.conversationId}:undefined);

export function learnerEmail(row){
 const valid=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value||'').trim())?String(value).trim():'';
 const email=valid(row?.email),pendingEmail=valid(row?.pending_email);
 return {email,pendingEmail,verified:!!email&&contactName(email)!==contactName(pendingEmail)};
}

const allowed=(user,customer,chat)=>{
 try{assertCustomer(user,customer.id);if(chat)assertChannel(user,chat.connectionId);return true;}catch{return false;}
};
const summary=(index,customer,chat)=>({
 customerId:customer.id,conversationId:chat?.id||null,name:chat?.title||customer.name,phone:customer.phone||'',
 email:customer.email||'',channel:chat?index.channels.get(chat.connectionId)?.name||'Chat':'Khách hàng'
});

export async function learnerContactLinkRoute(path,method,input,user,url){
 const match=path.match(/^\/api\/plans\/learners\/([^/]+)\/contact-link$/);
 if(!match||!['GET','PUT'].includes(method))return undefined;
 assertAccess(user,'menu.phacdo');
 assertAccess(user,'plan.view_students');
 assertAccess(user,'menu.inbox');
 if(method==='PUT')assertAccess(user,'plan.edit_student');
 permission(user,'customers');
 const id=decodeURIComponent(match[1]);
 const source=await directoryLearnerSource();
 const remote=source.rows.find(row=>String(row.customer_id)===id);
 const index=learnerContactIndex(),plans=all('study_plans',{readonly:true});
 const canonical=directoryCanonicalLinks([...index.customers.values()],plans,new Set([id])).get(id);
 const customer=index.customers.get(canonical);
 const plan=plans.find(row=>row.id===id&&row.customerId===canonical);
 if(remote?deletedLearner(remote):!customer||customer.learnerDeleted)fail('Không tìm thấy hồ sơ học viên.',404);
 if(customer)assertCustomer(user,customer.id);
 const origin=planChatOrigin(plan,plan&&get('plan_handoffs',plan.handoffId),canonical);
 if(method==='PUT'){
  const previous=index.links.get(id);
  if((input.version??0)!==(previous?.version||0))fail('Liên kết vừa thay đổi. Tải lại hồ sơ.',409);
  if(previous?.customerId){
   const oldTarget=index.customers.get(previous.customerId);
   const oldChat=index.chats.get(previous.conversationId);
   if(oldTarget&&!allowed(user,oldTarget,oldChat))fail('Bạn không có quyền sửa liên kết này.',403);
  }
  const unlink=input.customerId===null&&input.conversationId==null;
  const chat=index.chats.get(input.conversationId);
  const target=index.customers.get(input.customerId);
  if(!unlink){
   if(!target||!allowed(user,target,chat))fail('Khách hàng hoặc hội thoại không khả dụng.',404);
   if(input.conversationId&&(!chat?.externalUserId||chat.customerId!==target.id||!privatePlanChat(chat,index.channels.get(chat.connectionId))))
    fail('Chọn hội thoại riêng đang kết nối.',409);
   if(!(index.byCustomer.get(target.id)||[]).some(row=>allowed(user,target,row)))fail('Khách hàng chưa có hội thoại riêng đang kết nối.',409);
   if([...index.links.values()].some(row=>row.id!==id&&row.customerId===target.id)||
      [...directoryCanonicalLinks([...index.customers.values()],plans)].some(([key,value])=>key!==id&&value===target.id))
    fail('Khách hàng đã gắn với một hồ sơ học viên khác.',409);
  }
  const saved=put('learner_contact_links',{id,customerId:unlink?null:target.id,conversationId:unlink?null:chat?.id||null,
   connectionId:chat?.connectionId,externalUserId:chat?.externalUserId&&String(chat.externalUserId),actorId:user.id},previous?.version);
  index.links.set(id,saved);
  audit(user.id,unlink?'learner_contact_unlinked':'learner_contact_linked',id,{customerId:saved.customerId,conversationId:saved.conversationId});
 }
 const link=resolveLearnerLink(index,id,customer,origin);
 const visible=link.chats.filter(chat=>allowed(user,link.target,chat));
 const query=url.searchParams.get('q')?.trim().slice(0,200)||'';
 const needle=searchText(query),phone=normalizePhone(query);
 const results=[];
 if(needle.length>=2){
  for(const [customerId,chats] of index.byCustomer){
   const target=index.customers.get(customerId);
   if(!allowed(user,target))continue;
   const permitted=chats.filter(chat=>allowed(user,target,chat));
   const matches=value=>searchText(value).includes(needle);
   const contactMatch=[target.name,target.phone,target.email].some(matches)||(phone&&phone===normalizePhone(target.phone));
   if(!permitted.length)continue;
   if(contactMatch)results.push(summary(index,target));
   for(const chat of permitted)if((contactMatch||matches(chat.title))&&chat.externalUserId)results.push(summary(index,target,chat));
   if(results.length>=20)break;
  }
 }
 return {
  version:link.saved?.version||0,linked:link.linked,explicit:link.explicit,
  target:link.linked&&link.target&&allowed(user,link.target)&&(!link.chats.length||visible.length)
   ?summary(index,link.target,visible.length===1?visible[0]:null):null,
  conversationCount:visible.length,phoneSource:!remote?.sdt&&visible.length===1&&normalizePhone(link.target?.phone)?'Khách hàng liên kết':'',
  ...learnerEmail(remote),results:results.slice(0,20)
 };
}
