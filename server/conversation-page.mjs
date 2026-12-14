import {filterThreads,defaultFilters,normalize} from '../public/inbox-model.js';
import {channelConnected,isUnsyncedDisconnectedChat} from '../public/chat-connection-state.js';
import {commentGroups,commentGroupKey,matchesCommentGroup,normalizeCommentSearch} from '../public/comment-presentation.js';
import {chatWindow} from './chat-window.mjs';
import {db,get} from './store.mjs';
import {chatWindowFields} from './chat-snapshot-fields.mjs';

const pageSize=150;
const groupedComments=new WeakMap();
db.function('normalize_inbox_text',{deterministic:true},normalize);
const findInHistory=db.prepare(`SELECT 1 FROM records INDEXED BY idx_messages_live_order
 WHERE kind='messages' AND json_extract(data,'$.conversationId')=?
 AND json_extract(data,'$.deletedAt') IS NULL AND json_extract(data,'$.createdAt')>?
 AND instr(normalize_inbox_text(json_extract(data,'$.text')),?)>0 LIMIT 1`);
const commentTabs=['all','unread','pending','resolved','own','open'];
const chatCountTabs=['all','unread','action-needed','scheduled','waiting-reply'];

function pageBounds(rows,key,cursor){
 if(!cursor)return 0;
 try{
  const [direction,anchor,position]=JSON.parse(Buffer.from(cursor,'base64url').toString());
  if(!['next','previous'].includes(direction)||typeof anchor!=='string'||!Number.isSafeInteger(position)||position<0)return 0;
  const found=rows.findIndex(row=>key(row)===anchor);
  const index=found<0?position:found;
  const start=direction==='next'?index+Number(found>=0):index-pageSize;
  return start>=rows.length?Math.max(0,Math.floor((rows.length-1)/pageSize)*pageSize):Math.max(0,start);
 }catch{return 0;}
}
const cursor=(direction,key,position)=>Buffer.from(JSON.stringify([direction,key,position])).toString('base64url');

export function conversationPage(state,params){
 const comments=state.snapshotView==='comments';
 const tab=params.get('tab')||(comments?'pending':'all');
 const query=(params.get('q')||'').slice(0,500);
 const tags=params.getAll('tag'),channels=params.has('channels')?params.getAll('channel'):null;
 const target=params.get('conversation');
 const key=row=>comments?row.key:row.id;
 let rows,counts,groups;
 if(comments){
  let grouped=groupedComments.get(state);
  if(!grouped){
   groups=commentGroups(state.conversations,state.customers,state.connections);
   grouped={groups,queries:new Map()};
   groupedComments.set(state,grouped);
  }
  groups=grouped.groups;
  const keyword=normalizeCommentSearch(query),filterKey=JSON.stringify([keyword,tags,channels]);
  let model=grouped.queries.get(filterKey);
  if(!model){
   const matching=groups.filter(group=>matchesCommentGroup(group,'all',keyword,tags,channels));
   const tabs=new Map(commentTabs.map(name=>[name,matching.filter(group=>matchesCommentGroup(group,name,'',[],null))]));
   model={matching,tabs,counts:Object.fromEntries([...tabs].map(([name,items])=>[name,items.length]))};
   if(grouped.queries.size>=8)grouped.queries.delete(grouped.queries.keys().next().value);
   grouped.queries.set(filterKey,model);
  }
  rows=model.tabs.get(tab)||model.matching;
  counts=model.counts;
 }else{
  const filters={...defaultFilters,...state.chatFilters},historyMatches=new Map();
  const threads=name=>filterThreads(state,query,name,filters,(row,keyword)=>{
   if(!historyMatches.has(row.id))historyMatches.set(row.id,Boolean(findInHistory.get(row.id,row.clearedBefore||'',keyword)));
   return historyMatches.get(row.id);
  });
  rows=threads(tab);
  counts=Object.fromEntries(chatCountTabs.map(name=>[name,threads(name).length]));
 }
 const start=pageBounds(rows,key,params.get('cursor'));
 const page=rows.slice(start,start+pageSize);
 const ids=new Set(),byId=new Map(state.conversations.map(row=>[row.id,row]));
 const includeGroup=group=>{
  if(!group)return;
  for(const row of group.conversations){
   ids.add(row.id);
   if(byId.has(row.privateConversationId))ids.add(row.privateConversationId);
  }
 };
 if(comments){
  for(const group of page)includeGroup(group);
  if(byId.get(target)?.kind==='comment')includeGroup(groups.find(group=>group.key===commentGroupKey(byId.get(target))));
 }else{
  for(const row of page)ids.add(row.id);
  const requested=byId.get(target);
  if(requested&&requested.kind!=='comment')ids.add(target);
 }
 const conversations=state.conversations.filter(row=>ids.has(row.id));
 const customerIds=new Set(conversations.flatMap(row=>[row.customerId,row.learnerCustomerId]));
 if(!comments){
  for(const rows of [state.orders,state.journeys,state.chatPlanSummaries,state.staffHandoffs,state.chat_reminders]){
   for(const row of rows||[])if(row.customerId)customerIds.add(row.customerId);
  }
 }
 const notificationIds=new Set(state.notificationConversationIds);
 const connections=new Map((state.connections||[]).map(channel=>[channel.id,channel]));
 const deviceUnread=state.conversations.filter(row=>{
  if(!row.unread||!notificationIds.has(row.id))return false;
  const channel=connections.get(row.connectionId);
  return comments||channelConnected(channel)||isUnsyncedDisconnectedChat(row,channel);
 }).length;
 const firstId=!comments&&(ids.has(target)?target:params.get('preview')!=='0'&&page[0]?.id);
 const first=firstId&&get('conversations',firstId);
 const initialChatWindow=first?{conversationId:first.id,conversation:chatWindowFields(first),...chatWindow(first.id,new URLSearchParams({limit:'60'}),first.platformPins||[])}:undefined;
 return {...state,conversations,initialChatWindow,
  customers:state.customers.filter(row=>customerIds.has(row.id)).map(({notes,...row})=>row),
  identities:state.identities?.filter(row=>customerIds.has(row.customerId)),
  conversationCare:state.conversationCare?.filter(row=>ids.has(row.id)),
  chatbotConversations:state.chatbotConversations?.filter(row=>ids.has(row.id)),
  notificationConversationIds:state.notificationConversationIds?.filter(id=>ids.has(id)),
  unreadDeviceConversations:deviceUnread,
  conversationPage:{ids:page.map(row=>comments?row.latest.id:row.id),counts,total:rows.length,start,
   next:start+page.length<rows.length?cursor('next',key(page.at(-1)),start+page.length):null,
   previous:start&&page.length?cursor('previous',key(page[0]),start):null}
 };
}
