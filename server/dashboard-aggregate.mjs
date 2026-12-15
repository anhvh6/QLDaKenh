import {createHash} from 'node:crypto';
import {unreadThreadCount} from '../public/inbox-model.js';
import {operationalReportTotals} from '../public/report-model.js';
import {all,db,kindsRevision} from './store.mjs';
import {commentPresentation} from './comment-presentation.mjs';
import {scopeState} from './taophacdo.mjs';
import {scopeCareChats} from './student-care.mjs';
import {filterDeletedChats} from './chat-delete.mjs';
import {filterDisconnectedChats} from '../public/chat-connection-state.js';
import {dashboardData} from '../public/dashboard-model.js';
import {backgroundDashboardMessages,dashboardMessageRevision,dashboardMessages} from './dashboard-state.mjs';
import {copyStateSummary} from './copy-state-summary.mjs';
import {orderPOSFields} from './order-workspace.mjs';
const read=kind=>all(kind,{readonly:true});
const dashboardKinds=['connections','contents','publications','conversations','customers','orders','shipments',
 'tasks','journeys','chat_reminders','payments','staff_handoffs','carrier_orders','messages','copy_plans',
 'copy_plan_items','copy_videos','team_members','channel_teams','settings','learner_source_facts',
 'study_plans','plan_handoffs','pos_links','pos_accounts'];
export const dashboardRevision=()=>kindsRevision(dashboardKinds)+':'+JSON.stringify(db.prepare('SELECT id,role,active FROM users ORDER BY id').all());
export function dashboardScopeRevision(user){
 const rows=db.prepare("SELECT kind,id,version FROM records WHERE kind IN ('team_members','channel_teams','settings','learner_source_facts','journeys','study_plans','staff_handoffs') ORDER BY kind,id").all();
 return createHash('sha256').update(JSON.stringify([user.id,user.role,db.prepare('SELECT id,role,active FROM users ORDER BY id').all(),rows])).digest('hex');
}
export function dashboardCountsFor(user,{messages=dashboardMessages(),time=Date.now()}={}){
 const state={user,assets:[]};
 for(const key of ['connections','contents','publications','conversations','customers','orders','shipments','tasks','journeys','chat_reminders','payments'])state[key]=read(key);
 state.staffHandoffs=read('staff_handoffs').filter(h=>['owner','manager'].includes(user.role)||h.assignedStaffId===user.id);
 if(user.role==='owner')state.carrierOrders=read('carrier_orders');
 state.messages=messages;Object.assign(state,copyStateSummary(user.id,read));
 filterDeletedChats(state);filterDisconnectedChats(state);state.conversations=commentPresentation(state.conversations);state.orders=orderPOSFields(state.orders);
 const scoped=scopeCareChats(scopeState(state,user),user,{includeExceptions:false}),data=dashboardData(scoped,time);
 // Persist numeric counts only; never names, messages, phone numbers or tokens.
 return {scopeRevision:dashboardScopeRevision(user),counts:{...Object.fromEntries(Object.entries(data).map(([key,rows])=>[key,rows.length])),unreadInbox:unreadThreadCount(scoped)},reports:operationalReportTotals(scoped)};
}
export async function refreshDashboardCounts(store){
 let heads,time;
 for(const user of db.prepare('SELECT id,role,active FROM users WHERE active=1').all()){
  const revision=dashboardRevision();
  const key='dashboard-counts:'+user.id+':'+user.role,prior=store.read(key);
  if(prior?.reports?.platforms&&prior.scopeRevision===dashboardScopeRevision(user)&&prior.sourceRevision===revision&&Date.now()-prior.updatedAt<60000)continue;
  if(heads?.revision!==dashboardMessageRevision()){
   time=Date.now();
   heads=await backgroundDashboardMessages(time);
   // A concurrent import may have changed the live heads while the worker was reading.
   if(heads.revision!==dashboardMessageRevision())return;
  }
  const current=db.prepare('SELECT id,role,active FROM users WHERE id=?').get(user.id);
  if(!current?.active||current.role!==user.role)continue;
  await store.refresh(key,()=>dashboardCountsFor(user,{messages:heads.messages,time}),{revision:dashboardRevision(),minInterval:60000});
  await new Promise(resolve=>setImmediate(resolve));
 }
}
