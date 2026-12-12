import {all,get,kindsRevision} from './store.mjs';
import {kinds} from './domain.mjs';
import {extraKinds,scopeState} from './taophacdo.mjs';
import {scopeCareChats} from './student-care.mjs';
import {filterDeletedChats} from './chat-delete.mjs';
import {filterDisconnectedChats} from '../public/chat-connection-state.js';
import {operationalReportTotals} from '../public/report-model.js';
import {carrierOrdersState,shippingState} from './shipping.mjs';
import {orderRoutingState} from './order-routing.mjs';
import {orderPOSFields,orderWorkspaceState} from './order-workspace.mjs';
import {contentSnapshot} from './content-snapshot.mjs';
import {commentSyncSummary} from './comments.mjs';
import {botState} from './chatbot.mjs';
import {copyStateSummary} from './copy-state-summary.mjs';
const permissions=['teams','team_members','channel_teams','settings','learner_source_facts','journeys','staff_handoffs','chat_reminders','study_plans','plan_handoffs'];
export const contentRevision=()=>kindsRevision(['contents','publications','assets','connections','campaigns','products','notifications','customers','conversations','orders','copy_posts','copy_videos','copy_plans','copy_sources',...permissions]);
const orderKinds=['orders','shipments','products','customers','connections','conversations','journeys'];
export const pageRevision=view=>view==='orders'?kindsRevision([...orderKinds,'settings','pos_links','pos_accounts','shipping_accounts','carrier_orders','payments','returns']):view==='automation'?kindsRevision(['workflows','tasks','settings']):view==='settings'?kindsRevision(['connections','comment_sync','settings','teams','team_members','channel_teams','ai_connections','chatbots','chatbot_routes','staff_handoffs','templates','assets','customers','conversations','chatbot_runs']):view==='phacdo'?kindsRevision(['customers','conversations','connections',...permissions]):view==='products'?kindsRevision(['products','settings']):view==='reports'?kindsRevision(['publications','contents','copy_plans','copy_plan_items','connections','customers','conversations','orders','shipments','carrier_orders','pos_links','payments','returns',...permissions]):kindsRevision(['contents','publications','assets','connections','campaigns','products','notifications','copy_posts','copy_videos','copy_plans','copy_sources','copy_plan_items','customers','conversations','orders','shipments','carrier_orders','pos_links','payments','returns',...permissions]);
function base(user,{revision,providers,users},view){const state={user,providers,snapshotView:view,snapshotRevision:revision,pageCompact:true,settings:get('settings','general')||{name:'Mộc Workspace',timezone:'Asia/Ho_Chi_Minh'},users,mediaFavorites:[],mediaCategories:[],copyPlanCalendar:[],copyPlanSummaries:[],savedPlanSummaries:[],chatPlanSummaries:[],staffHandoffs:[],chatMentions:[],chatbotRuns:[],chatbotConversations:[],aiConnections:[],chatbots:[],chatbotRoutes:[],notificationConversationIds:[],conversationCare:[]};for(const key of [...kinds,...extraKinds])if(key!=='settings')state[key]=[];return state;}
export function pageSnapshot(view,user,options){
 if(view==='automation'){const state=base(user,options,view);state.workflows=all('workflows');state.tasks=all('tasks');return state;}
 if(view==='settings'){let state=base(user,options,view);state.connections=all('connections');state=scopeState(state,user);state.connections=state.connections.map(c=>({...c,syncStatus:commentSyncSummary(c),...(c.provider==='tiktok'?{tiktokSandbox:String(process.env.TIKTOK_CLIENT_KEY||'').startsWith('sb')}:{} )}));if(user.role!=='owner')state.connections=state.connections.map(({accountId,apiVersion,...c})=>c);state.oauthConfiguration=options.oauthConfiguration||{};if(options.chatbot){if(user.role==='owner'){state.templates=all('templates');state.assets=all('assets');}Object.assign(state,botState(user,{}, {settingsOnly:true}));}return state;}
 if(view==='phacdo'){
  let state=base(user,options,view);state.plan_handoffs=all('plan_handoffs');
  const plans=all('study_plans').filter(p=>!p.registrationOnly||p.customer?.video_date||p.customer?.is_customized);
  state.savedPlanSummaries=plans.map(p=>({id:p.id,customerId:p.customerId,handoffId:p.handoffId||'draft:'+p.customerId}));
  const ids=new Set([...state.plan_handoffs,...state.savedPlanSummaries].map(p=>p.customerId));
  state.customers=[...ids].map(id=>get('customers',id)).filter(Boolean);
  if(!['owner','manager'].includes(user.role)){
   state.connections=all('connections');state.conversations=all('conversations');state.journeys=all('journeys');
   filterDeletedChats(state);filterDisconnectedChats(state);state=scopeState(state,user);
  }
  state.customers=state.customers.map(({id,name})=>({id,name}));
  state.plan_handoffs=state.plan_handoffs.map(({id,customerId,status,orderCode,canonicalId,conversationId,source,staffDueAt,lessonStartsAt,deliveryStatus,deliveredAt,fulfillmentIssue,reason})=>({id,customerId,status,orderCode,canonicalId,conversationId,source,staffDueAt,lessonStartsAt,deliveryStatus,deliveredAt,fulfillmentIssue,reason}));
  for(const key of ['connections','conversations','journeys'])state[key]=[];
  return state;
 }
 if(view==='orders'){
  let state=base(user,options,view);
  for(const key of [...orderKinds,'payments','returns'])state[key]=all(key,{readonly:true});
  filterDeletedChats(state);filterDisconnectedChats(state);
  state=scopeState(state,user);
  const links=new Set(state.orders.flatMap(order=>[order.conversationId,order.sourceConversationId]).filter(Boolean));
  state.conversations=state.conversations.filter(c=>links.has(c.id));
  if(state.conversations.length)state=scopeCareChats(state,user,{includeExceptions:false});
  state.conversations=state.conversations.filter(c=>!c.careHidden)
   .map(({id,connectionId,customerId,kind})=>({id,connectionId,customerId,kind}));
  state.connections=state.connections.map(({id,name,provider,mode,status})=>({id,name,provider,mode,status}));
  state.orders=orderPOSFields(state.orders);
  state.carrierOrders=carrierOrdersState(user);
  state.shippingAccounts=shippingState(user);
  state.orderWorkspace=orderWorkspaceState(user);
  state.orderRouting=orderRoutingState();
  return state;
 }
 if(view==='products'){const state=base(user,options,view);state.products=all('products');return state;}
 let state=view==='calendar'?{...contentSnapshot(user,options),snapshotView:view,pageCompact:true}:base(user,options,view);
 for(const key of ['conversations','customers','orders','shipments','payments','returns','connections','journeys','chat_reminders'])state[key]=all(key);
 if(view==='reports'){state.publications=all('publications');state.contents=all('contents');Object.assign(state,copyStateSummary(user.id,all));}
 filterDeletedChats(state);filterDisconnectedChats(state);state=scopeCareChats(scopeState(state,user),user,{includeExceptions:false});
 if(view==='calendar'){Object.assign(state,copyStateSummary(user.id,all));state.orders=[];state.payments=[];state.returns=[];return state;}
 state.orders=orderPOSFields(state.orders);if(user.role==='owner')state.carrierOrders=all('carrier_orders');state.operationalReportTotals=operationalReportTotals(state);
 state.orders=state.orders.map(({id,source,status,total,paid})=>({id,source,status,total,paid}));
 for(const key of ['customers','conversations','connections','contents','publications','copyPlanCalendar','copyPlanSummaries','shipments','carrierOrders','payments','returns','journeys','chat_reminders','conversationCare','notificationConversationIds'])state[key]=[];
 return state;
}
