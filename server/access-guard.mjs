import {assertAccess,hasAccess,accessFor} from './access-control.mjs';
import {all,get} from './store.mjs';
import {heldEndDate} from '../public/learner-progress.js';
const deny=()=>{throw Object.assign(Error('Bạn không có quyền thực hiện thao tác này.'),{status:403});};
export function guardAccessRequest(user,path,method,url,input={}){
 if(user.role==='owner')return;
 const require=key=>assertAccess(user,key),write=!['GET','HEAD'].includes(method);
 const conversationPath=path.match(/^\/api\/(?:chat\/|care\/|chatbot\/)?conversations\/([^/]+)/),messagePath=path.match(/^\/api\/(?:chat\/)?messages\/([^/]+)/),message=messagePath&&get('messages',messagePath[1]),conversation=get('conversations',conversationPath?.[1]||message?.conversationId||input.conversationId||'');
 if(conversation)require(conversation.kind==='comment'?'menu.comments':'menu.inbox');
 if(path.startsWith('/api/proxy/supabase/')){
  require('menu.phacdo');const part=path.slice('/api/proxy/supabase/'.length);
  if(/^(auth|functions)\//.test(part))return deny();
  const table=part.replace(/^rest\/v1\//,'');
  if(['roles','permissions','role_permissions','admin_users'].includes(table))return deny();
  if(table==='customers'){
   if(!write)require('plan.view_students');else if(method==='DELETE')require('plan.delete_student');else if(!['add_student','edit_student','edit_email','approve_email','delete_student','restore_student'].some(p=>hasAccess(user,'plan.'+p)))deny();return;
  }
  const tables={customer_devices:write?(method==='DELETE'?'delete_device':'approve_device'):'view_devices',customer_tasks:write?'edit_plan':'view_plan',master_video_tasks:write?'save_template':'view_plan',master_tasks:write?'save_template':'view_plan',plan_templates:write?'save_template':'view_plan',templates:write?'save_template':'view_plan',products:write?'manage_products':'view_products',attendance_logs:'view_reports',access_logs:'view_reports',video_groups:'save_template',ad_campaigns:'system_settings'};
  if(tables[table])return require('plan.'+tables[table]);
  const rpcs={get_client_customer:'view_students',get_client_tasks:'view_plan',get_master_tasks:'view_plan'};
  if(table.startsWith('rpc/')&&rpcs[table.slice(4)])return require('plan.'+rpcs[table.slice(4)]);
  return deny();
 }
 if(path==='/api/state'){
  const requested=url.searchParams.get('view'),shell=url.searchParams.get('shell');
  const view=requested==='workspace'&&['phacdo','settings'].includes(shell)?shell:requested;if(['dashboard','content','comments','inbox','products','orders','reports','phacdo','settings','automation'].includes(view))require('menu.'+view);return;
 }
 if(path==='/api/plans/catalog'&&method==='GET'){
  require('menu.phacdo');
  if(!hasAccess(user,'plan.view_plan')&&!hasAccess(user,'plan.save_template'))deny();
  return;
 }
 if(/^\/api\/plans\/learners\/[^/]+\/contact-link$/.test(path))return;
 if(path==='/api/plans/learners'&&method==='GET'){
  require('menu.phacdo');require('plan.view_students');return;
 }
 if(path==='/api/overview/learners'&&url.searchParams.get('scope')==='management'){
  require('menu.phacdo');require('plan.view_students');return;
 }
 if(/^\/api\/shipping\/shipments\/[^/]+\/customer-message$/.test(path)){require('menu.orders');require('menu.inbox');}
 const groups=[[/^\/api\/(contents|publications|copy)(\/|$)/,'content'],[/^\/api\/campaigns(\/|$)/,'campaigns'],[/^\/api\/comments(\/|$)/,'comments'],[/^\/api\/(chat|conversations|messages)(\/|$)/,'inbox'],[/^\/api\/products(\/|$)/,'products'],[/^\/api\/(orders|order-address)(\/|$)/,'orders'],[/^\/api\/(reports|overview|system\/metrics)(\/|$)/,'reports'],[/^\/api\/plans(\/|$)/,'phacdo']];
 for(const [pattern,menu]of groups)if(pattern.test(path)){if(menu==='inbox'&&(conversation||hasAccess(user,'menu.comments')))break;require('menu.'+menu);break;}
 const record=path.match(/^\/api\/records\/([^/]+)/);if(record){const menu={contents:'content',publications:'content',campaigns:'campaigns',products:'products',orders:'orders',conversations:'inbox',messages:'inbox'}[record[1]];if(menu)require('menu.'+menu);}
 if(path.startsWith('/api/plans/'))require('plan.'+(write?'edit_plan':'view_plan'));
 const setting=[[/^\/api\/(connections|oauth)/,'all'],[/^\/api\/chatbots?/,'chatbot'],[/^\/api\/(teams|channel-teams)/,'care-admin'],[/^\/api\/(backup|export|audit)/,'data'],[/^\/api\/customers\/directory/,'customers'],[/^\/api\/quick-replies/,'quick-replies'],[/^\/api\/conversation-tags/,'conversation-tags'],[/^\/api\/shipping\/accounts/,'shipping-accounts'],[/^\/api\/taophacdo/,'integration']].find(([p])=>p.test(path));
 if(setting){require('menu.settings');require('settings.'+setting[1]);}
}
export async function guardPlanCustomerWrite(user,method,url,input,read){
 const check=key=>assertAccess(user,'plan.'+key);
 const requireOne=keys=>{if(!keys.some(k=>hasAccess(user,'plan.'+k)))deny();};
 const patch=input;
 const lookup=new URL(url);
 const checked=['id','customer_id','email','pending_email','status','video_date','is_customized','updated_at'];
 lookup.searchParams.set('select',[...checked,'end_date'].join(','));
 lookup.searchParams.set('limit','2');
 if(method==='POST'){
  if(!patch.customer_id)deny();
  lookup.searchParams.set('customer_id','eq.'+patch.customer_id);
 }
 const previous=await read(lookup);
 if(!Array.isArray(previous)||previous.length>1)deny();
 const old=previous[0];
 if((old?.customer_id||patch.customer_id)==='GLOBAL_AD_CAMPAIGNS')check('system_settings');
 const canonical=old?.customer_id||patch.customer_id;
 const assigning=!!patch.video_date||patch.is_customized===true;
 if(assigning&&!old?.video_date&&!old?.is_customized&&
    all('plan_handoffs',{readonly:true}).some(row=>row.canonicalId===canonical&&row.status==='ready'&&row.lessonStartsAt))
  throw Object.assign(Error('Mở phác đồ từ lượt bàn giao của đơn đã thu đủ học phí.'),{status:409});
 if(old?.end_date===heldEndDate&&['start_date','end_date','duration_days'].some(key=>Object.hasOwn(patch,key)))
  throw Object.assign(Error('Kết thúc bảo lưu trước khi đổi thời hạn học.'),{status:409});
 if(!old){
  if(method!=='POST')throw Object.assign(Error('Hồ sơ đã thay đổi. Mở lại trước khi lưu.'),{status:409});
  check('add_student');
  if(patch.status==='DELETED')check('delete_student');
  if(patch.is_customized||patch.video_date)check('edit_plan');
  return null;
 }
 if(patch.id!==undefined&&old.id!==undefined&&patch.id!==old.id)deny();
 if(Object.keys(patch).some(k=>!checked.includes(k)&&k!=='created_at'))check('edit_student');
 if(patch.email!==undefined&&patch.email!==old.email){
  if(patch.email===old.pending_email&&patch.pending_email==='')requireOne(['approve_email','edit_email']);
  else check('edit_email');
 }
 if(patch.pending_email!==undefined&&patch.pending_email!==old.pending_email)requireOne(['approve_email','edit_email']);
 if(patch.status==='DELETED'&&old.status!=='DELETED')check('delete_student');
 if(patch.status!==undefined&&patch.status!=='DELETED'&&old.status==='DELETED')check('restore_student');
 if(['video_date','is_customized'].some(k=>patch[k]!==undefined&&patch[k]!==old[k]))check('edit_plan');
 if(patch.status!==undefined&&old.status!=='DELETED'&&patch.status!=='DELETED'&&patch.status!==old.status)check('edit_student');
 return old;
}
export function scopeAccessState(state,user){
 if(user.role==='owner')return state;const copy={...state},rights=accessFor(user);const clear=(key,fields)=>{if(!rights[key])for(const field of fields)if(Array.isArray(copy[field]))copy[field]=[];};
 clear('menu.content',['contents','publications','copyPlanSummaries','copyPlanCalendar']);clear('menu.campaigns',['campaigns']);clear('menu.orders',['orders','payments','returns']);clear('menu.products',['products']);clear('menu.phacdo',['plan_handoffs','study_plans','savedPlanSummaries']);
 const allowed=(state.conversations||[]).filter(c=>rights[c.kind==='comment'?'menu.comments':'menu.inbox']),ids=new Set(allowed.map(c=>c.id));copy.conversations=allowed;copy.messages=(state.messages||[]).filter(m=>ids.has(m.conversationId));
 if(!rights['settings.access'])copy.users=(state.users||[]).map(u=>u.id===user.id?u:{id:u.id,name:u.name,role:u.role,active:u.active});
 return copy;
}
