import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {parse} from 'acorn';
import {traverse} from 'estraverse';
import {createPhacdoFixture,customersPath,rosterPath} from '../scripts/bench-phacdo-perf.mjs';

const time=Date.parse('2026-12-13T05:40:00Z');
const end='2026-12-18';
const noChat='Không có đoạn chat — không gửi nhắc';
const name='Học Viên Mẫu HU';
const reminderPath='/api/care/learner-reminders';
const jsx=(type,props)=>({type,props});
const nodes=node=>Array.isArray(node)?node.flatMap(nodes):
 node?.props?[node,...nodes(node.props.children)]:node==null?[]:[node];

function renderLearnerTable(source,readDetail){
 const code=process.env.PLAN_BUNDLE_PATH?readFileSync(process.env.PLAN_BUNDLE_PATH,'utf8'):source;
 const ast=parse(code,{ecmaVersion:'latest',sourceType:'module'});
 let component;
 traverse(ast,{enter(node){
  if(node.type==='VariableDeclarator'&&node.id.name==='requestDetail'){
   component=this.parents().findLast(parent=>parent.type==='ArrowFunctionExpression');
   this.break();
  }
 }});
 assert.ok(component,'Locate the management component emitted by the integration build');
 const componentCode=code.slice(component.start,component.end);
 // Retain bindings inside the emitted component. Supply only its JSX runtime,
 // hooks and dependencies from the surrounding bundle.
 let cursor=0,roster;
 const state=[],effects=[];
 const icons=Object.fromEntries([...componentCode.matchAll(/g\.jsx(?:s)?\(([A-Za-z_$][\w$]*),/g)]
  .map(([,id])=>[id,id]));
 const render=runInNewContext('('+componentCode+')',{
  ...icons,
  A:{
   useState(initial){const index=cursor++;if(!(index in state))state[index]=initial;
    return [state[index],value=>{state[index]=typeof value==='function'?value(state[index]):value;}];},
   useRef(current){return {current};},
   useMemo(compute){return compute();},
   useEffect(effect,dependencies){assert.ok(Array.isArray(dependencies));effects.push(dependencies);}
  },
  g:{jsx,jsxs:jsx},usePlanPage:()=>({data:roster,pending:!roster}),
  planRosterStatus:()=>jsx('p',{children:'Đang tải học viên'}),
  Cv:()=>new Map(),wd:()=>({revenue:0,profit:0}),qt:()=> '2026-12-13',
  pr:()=>new Date(time),xn:value=>new Date(value),Hi:()=>25,hc:value=>value,ope:()=>'',
  cl:(date,days)=>new Date(date.getTime()+days*86400000),
  Zr:value=>value,fn:{ACTIVE:'ACTIVE'},planPaging:{Pager:'Pager'},
  Mt:{getCustomerById:readDetail},readPlanDetail:(id,load)=>load(id)
 });
 return data=>{roster=data;cursor=0;effects.length=0;return nodes(render({products:[]}));};
}

test('Embedded learners and chat-only renewal review use the application routes',async t=>{
 t.mock.timers.enable({apis:['Date'],now:time});
 const fixture=await createPhacdoFixture();
 t.after(()=>fixture.close());
 const {load,call,rows}=fixture;
 rows.splice(0,rows.length,{
  id:'email-only',customer_id:'email-only',customer_name:name,email:'phuong-thao@example.test',pending_email:null,
  status:'ACTIVE',is_customized:true,sdt:'',start_date:'2026-11-18',end_date:end,created_at:'2026-11-18',updated_at:'2026-12-12'
 });
 const {all,get,put}=await load('server/store.mjs');
 const {planRenewalTick}=await load('server/plan-renewal.mjs');
 const req=async(path,method='GET',body,status=200)=>{
  const response=await call(path,{method,body});
  assert.equal(response.status,status,response.raw.toString());
  return response.json();
 };
 const {user}=await req('/api/bootstrap');
 assert.equal((await call('/api/health')).status,200);

 await t.test('Chat entry saves nickname and exact conversation, with phone sourced from incoming messages',async()=>{
  process.env.PLAN_REMOTE_CATALOG='0';
  try{
   put('connections',{id:'chat-fixture',name:'Zalo fixture',provider:'zalo_personal',mode:'demo',status:'connected'});
   put('customers',{id:'chat-learner',name:'Tên CRM',phone:'0901234567'});
   const chat=put('conversations',{id:'qa-chat',customerId:'chat-learner',title:'Nick Học Viên',
    connectionId:'chat-fixture',externalUserId:'nick-chat-peer',threadType:0,kind:'message',mode:'demo',status:'open'});
   put('conversations',{...chat,id:'other-chat',externalUserId:'different-peer',title:'Nick khác'});
   put('messages',{conversationId:chat.id,direction:'incoming',status:'demo',text:'Cho mình xin link phác đồ nhé.'});
   put('messages',{conversationId:'other-chat',direction:'incoming',status:'demo',text:'Số mình là 0905555555.'});
   const handoff=await req('/api/plans/prepare','POST',{customerId:'chat-learner',conversationId:chat.id});
   const path='/api/plans/'+encodeURIComponent(handoff.id);
   const editor=await req(path+'/editor');
   assert.equal(editor.customer.customer_name,'Nick Học Viên');
   assert.equal(editor.customer.sdt,'');
   const input={customer_name:'Tên nhập nhầm',sdt:'0904444444',start_date:'2026-11-18',duration_days:30,is_customized:true};
   const plan=await req(path+'/save','POST',{version:0,customer:input,tasks:[{day:1,title:'Bài tập fixture'}]});
   assert.equal(plan.customer_name,'Nick Học Viên');
   assert.equal(plan.sdt,'');
   assert.equal(plan.end_date,end);
   assert.equal(get('customers','chat-learner').phone,'0901234567');
   assert.deepEqual(get('study_plans',plan.customer_id).chatOrigin,{
    customerId:'chat-learner',conversationId:chat.id,connectionId:'chat-fixture',externalUserId:'nick-chat-peer'
   });
   assert.equal(get('plan_handoffs',handoff.id).conversationId,chat.id);
   // Message sharing exercises the normal reply route in demo mode.
   await req('/api/conversations/'+chat.id+'/messages','POST',{
    version:get('conversations',chat.id).version,text:'Phác đồ của bạn: https://phacdo.com/client/'+plan.customer_id
   });
   assert.equal(all('messages').find(row=>row.direction==='outgoing').conversationId,chat.id);
   const contact=await req('/api/plans/learners/'+plan.customer_id+'/contact-link');
   assert.equal(contact.target.conversationId,chat.id);
   put('messages',{conversationId:chat.id,direction:'incoming',status:'demo',text:'SĐT của mình là 0908888888.'});
   const saved=await req(path+'/save','POST',{version:plan.planVersion,customer:input,tasks:[{day:1,title:'Bài tập fixture'}]});
   assert.equal(saved.sdt,'0908888888');
  }finally{process.env.PLAN_REMOTE_CATALOG='1';}
 });

 await t.test('render the emitted Học viên component with a real roster response and open learner detail',async()=>{
  const entry=await call('/plan-ui/index.html');
  assert.equal(entry.status,200);
  const asset=entry.raw.toString().match(/src="(\/plan-ui\/assets\/index-[^"?]+\.js\?v=[^"]+)"/)[1];
  const bundle=await call(asset);
  assert.equal(bundle.status,200);
  const roster=await req(rosterPath+'?view=management');
  assert.equal(roster.count,1);
  const render=renderLearnerTable(bundle.raw.toString(),async id=>(await req(customersPath+'?customer_id=eq.'+id))[0]);
  assert.ok(render().includes('Đang tải học viên'));
  const row=render(roster).find(node=>node?.props?.id==='customer-row-email-only');
  assert.ok(row,'A learner row was rendered');
  assert.ok(nodes(row).some(node=>typeof node==='string'&&node.toLocaleLowerCase('vi')===name.toLocaleLowerCase('vi')),
   JSON.stringify(nodes(row).filter(node=>typeof node==='string')));
  await row.props.onClick();
  assert.ok(render(roster).some(node=>typeof node==='string'&&node.startsWith('SỬA HỌC VIÊN:')&&
   node.toLocaleLowerCase('vi').endsWith(name.toLocaleLowerCase('vi'))),'Learner detail renders after opening a row');
  console.log('Học viên · customer-row-email-only · SỬA HỌC VIÊN: '+name);
 });

 await t.test('review shows email-only row without controls, sends via exact chat once, worker skips email-only',async()=>{
  const link=await req('/api/plans/learners/email-only/contact-link');
  assert.equal(link.verified,true);
  assert.equal(link.conversationCount,0);
  assert.equal(link.target,null);
  // Even a previously published and delivered schedule cannot send without a current chat.
  const customer=put('customers',{id:'email-contact',name,email:rows[0].email,planCustomerId:'email-only'});
  const order=put('orders',{id:'email-order',customerId:customer.id,total:1,paid:1});
  const handoff=put('plan_handoffs',{id:'email-handoff',customerId:customer.id,orderId:order.id,status:'saved_local',deliveryStatus:'sent'});
  put('study_plans',{id:'email-only',customerId:customer.id,customer:rows[0],publishedAt:'2026-11-18',handoffId:handoff.id,lastOrderId:order.id});
  const reminders=await req(reminderPath);
  assert.equal(reminders.eligibleCount,1);
  const [emailOnly]=reminders.rows.filter(row=>row.name===name);
  const [viaChat]=reminders.rows.filter(row=>row.name==='Nick Học Viên');
  assert.equal(emailOnly.endDate,end);
  assert.equal(emailOnly.reason,noChat);
  assert.ok(emailOnly.scheduled);
  assert.equal(emailOnly.canSend,false);
  assert.equal(viaChat.canSend,true);
  assert.equal(viaChat.conversationId,'qa-chat');

  const handlers={};
  let title,markup;
  const previousWindow=globalThis.window,previousDocument=globalThis.document;
  globalThis.window={addEventListener(){}};
  globalThis.document={addEventListener(type,callback){handlers[type]=callback;},
   querySelector:()=>({textContent:title})};
  try{
   const {initPlans}=await load('public/plans.js');
   initPlans({state:{user},api:()=>req(reminderPath),modal(next,body){title=next;markup=body;}});
   const button={dataset:{plan:'review-reminders'},disabled:false};
   await handlers.click({target:{closest:selector=>selector==='[data-plan]'?button:null},preventDefault(){},stopImmediatePropagation(){}});
   assert.equal(title,'Duyệt nhắc gia hạn');
   const entry=markup.match(/<div class="check-label" data-reminder-row>(.*?)<\/div>/g)
    .find(row=>row.includes(name));
   assert.ok(!/<(?:button|input)\b/.test(entry));
   assert.match(markup,/<label class="check-label" data-reminder-row><input name="reminder"/);
   console.log(entry.replace('<br>','\n').replace(/<[^>]+>/g,''));
  }finally{globalThis.window=previousWindow;globalThis.document=previousDocument;}

  const before=all('messages').length;
  const worker={time,days:7,actorId:user.id,expiring:'Sắp hết hạn {end_date}',expired:'Đã hết hạn {end_date}'};
  const attempted=[];
  await planRenewalTick({...worker,send:(...args)=>{attempted.push(args);throw Error('Unexpected delivery');}});
  assert.deepEqual(attempted,[]);
  assert.equal(all('messages').length,before);
  assert.deepEqual(await req(reminderPath,'POST',{ids:[emailOnly.id,viaChat.id]}),{sent:1,skipped:1,review:0});
  assert.deepEqual(await req(reminderPath,'POST',{ids:[viaChat.id]}),{sent:0,skipped:1,review:0});
  assert.equal(all('messages').filter(row=>row.direction==='outgoing'&&row.text.includes('18/12/2026')).length,1);
  const [delivery]=all('plan_renewal_deliveries');
  assert.equal(delivery.conversationId,'qa-chat');
  assert.equal(delivery.channel,'chat');
  assert.equal(delivery.status,'sent');

  const plan=get('study_plans',viaChat.learnerId);
  const chatOrder=put('orders',{id:'chat-order',customerId:plan.customerId,total:1,paid:1});
  put('plan_handoffs',{...get('plan_handoffs',plan.handoffId),orderId:chatOrder.id,deliveryStatus:'sent'});
  put('study_plans',{...plan,lastOrderId:chatOrder.id,publishedAt:'2026-11-18'});
  assert.ok((await req(reminderPath)).rows.find(row=>row.id===viaChat.id).scheduled);
  await planRenewalTick({...worker,send:(...args)=>{attempted.push(args);throw Error('Unexpected repeat');}});
  assert.deepEqual(attempted,[]);
  assert.equal(all('plan_renewal_deliveries').length,1);

  const chat=get('conversations','qa-chat');
  put('conversations',{...chat,deletedAt:new Date(time).toISOString()});
  const rowsAfterDelete=(await req(reminderPath)).rows;
  const rowAfterDelete=rowsAfterDelete.find(row=>row.learnerId===viaChat.learnerId);
  assert.equal(rowAfterDelete.reason,noChat);
  assert.equal(rowAfterDelete.canSend,false);
  assert.equal(rowAfterDelete.conversationId,undefined);

  // Production plans may lack lastOrderId/handoffId; building candidates must not throw.
  assert.equal(get('orders',undefined),null);
  const bare=put('customers',{id:'bare-contact',name:'Bare Plan',planCustomerId:'bare-plan'});
  put('study_plans',{id:'bare-plan',customerId:bare.id,customer:{...rows[0],customer_id:'bare-plan',customer_name:'Bare Plan'},publishedAt:'2026-11-18'});
  assert.ok(Array.isArray((await req(reminderPath)).rows));
 });
});
