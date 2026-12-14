import {chatName} from './chat-names.js';
import {channelConnected,conversationActivityTime,hasConversationActivity,isUnsyncedDisconnectedChat} from './chat-connection-state.js';
import {rowIndex} from './row-index.js';
export {conversationConnected} from './chat-connection-state.js';
export const defaultFilters={type:'all',phone:'all',reply:'all',archive:'active',pinned:false,connectionId:'',connectionIds:null,tags:[],tagMode:'any',assignees:[],assigneeMode:'any',dateField:'lastAt',from:'',to:'',sort:'newest',customerId:''};
export const assignedIds=c=>[...new Set([...(c.assigneeIds||[]),...(c.assignee?[c.assignee]:[])])];
export const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLowerCase();
export const inboxTabs=[['all','Tất cả'],['unread','Chưa đọc'],['personal','Cá nhân'],['group','Nhóm'],['action-needed','Đợi xử lý'],['scheduled','Lên lịch'],['waiting-reply','Đợi phản hồi']];
export function inboxQueues(S,time=Date.now()){
 const mine=id=>!!id&&id===S.user?.id;
 const action=new Set((S.staffHandoffs||[]).filter(h=>!['resolved','cancelled'].includes(h.status)&&mine(h.assignedStaffId)).map(h=>h.conversationId)),scheduled=new Set();
 for(const r of S.chat_reminders||[]){if(r.status!=='pending')continue;const due=Date.parse(r.dueAt);if(due>time)scheduled.add(r.conversationId);}
 return {action,scheduled};
}
const threadCache=new WeakMap();
const listTabs=new Set(['all','personal','group']);
function threadIdentity(conversation){
 const {connectionId,threadType,externalUserId}=conversation;
 return externalUserId&&JSON.stringify([connectionId,threadType===1,externalUserId]);
}
export const invalidateThreadFilters=S=>threadCache.delete(S);
function threadData(S,f){
 const deps=[S.conversations,S.customers,S.connections,S.messages,S.staffHandoffs,S.chat_reminders,S.user?.id,JSON.stringify(f)];
 const hit=S.snapshotRevision&&threadCache.get(S);
 if(hit&&deps.every((dep,i)=>dep===hit.deps[i])&&Date.now()<hit.expires)return hit;
 const customers=rowIndex(S.customers),channels=rowIndex(S.connections),texts=new Map(),time=Date.now(),queues=inboxQueues(S,time);
 let expires=Infinity;
 for(const r of S.chat_reminders||[]){
  const due=Date.parse(r.dueAt);
  if(r.status==='pending'&&due>time)expires=Math.min(expires,due);
 }
 for(const m of S.messages||[])texts.set(m.conversationId,(texts.get(m.conversationId)||'')+' '+m.text);
 const from=f.from?Date.parse(f.from+'T00:00:00+07:00'):null,to=f.to?Date.parse(f.to+'T23:59:59.999+07:00'):null;
 const rows=S.conversations.filter(c=>!c.deletedAt&&c.kind!=='comment').filter(c=>{
  const channel=channels.get(c.connectionId);
  if(S.connections&&!channelConnected(channel)&&!isUnsyncedDisconnectedChat(c,channel))return false;
  const p=customers.get(c.customerId)||{},tags=c.tags||[],ids=assignedIds(c),phone=p.phone||p.sdt;
  if(f.type==='group'&&c.threadType!==1||f.type==='personal'&&c.threadType===1||f.type==='stranger'&&c.isFriend!==false)return false;
  if(f.phone==='yes'&&!phone||f.phone==='no'&&phone)return false;
  if(f.reply==='waiting'&&!c.waitingSince||f.reply==='read-waiting'&&(!c.waitingSince||c.unread))return false;
  if(f.archive==='active'&&c.archived||f.archive==='archived'&&!c.archived)return false;
  if(f.pinned&&!c.pinned||(Array.isArray(f.connectionIds)?!f.connectionIds.includes(c.connectionId):f.connectionId&&c.connectionId!==f.connectionId)||f.customerId&&c.customerId!==f.customerId)return false;
  if(f.tags.length){const match=t=>t==='__none__'?!tags.length:tags.includes(t);if(!(f.tagMode==='all'?f.tags.every(match):f.tags.some(match)))return false;}
  if(f.assignees.length){const match=id=>id==='__none__'?!ids.length:ids.includes(id);if(!(f.assigneeMode==='all'?f.assignees.every(match):f.assignees.some(match)))return false;}
  if(from!==null||to!==null){
   const stamp=Date.parse(c[f.dateField]||c.lastAt||c.createdAt);
   if(from!==null&&!(stamp>=from)||to!==null&&!(stamp<=to))return false;
  }
  return true;
 }).map(c=>{
  const p=customers.get(c.customerId),customerName=chatName(c,p);
  return {...c,customerName,searchText:normalize([customerName,p?.phone,p?.email,c.lastMessage,texts.get(c.id)].join(' '))};
 });
 const data={deps,rows,channels,queues,expires,queries:new Map()};
 if(S.snapshotRevision)threadCache.set(S,data);
 return data;
}
export function filterThreads(S,q='',status='all',f=defaultFilters,matchHistory){
 const {rows,channels,queues,queries}=threadData(S,f),keyword=normalize(q),searching=Boolean(q.trim()),key=JSON.stringify([keyword,searching,status]);
 if(queries.has(key))return queries.get(key);
 const knownTab=inboxTabs.some(([tab])=>tab===status),list=listTabs.has(status);
 const matching=rows.filter(c=>{
  if(!list&&S.connections&&!channelConnected(channels.get(c.connectionId)))return false;
  if(c.careHidden&&!searching||keyword&&!c.searchText.includes(keyword)&&!matchHistory?.(c,keyword))return false;
  if(status==='unread'&&!c.unread||status==='personal'&&c.threadType===1||status==='group'&&c.threadType!==1||status==='action-needed'&&!queues.action.has(c.id)||status==='scheduled'&&!queues.scheduled.has(c.id)||status==='waiting-reply'&&!c.waitingSince)return false;
  return knownTab||c.status===status;
 }).sort((a,b)=>{
  if(list){
   const activity=Number(hasConversationActivity(b))-Number(hasConversationActivity(a));
   if(activity)return activity;
   if(f.sort==='newest')return conversationActivityTime(b)-conversationActivityTime(a);
  }
  return (f.sort==='newest'?Number(!!b.unread)-Number(!!a.unread):0)||Number(!!b.pinned)-Number(!!a.pinned)||
   (f.sort==='waiting'?(Date.parse(a.waitingSince)||Infinity)-(Date.parse(b.waitingSince)||Infinity):
    f.sort==='oldest'?conversationActivityTime(a)-conversationActivityTime(b):conversationActivityTime(b)-conversationActivityTime(a));
 });
 const activeThreads=new Set(list?matching.filter(hasConversationActivity).map(threadIdentity).filter(Boolean):[]);
 const seen=new Set();
 const result=matching.filter(conversation=>{
  if(!hasConversationActivity(conversation)&&activeThreads.has(threadIdentity(conversation)))return false;
  const person=conversation.externalUserId||conversation.customerId;
  const text=conversation.lastMessage?.trim();
  if(!person||!text||conversation.threadType===1)return true;
  const key=JSON.stringify([conversation.connectionId,person,text,conversation.lastAt||null]);
  if(seen.has(key))return false;
  seen.add(key);return true;
 });
 if(queries.size>=32)queries.delete(queries.keys().next().value);
 queries.set(key,result);return result;
}
export function safeLink(url){if(typeof url!=='string'||!url.trim())return '';try{const u=new URL(url,typeof location==='object'?location.origin:'http://localhost');return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}}
export function unreadThreadCount(S,q='',filters=defaultFilters){return filterThreads(S,q,'unread',filters).length;}
