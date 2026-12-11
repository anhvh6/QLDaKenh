import {all,get,kindsRevision} from './store.mjs';
import {permittedChannels} from './taophacdo.mjs';

const conversationFields=[
 'id','version','kind','customerId','connectionId','externalUserId','externalId','threadType',
 'title','localGroupName','status','mode','archived','pinned','unread','tags','assignee','assigneeIds',
 'waitingSince','lastAt','lastMessage','createdAt','updatedAt','isFriend',
 'clearedBefore','remoteDeleted','groupUnavailable','friendRequestPending','friendSyncedAt','lastInboundAt',
 'privateReplyCommentId','learnerMemberId','carePermissions','careTaskDismissed','careHidden','careTaskPrompt','learnerCustomerId','learnerMode','learnerStage',
 'privateReplySourceId','privateReplySentAt','privateMessagingAllowedAt','privateReplyUsedAt',
 'privateConversationId','externalCommentId','postId','postTitle','postUrl','postCreatedAt',
 'lastCommentDirection','ownComment','authorProfileUrl'
];
const inboxCommentFields=['id','version','kind','connectionId','customerId','unread','status','careHidden','lastAt','ownComment','remoteDeleted','externalCommentId'];
const pick=(row,keys)=>Object.fromEntries(keys.filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]]));

export function conversationListRow(row,{inbox=false}={}){
 if(inbox&&row.kind==='comment')return pick(row,inboxCommentFields);
 const copy=pick(row,conversationFields);
 if(row.group){
  const {members=[],memberCount,memberIds=[],ownId,name,avatar}=row.group;
  copy.group={name,avatar,ownId,membersPreview:members.length>2,memberCount:Math.max(members.length,Number(memberCount)||0),
   memberIds:[...new Set([...memberIds,...members.map(m=>m.id)])],
   members:members.slice(0,2).map(m=>pick(m,['id','name','avatar']))};
 }
 return copy;
}

export const chatWindowFields=row=>pick(row,['version','group','platformPins']);
export const chatTagRow=row=>pick(row,['id','version','name','color','row','active','sortOrder','createdAt']);
export const chatResourcesRevision=()=>kindsRevision(['assets','templates','quick_reply_topics','media_categories','settings']);
export function chatResources(user,kind){
 if(kind==='replies'){
  return {templates:all('templates',{readonly:true}),quick_reply_topics:all('quick_reply_topics',{readonly:true})};
 }
 const allowed=permittedChannels(user);
 return {
  assets:all('assets',{readonly:true}).filter(a=>!a.connectionId||!allowed||allowed.has(a.connectionId)),
  mediaCategories:all('media_categories',{readonly:true}),
  mediaFavorites:get('settings','media-favorites-'+user.id)?.ids||[]
 };
}
