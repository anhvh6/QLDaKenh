import {all,kindsRevision} from './store.mjs';
import {permittedChannels} from './taophacdo.mjs';
import {scopeCareChats} from './student-care.mjs';
import {hasAccess} from './access-control.mjs';
import {commentPresentation} from './comment-presentation.mjs';
import {filterDeletedChats} from './chat-delete.mjs';
import {filterDisconnectedChats} from '../public/chat-connection-state.js';
import {unreadThreadCount} from '../public/inbox-model.js';
import {commentGroupKey,unreadCommentCount} from '../public/comment-presentation.js';
import {StateCache} from './state-cache.mjs';

const cache=new StateCache();
export const unreadRevision=()=>kindsRevision([
 'conversations','connections','customers','messages','settings','team_members','channel_teams',
 'journeys','learner_source_facts','study_plans','staff_handoffs','chat_reminders','orders','plan_handoffs'
]);

export function unreadNavigation(user,scopeRevision){
 const revision=unreadRevision(),key=user.id+':'+scopeRevision;
 const cached=cache.get(key,revision);
 if(cached)return cached;
 const channels=permittedChannels(user);
 const canSee=id=>!channels||channels.has(id);
 const state={user,connections:all('connections',{readonly:true}).filter(c=>canSee(c.id)),
  conversations:all('conversations',{readonly:true}).filter(c=>canSee(c.connectionId)),messages:[]};
 filterDeletedChats(state);
 filterDisconnectedChats(state);
 const chat=hasAccess(user,'menu.inbox'),comments=hasAccess(user,'menu.comments');
 const unreadKeys=new Set(state.conversations.filter(c=>c.kind==='comment'&&c.unread).map(commentGroupKey));
 const commentRows=comments?state.conversations.filter(c=>c.kind==='comment'&&unreadKeys.has(commentGroupKey(c))):[];
 state.conversations=state.conversations.filter(c=>chat&&c.kind!=='comment'&&c.unread);
 const scoped=scopeCareChats(state,user,{includeExceptions:false});
 const connections=user.role==='owner'?state.connections:state.connections.map(({accountId,...channel})=>channel);
 return cache.set(key,revision,{
  inbox:unreadThreadCount(scoped),
  comments:unreadCommentCount({connections,conversations:commentPresentation(commentRows)})
 });
}
