import {kindsRevision,stateRevision} from './store.mjs';
import {pageRevision,contentRevision} from './page-snapshots.mjs';
import {unreadRevision} from './unread-navigation.mjs';
import {commentsRevision} from './comments-snapshot.mjs';
import {inboxKinds} from './inbox-kinds.mjs';
// Publishing screens do not need an event for typing/presence/learner writes.
export function realtimeRevision(view){
 if(view==='phacdo'||view==='orders')return pageRevision(view)+':'+unreadRevision();
 if(view==='calendar')return pageRevision(view)+':'+unreadRevision();
 if(view==='comments')return commentsRevision()+':'+unreadRevision();
 if(view==='inbox')return kindsRevision([...inboxKinds,'messages'])+':'+unreadRevision();
 return view==='content'?contentRevision()+':'+kindsRevision(['media_categories'])+':'+unreadRevision():stateRevision();
}
