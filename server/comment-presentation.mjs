import {db,chatMessageRevision} from './store.mjs';
// Indexed latest delivered interaction; notes and failed sends never answer a customer.
const directions=new Map();
const latest=db.prepare(`SELECT json_extract(data,'$.direction') direction FROM records INDEXED BY idx_messages_live_order WHERE kind='messages' AND json_extract(data,'$.conversationId')=? AND json_extract(data,'$.direction') IN ('incoming','outgoing') AND json_extract(data,'$.deletedAt') IS NULL AND COALESCE(json_extract(data,'$.status'),'') NOT IN ('failed','unknown','sending') ORDER BY json_extract(data,'$.createdAt') DESC,id DESC LIMIT 1`);
const root=db.prepare(`SELECT json_extract(data,'$.direction') direction FROM records INDEXED BY idx_messages_conversation_external
 WHERE kind='messages' AND json_extract(data,'$.conversationId')=? AND json_extract(data,'$.externalId')=?
 ORDER BY updated_at DESC LIMIT 1`);
function commentDirection(c){
 const revision=chatMessageRevision(c.id),cached=!db.isTransaction&&directions.get(c.id);
 if(cached&&cached.revision===revision&&cached.externalId===c.externalCommentId)return cached;
 const value={revision,externalId:c.externalCommentId,last:latest.get(c.id)?.direction||null,
  own:!!c.externalCommentId&&root.get(c.id,c.externalCommentId)?.direction==='outgoing'};
 if(!db.isTransaction){
  directions.delete(c.id);directions.set(c.id,value);
  if(directions.size>20000)directions.delete(directions.keys().next().value);
 }
 return value;
}
export function commentPresentation(conversations){
 const peers=new Map();for(const c of conversations)if(c.kind!=='comment'&&!c.deletedAt&&!c.remoteDeleted&&c.threadType!==1){if(c.externalUserId)peers.set(c.connectionId+':external:'+c.externalUserId,c.id);if(c.customerId)peers.set(c.connectionId+':customer:'+c.customerId,c.id);}
 return conversations.map(c=>{
  if(c.kind!=='comment')return c;
  const direction=commentDirection(c);
  return {...c,lastCommentDirection:direction.last,ownComment:c.ownComment??direction.own,
   privateConversationId:peers.get(c.connectionId+':external:'+c.externalUserId)||peers.get(c.connectionId+':customer:'+c.customerId)||null};
 });
}
