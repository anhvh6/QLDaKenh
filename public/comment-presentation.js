import {channelConnected,conversationConnected} from './chat-connection-state.js';

export const commentAwaitingReply=c=>c.status!=='resolved'&&c.lastCommentDirection==='incoming';

const clock=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'});
export function commentMessageTime(value,now=new Date()){
 if(!value)return '';
 const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';
 const day=date.format(d),today=date.format(new Date(now)),hour=clock.format(d);
 return day===today?hour:hour+' · '+(day.slice(-4)===today.slice(-4)?day.slice(0,5):day);
}
export const normalizeCommentSearch=value=>String(value??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d').replace(/\s+/g,' ').trim();
export function commentAuthorName(person,conversation){
 const name=person?.name?.trim();
 if(name&&name!=='Khách từ bình luận')return name;
 const id=String(conversation?.externalUserId||conversation?.externalCommentId||conversation?.id||'');
 return id?'Khách #'+(id.length>16?id.slice(0,4)+'…'+id.slice(-8):id):'Người bình luận';
}

export const commentGroupKey=c=>c.externalCommentId?JSON.stringify([c.connectionId,c.externalCommentId]):c.id;
const removedCommentKeys=conversations=>new Set(conversations.filter(c=>c.kind==='comment'&&c.remoteDeleted&&c.externalCommentId).map(commentGroupKey));

export function commentGroups(conversations,customers,channels){
 const byChannel=new Map(channels.map(c=>[c.id,c]));
 const byCustomer=new Map(customers.map(c=>[c.id,c]));
 const groups=new Map(),removed=removedCommentKeys(conversations);
 for(const c of conversations){
  if(c.kind!=='comment'||c.deletedAt||c.remoteDeleted||!channelConnected(byChannel.get(c.connectionId)))continue;
  const key=commentGroupKey(c);if(removed.has(key))continue;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(c);
 }
 return [...groups].map(([key,rows])=>{
  rows.sort((a,b)=>String(b.lastAt||'').localeCompare(String(a.lastAt||'')));
  const latest=rows[0],person=byCustomer.get(latest.customerId),channel=byChannel.get(latest.connectionId);
  const own=rows.every(c=>c.ownComment===true||Boolean(channel.accountId&&String(c.externalUserId)===String(channel.accountId)&&c.lastCommentDirection==='outgoing'));
  const name=own?(channel.remoteName||channel.name||'Của kênh'):commentAuthorName(person,latest);
  return {key,conversations:rows,latest,lastAt:latest.lastAt,person,channel,name,own,
   unread:!own&&rows.some(c=>c.unread),awaiting:!own&&commentAwaitingReply(latest),resolved:latest.status==='resolved',
   search:normalizeCommentSearch([name,...rows.map(c=>c.lastMessage)].join(' '))};
 }).sort((a,b)=>String(b.lastAt||'').localeCompare(String(a.lastAt||'')));
}

export function matchesCommentGroup(group,filter,query,tags,channels){
 if(channels!==null&&!channels.includes(group.latest.connectionId))return false;
 if(!group.conversations.some(c=>commentMatchesTags(c,tags))||!group.search.includes(query))return false;
 if(filter==='own')return group.own;
 if(filter==='all')return true;
 if(group.own)return false;
 if(filter==='pending')return group.awaiting;
 if(filter==='unread')return group.unread&&!group.resolved;
 if(filter==='resolved')return group.resolved;
 if(filter==='open')return !group.resolved&&!group.awaiting;
 return true;
}

export function distinctCommentMessages(messages){
 const byExternalId=new Map(),result=[];
 for(const message of messages){
  if(!message.externalId){result.push(message);continue;}
  const previous=byExternalId.get(message.externalId);
  if(!previous||message.deletedAt&&!previous.deletedAt||Boolean(message.deletedAt)===Boolean(previous.deletedAt)&&String(message.updatedAt||'')>String(previous.updatedAt||''))
   byExternalId.set(message.externalId,message);
 }
 return [...result,...byExternalId.values()].filter(m=>!m.deletedAt).sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
}

export const commentDraftReady=(text,assets,sending)=>!sending&&(Boolean(String(text||'').trim())||assets.length>0);

export const publicCommentTemplates=[
 {id:'thanks',name:'Cảm ơn',text:'Cảm ơn bạn đã quan tâm và để lại bình luận!'},
 {id:'follow-up',name:'Kiểm tra thêm',text:'Cảm ơn bạn đã góp ý. Mình sẽ kiểm tra thêm và phản hồi tại đây.'},
 {id:'clarify',name:'Hỏi thêm chi tiết',text:'Bạn có thể nói rõ hơn về phần mình cần hỗ trợ để mình trả lời chính xác hơn không?'}
];
export function commentProfileURL(c,channel){
 const explicit=c?.authorProfileUrl;try{if(explicit){const u=new URL(explicit);if(u.protocol==='https:')return u.href;}}catch{}
 const id=String(c?.externalUserId||'');if(!id||id===String(c?.externalCommentId||''))return '';
 if(channel?.provider==='facebook'&&/^\d+$/.test(id))return 'https://www.facebook.com/profile.php?id='+encodeURIComponent(id);
 if(channel?.provider==='youtube'&&/^UC[\w-]+$/.test(id))return 'https://www.youtube.com/channel/'+id;
 return '';
}
export function commentPrivateChat(c,channel,conversations){
 if(!c?.privateConversationId||channel?.status!=='connected'||!['facebook','zalo','zalo_personal'].includes(channel.provider))return null;
 return conversations.find(peer=>peer.id===c.privateConversationId&&peer.connectionId===c.connectionId&&peer.kind!=='comment'&&!peer.deletedAt&&peer.threadType!==1)||null;
}
export const visibleComment=(S,c)=>c.kind==='comment'&&!c.deletedAt&&!c.remoteDeleted&&conversationConnected(S,c);
export const commentMatchesTags=(c,tags=[])=>!tags.length||tags.some(t=>(c.tags||[]).includes(t));
export function unreadCommentGroups(S){
 const keys=new Set(S.conversations.filter(c=>visibleComment(S,c)&&c.unread).map(commentGroupKey));
 return commentGroups(S.conversations.filter(c=>c.kind==='comment'&&keys.has(commentGroupKey(c))),[],S.connections)
  .filter(group=>matchesCommentGroup(group,'unread','',[],null));
}
export const unreadCommentCount=S=>unreadCommentGroups(S).length;
export function commentLikeState(message,liked){return {...message,liked,likeCount:Math.max(0,Number(message.likeCount||0)+(Number(liked)-Number(!!message.liked)))};}
