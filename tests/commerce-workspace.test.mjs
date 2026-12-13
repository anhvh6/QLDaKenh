import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import test,{after,before} from 'node:test';
import {csvText,parseCommerceCsv} from '../public/commerce-model.js';
import {orderGridRows} from '../public/orders-grid.js';
import {filterOrderRows} from '../public/order-workspace-model.js';
import {orderPrintHTML} from '../public/order-editor-tools.js';
import {orderTotals} from '../public/order-totals.js';
import {operationalReportTotals} from '../public/report-model.js';

const directory=mkdtempSync(join(tmpdir(),'commerce-test-'));
process.env.DATA_DIR=directory;
process.env.PLAN_REMOTE_CATALOG='0';
process.env.SUPABASE_URL='https://mainflow-fixture.invalid';
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
const {all,db,get,put,saveSecret,transaction}=await import('../server/store.mjs');
const {server}=await import('../server/index.mjs');
const {orderAction,reply}=await import('../server/domain.mjs');
const {orderStatusMessageTick,recoverOrderStatusMessages}=await import('../server/order-status-messages.mjs');
const {observeCareMessage}=await import('../server/taophacdo.mjs');
const {consultationTick}=await import('../server/consultation-review.mjs');
const {fulfillPaidPlans}=await import('../server/plan-fulfillment.mjs');
const {paidLessonStart}=await import('../server/plan-fulfillment-rules.mjs');
const serve=server.listeners('request')[0];
let cookie,csrf;
async function request(method,url,body){
 const req=Object.assign(Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))]),{
  method,url,headers:{...(cookie?{cookie,'x-csrf-token':csrf}:{}),...(body?{'content-type':'application/json'}:{})}
 });
 const headers=new Headers();
 const res=Object.assign(new EventEmitter(),{
  statusCode:200,req,
  setHeader:(name,value)=>headers.set(name,value),
  getHeader:name=>headers.get(name),
  writeHead(status,values){this.statusCode=status;this.headersSent=true;for(const [name,value] of Object.entries(values))headers.set(name,value);}
 });
 const response=new Promise(resolve=>{res.end=raw=>{res.emit('finish');resolve({status:res.statusCode,headers,body:JSON.parse(raw)});};});
 await serve(req,res);
 return response;
}
async function ok(method,url,body){
 const result=await request(method,url,body);
 assert.equal(result.status,200,result.body.error);
 return result.body;
}
before(async()=>{
 const setup=await request('POST','/api/setup',{name:'Test Owner',email:'commerce@example.test',password:'commerce-fixture-2026'});
 assert.equal(setup.status,200);
 cookie=setup.headers.get('set-cookie').split(';')[0];
 csrf=setup.body.csrf;
});
after(()=>{db.close();rmSync(directory,{recursive:true,force:true});});

const catalog='/api/products/commerce/products';
const importPath='/api/orders/commerce/orders/import';
const orderPath=id=>'/api/orders/'+id;
test('catalog and imported order share SKU, stock ledger, partial return, refund and reporting',async()=>{
 const legacy=put('products',{id:'legacy',id_sp:'ORIGINAL-SKU',name:'Hàng cũ',sku:'OLD',price:120000,stock:15,reserved:2});
 put('customers',{id:'qa-customer',name:'Khách thử',phone:'0900000000',address:'Địa chỉ thử'});
 const product=await ok('POST',catalog,{name:'Hàng mới',sku:'0002',barcode:'00123',price:125000,stock:7,parentId:'legacy'});
 assert.equal(product.parentId,undefined);
 assert.equal(product.barcode,'00123');

 const rows=parseCommerceCsv(csvText([['customerId','items','salesChannel'],['qa-customer','[{"productId":"legacy","quantity":3}]','online']]));
 const batchId='commerce-fixture-import';
 const failed=await request('POST',importPath,{rows:[...rows,{...rows[0],customerId:'missing'}],batchId});
 assert.equal(failed.status,400);
 assert.match(failed.body.error,/Dòng 3/);
 assert.equal(all('orders').length,0);
 assert.equal(all('order_imports').length,0);
 assert.deepEqual(await ok('POST',importPath,{rows,batchId}),{count:1});
 assert.deepEqual(await ok('POST',importPath,{rows,batchId}),{count:1});
 assert.equal((await request('POST',importPath,{rows:[{...rows[0],source:'other'}],batchId})).status,409);
 assert.equal(all('orders').length,1);
 const [order]=all('orders');
 assert.equal(order.salesChannel,'online');
 assert.equal(order.status,'draft');
 assert.equal(order.items[0].sku,'OLD');
 assert.equal(order.total,360000);

 const updated=await ok('PUT',catalog+'/legacy',{name:'Hàng đổi tên',price:130000,productType:'physical',version:legacy.version});
 assert.equal(updated.id_sp,'ORIGINAL-SKU');
 assert.equal(updated.reserved,2);
 assert.equal((await request('PUT',catalog+'/legacy',{version:legacy.version,price:1})).status,409);
 assert.equal(get('orders',order.id).items[0].price,120000);
 assert.equal(get('orders',order.id).items[0].name,'Hàng cũ');

 await ok('POST',orderPath(order.id)+'/action',{action:'confirm',version:order.version});
 assert.equal(get('products','legacy').reserved,5);
 assert.equal((await request('PUT',catalog+'/legacy',{version:get('products','legacy').version,stock:4})).status,400);

 const preparing=get('orders',order.id);
 const preparationPath=importPath.replace('/import','/'+order.id+'/preparation');
 assert.equal((await request('PUT',preparationPath,{status:'packing',version:order.version})).status,409);
 await ok('PUT',preparationPath,{status:'packing',version:preparing.version});
 assert.equal(get('products','legacy').reserved,5);
 assert.equal(orderGridRows({orders:all('orders')})[0].displayStatus,'packing');

 const shipment=await ok('POST',orderPath(order.id)+'/shipments',{carrier:'manual',tracking:'FIXTURE-1'});
 assert.equal((await request('PUT',preparationPath,{status:'waiting_stock',version:get('orders',order.id).version})).status,409);
 const update=status=>ok('POST','/api/shipments/'+shipment.id+'/action',{status});
 await update('in_transit');
 await update('delivered');
 assert.deepEqual([get('products','legacy').stock,get('products','legacy').reserved],[12,2]);
 await ok('POST',orderPath(order.id)+'/action',{action:'pay',amount:360000,reference:'fixture payment'});
 await ok('POST',orderPath(order.id)+'/action',{action:'return',reason:'fixture',items:[{productId:'legacy',quantity:1,restock:true}]});
 await ok('POST',orderPath(order.id)+'/action',{action:'refund',amount:120000,reference:'fixture refund'});
 assert.equal(get('orders',order.id).status,'partially_returned');
 assert.equal(get('orders',order.id).paid,240000);
 assert.equal(get('products','legacy').stock,13);
 assert.equal((await request('POST',orderPath(order.id)+'/action',{action:'return',reason:'fixture',items:[{productId:'legacy',quantity:3,restock:true}]})).status,400);
 assert.deepEqual(all('stock').filter(row=>row.orderId===order.id).map(row=>row.type).sort(),['dispatch','reserve','return']);
 const state={orders:all('orders'),shipments:all('shipments'),payments:all('payments')};
 const gridRows=orderGridRows(state);
 assert.equal(gridRows[0].displayStatus,'partially_returned');
 const grid=orderTotals(gridRows),report=operationalReportTotals(state);
 assert.equal(grid.total,360000);
 assert.equal(grid.paid,240000);
 assert.equal(grid.paid,report.paid);
 for(const key of ['total','cod','fee','shippingFee'])assert.equal(grid[key],report[key]);
 assert.equal(db.prepare('SELECT 1 FROM migrations WHERE version=2').get(),undefined);
 assert.equal((await request('GET','/api/orders/commerce/live')).status,404);
 assert.equal((await request('POST','/api/products/commerce/purchase',{})).status,404);
});

test('CSV preserves Unicode, quoted fields and protects against Excel formulas',()=>{
 const rows=[['sku','name','quantity'],['0002','Dòng 1, "mẫu"\nDòng 2',-2]];
 assert.deepEqual(parseCommerceCsv(csvText(rows)),[{sku:'0002',name:rows[1][1],quantity:'-2'}]);
 assert.equal(parseCommerceCsv('sku;name\r\nA;"Mẫu; xanh"')[0].name,'Mẫu; xanh');
 assert.match(csvText([['=1+2','@test']]),/"'=1\+2","'@test"/);
 assert.throws(()=>parseCommerceCsv('sku,name\nA,"x'),/Thiếu dấu nháy/);
});

test('web-created draft can be edited, filtered, printed, confirmed and cancelled with consistent stock',async()=>{
 const customer=put('customers',{id:'editor-customer',name:'Đỗ Thị An',phone:'0901234501',address:'Địa chỉ fixture'});
 const product=await ok('POST',catalog,{name:'Sản phẩm in <mẫu>',sku:'PRINT-01',price:125000,stock:5});
 const order=await ok('POST','/api/orders',{
  customerId:customer.id,salesChannel:'online',items:[{productId:product.id,quantity:1}]
 });
 const path=orderPath(order.id);
 const editor=await ok('GET',path+'/editor');
 assert.equal(editor.order.version,order.version);
 assert.equal(editor.products.find(item=>item.id===product.id).sku,'PRINT-01');
 const input={
  version:order.version,items:[{productId:product.id,quantity:2}],receiverName:customer.name,
  phone:customer.phone,address:customer.address,discount:10000,shippingFee:15000,printNote:'Giao giờ hành chính'
 };
 const edited=await ok('PATCH',path+'/editor',input);
 assert.equal(edited.total,255000);
 assert.equal(edited.salesChannel,'online');
 assert.equal((await request('PATCH',path+'/editor',input)).status,409);
 const rows=orderGridRows({orders:[edited],customers:[customer]});
 const prefs=await ok('GET','/api/orders/workspace');
 await ok('PUT','/api/orders/workspace',{...prefs,views:[{
  id:'view-online-fixture',name:'Đơn mới Online',filters:{
   workflow:'new',salesChannel:'online',search:'do thi an',
   from:new Date(edited.createdAt).toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}),minTotal:'255000'
  }
 }]});
 const saved=await ok('GET','/api/orders/workspace');
 const [selected]=filterOrderRows(rows,saved.views[0].filters);
 assert.equal(selected.id,order.id);
 const print=orderPrintHTML(selected,'Mới');
 assert.ok(print.includes('Sản phẩm in &lt;mẫu&gt;'));
 assert.ok(print.includes('Giao giờ hành chính'));
 assert.ok(print.includes('255.000'));
 assert.equal((await request('POST',path+'/action',{action:'confirm',version:order.version})).status,409);
 assert.equal(get('products',product.id).reserved,0);
 const confirmed=await ok('POST',path+'/action',{action:'confirm',version:edited.version});
 assert.equal(get('products',product.id).reserved,2);
 assert.equal((await request('PATCH',path+'/editor',{...input,version:confirmed.version})).status,409);
 const cancelled=await ok('POST',path+'/action',{action:'cancel',version:confirmed.version});
 assert.equal(cancelled.status,'cancelled');
 assert.deepEqual([get('products',product.id).stock,get('products',product.id).reserved],[5,0]);
});

test('catalog course → private chat order → full payment and consultation → once-only plan delivery',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.now()});
 const customer=put('customers',{id:'plan-fixture',name:'Học viên kiểm thử'});
 const connection=put('connections',{id:'plan-chat-fixture',provider:'zalo_personal',mode:'demo',status:'connected'});
 const chat=put('conversations',{id:'course-chat',customerId:customer.id,connectionId:connection.id,externalUserId:'course-chat-user',status:'open',kind:'message',threadType:0});
 const message=put('messages',{conversationId:chat.id,direction:'incoming',text:'SĐT 0901234567'});
 observeCareMessage(chat,message);
 const due=Date.now()+2*60000;
 const reminder=await ok('POST','/api/chat/conversations/'+chat.id+'/reminders',{
  title:'Tư vấn khóa học fixture',dueAt:new Date(due).toISOString()
 });
 const course=await ok('POST',catalog,{name:'Khóa học kiểm thử',sku:'QA-COURSE',productType:'course',price:500000});
 const order=await ok('POST','/api/orders',{customerId:customer.id,conversationId:chat.id,sourceMessageId:message.id,salesChannel:'online',items:[{productId:course.id,quantity:1}]});
 assert.equal(order.sourceMessageId,message.id);
 assert.equal(order.items[0].productId,course.id);
 assert.equal(order.requiresShipping,false);
 await ok('POST',orderPath(order.id)+'/action',{action:'confirm',version:order.version});
 await ok('POST',orderPath(order.id)+'/action',{action:'pay',amount:100000,reference:'Cọc fixture khóa học'});
 assert.equal(all('plan_handoffs').some(row=>row.orderId===order.id),false);
 await ok('POST',orderPath(order.id)+'/action',{action:'pay',amount:400000,reference:'Thanh toán đủ fixture khóa học'});
 const handoff=all('plan_handoffs').find(row=>row.orderId===order.id);
 assert.equal(handoff?.consultationRequired,true);
 const actorId=db.prepare('SELECT id FROM users WHERE role=?').get('owner').id;
 const link='https://example.test/client/commerce-fixture';
 let publications=0;
 const fulfillment={group:'chuẩn',actorId,send:reply,instructions:'Mở bài học tại {link}.',
  catalog:async()=>({tasks:[{day:1,nhom:'chuẩn',video_date:'2026-12-01'}]}),
  publish:async profile=>{publications++;return {...profile,updated_at:new Date().toISOString(),link};}
 };
 t.mock.timers.setTime(Date.parse(handoff.lessonStartsAt));
 await fulfillPaidPlans(fulfillment);
 assert.equal(publications,0);

 consultationTick();
 const review=get('consultation_reviews','consultation:'+reminder.id);
 assert.equal(review?.status,'open');
 const confirmed=await ok('POST','/api/chat/consultation-reviews/'+encodeURIComponent(review.id),{
  version:review.version,answer:'CONSULTED'
 });
 const time=Date.parse(paidLessonStart(confirmed.answeredAt).at);
 t.mock.timers.setTime(time-1);
 await fulfillPaidPlans(fulfillment);
 assert.equal(publications,0);
 t.mock.timers.setTime(time);
 await fulfillPaidPlans(fulfillment);
 t.mock.timers.setTime(time+15000);
 await fulfillPaidPlans(fulfillment);
 assert.equal(publications,1);
 const delivery=get('plan_handoffs',handoff.id);
 assert.equal(delivery.consultationReminderId,reminder.id);
 assert.equal(Date.parse(delivery.lessonStartsAt),time);
 assert.equal(delivery.deliveryStatus,'sent',delivery.fulfillmentIssue);
 assert.equal(get('messages',delivery.deliveryMessageId).conversationId,chat.id);
 assert.equal(all('messages').filter(row=>row.direction==='outgoing'&&row.text.includes(link)).length,1);
 assert.equal(all('journeys').find(row=>row.customerId===customer.id).stage,'DANG_HOC');
});

test('cold order snapshot, detail and shipping reference share one recorded order',async()=>{
 const {orderAmounts,orderLinePrice,orderShipments}=await import('../public/order-totals.js');
 put('customers',{id:'mainflow-recipient',name:'Khách fixture',phone:'0905550011'});
 put('orders',{id:'mainflow-order',code:'MAIN-FLOW',customerId:'mainflow-recipient',phone:'0905550011',
  status:'confirmed',paid:10000,items:[{name:'Hàng fixture',quantity:2,unitPrice:30000}]});
 put('shipments',{id:'mainflow-waybill',orderId:'mainflow-order',carrier:'viettelpost',tracking:'MAIN-NEW',
  accountId:'fixture-carrier',status:'in_transit',cod:50000});
 put('carrier_orders',{id:'mainflow-same',reference:'MAIN-FLOW',accountId:'fixture-carrier',tracking:'MAIN-OLD',
  status:'cancelled',phone:'+84905550011',cod:15000});
 put('carrier_orders',{id:'mainflow-other',reference:'MAIN-FLOW',accountId:'fixture-carrier',tracking:'MAIN-OTHER',
  status:'in_transit',phone:'0905550022',cod:15000});
 put('contents',{id:'mainflow-unrelated',title:'Dữ liệu nội dung',body:'x'.repeat(200000)});
 assert.equal((await ok('GET','/api/health')).ok,true);
 const start=performance.now(),state=await ok('GET','/api/state?view=orders');
 const elapsed=performance.now()-start;
 assert.equal(state.snapshotView,'orders');
 assert.equal(state.contents.length,0);
 assert.equal(state.messages.length,0);
 const rows=orderGridRows(state).filter(row=>row.code==='MAIN-FLOW');
 assert.deepEqual(rows.map(row=>row.id),['mainflow-order','mainflow-other']);
 assert.equal(rows[0].tracking,'MAIN-NEW');
 assert.equal(rows[0].total,60000);
 const detail=await ok('GET','/api/orders/mainflow-order/editor');
 assert.equal(orderLinePrice(detail.order.items[0]),30000);
 assert.equal(orderAmounts(detail.order,orderShipments(detail.shipments).get(detail.order.id)).total,rows[0].total);
 const unchanged=await ok('GET','/api/state?view=orders&since='+state.snapshotRevision);
 assert.equal(unchanged.unchanged,true);
 const workspace=await ok('GET','/api/state?view=workspace');
 assert.ok(JSON.stringify(workspace).length-JSON.stringify(state).length>200000);
 assert.ok(elapsed<12000,'First order snapshot must finish within the browser timeout');
});

test('unread comment counts and chat counts survive compact navigation and clear on read',async()=>{
 const {unreadCommentCount}=await import('../public/comment-presentation.js');
 const {unreadThreadCount}=await import('../public/inbox-model.js');
 put('connections',{id:'mainflow-social',provider:'facebook',mode:'demo',status:'connected',name:'Kênh fixture'});
 put('customers',{id:'mainflow-commenter',name:'Người bình luận'});
 for(const [id,kind,unread] of [['mainflow-chat','message',true],['mainflow-comment','comment',true],
   ['mainflow-comment-duplicate','comment',true],['mainflow-comment-open','comment',false]]){
  put('conversations',{id,kind,unread,status:'open',connectionId:'mainflow-social',customerId:'mainflow-commenter',
   ...(kind==='comment'?{externalCommentId:id==='mainflow-comment-open'?'read-comment':'unread-comment'}:{})});
 }
 const plan=await ok('GET','/api/state?view=phacdo');
 const comments=await ok('GET','/api/state?view=comments');
 const inbox=await ok('GET','/api/state?view=inbox');
 assert.equal(plan.unreadNavigation.comments,unreadCommentCount(comments));
 assert.equal(plan.unreadNavigation.inbox,unreadThreadCount(inbox));
 assert.equal(plan.unreadNavigation.comments,1);
 assert.ok(plan.unreadNavigation.inbox>0);
 assert.deepEqual((await ok('GET','/api/state?view=products')).unreadNavigation,plan.unreadNavigation);
 for(const id of ['mainflow-comment','mainflow-comment-duplicate','mainflow-chat']){
  await ok('POST','/api/chat/conversations/'+id+'/read',{});
 }
 const updated=await ok('GET','/api/state?view=phacdo&since='+plan.snapshotRevision);
 assert.equal(updated.unreadNavigation.comments,0);
 assert.equal(updated.unreadNavigation.inbox,plan.unreadNavigation.inbox-1);
});

test('plan catalog is served by its collection endpoint and reminder eligibility is explicit',async()=>{
 put('master_video_tasks',{id:'mainflow-template',Video_date:'01/12/2026',Day:'Ngày 2',Title:'Bài fixture',is_deleted:'0'});
 put('master_video_tasks',{id:'mainflow-deleted-task',video_date:'2026-12-01',day:1,is_deleted:1});
 const plan=await ok('GET','/api/plans/catalog');
 assert.deepEqual(plan.tasks.filter(task=>task.id.startsWith('mainflow-')).map(task=>[task.id,task.video_date,task.day,task.title]),
  [['mainflow-template','2026-12-01',2,'Bài fixture']]);
 const end_date=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
 put('customers',{id:'mainflow-expiring',phone:'0905550044',name:'Học viên fixture'});
 put('learner_source_facts',{id:'mainflow-expiring',status:'ACTIVE',hasEffectivePlan:true,end_date});
 const missing=await ok('GET','/api/care/learner-reminders');
 assert.ok(missing.eligibility.chat>=1);
 put('conversations',{id:'mainflow-renewal-chat',customerId:'mainflow-expiring',connectionId:'mainflow-social',kind:'message',externalUserId:'mainflow-user'});
 const ready=await ok('GET','/api/care/learner-reminders');
 assert.equal(ready.eligibility.chat,missing.eligibility.chat-1);
 assert.equal(ready.eligibleCount,missing.eligibleCount+1);
 const reminder=ready.rows.find(row=>row.customerId==='mainflow-expiring');
 assert.ok(reminder);
 assert.deepEqual(await ok('POST','/api/care/learner-reminders',{ids:[reminder.id]}),{sent:1,skipped:0,review:0});
 assert.equal((await ok('GET','/api/care/learner-reminders')).eligibility.reviewed,ready.eligibility.reviewed+1);
});

test('master plan pagination runs through the server provider client and serves normalized records',async t=>{
 process.env.PLAN_REMOTE_CATALOG='1';
 process.env.SUPABASE_SERVICE_ROLE_KEY=randomUUID();
 t.after(()=>{
  process.env.PLAN_REMOTE_CATALOG='0';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
 });
 const {invalidatePlanCatalog}=await import('../server/supabase.mjs');
 t.after(invalidatePlanCatalog);
 const tasks=Array.from({length:502},(_,id)=>({id:'remote-fixture-'+id,Video_date:'01/12/2026',
  N:1+(id%30),Title:'Bài fixture '+id,is_deleted:id===1?'1':'0',ignoredField:'Internal fixture field'}));
 const offsets=[];
 t.mock.method(globalThis,'fetch',async target=>{
  const url=new URL(target);
  assert.equal(url.origin,'https://mainflow-fixture.invalid');
  const offset=Number(url.searchParams.get('offset'));
  if(url.pathname==='/rest/v1/customers'){
   return Response.json(offset?[]:[{id:'remote-learner',customer_id:'remote-learner',created_at:'2026-01-01',status:'ACTIVE'}]);
  }
  if(url.pathname==='/rest/v1/attendance_logs')return Response.json([{customer_id:'remote-learner'}]);
  assert.equal(url.pathname,'/rest/v1/master_video_tasks');
  offsets.push(offset);
  return Response.json(tasks.slice(offset,offset+Number(url.searchParams.get('limit'))));
 });
 const [first,second]=await Promise.all([ok('GET','/api/plans/catalog'),ok('GET','/api/plans/catalog')]);
 assert.deepEqual(offsets,[0,500,502]);
 assert.deepEqual(first,second);
 const remote=first.tasks.filter(task=>task.id.startsWith('remote-fixture-'));
 assert.equal(remote.length,501);
 assert.equal(remote.find(task=>task.id==='remote-fixture-501').video_date,'2026-12-01');
 assert.equal(remote[0].ignoredField,undefined);
 assert.deepEqual(await ok('GET','/api/overview/learners?scope=management'),{pending:true});
 let aggregate;
 for(let attempt=0;attempt<10;attempt++){
  await new Promise(resolve=>setImmediate(resolve));
  aggregate=await ok('GET','/api/overview/learners?scope=management');
  if(!aggregate.pending)break;
 }
 assert.equal(aggregate.stats.noPlan,1);
 assert.equal(aggregate.stats.opened,1);
 assert.equal(aggregate.stale,false);
});

test('a second POS record in the same shop cannot create another order for the same code',async()=>{
 const {applyPosRow}=await import('../server/pancake-pos.mjs');
 const account={id:'mainflow-pos',shopId:'91',warehouseId:'qa',ownerId:'fixture-owner'};
 const remote={id:100,shop_id:91,custom_id:'MAIN-POS-CODE',status:0,items:[],bill_full_name:'Khách POS fixture'};
 await applyPosRow(account,'orders',remote);
 await applyPosRow(account,'orders',remote);
 await assert.rejects(applyPosRow(account,'orders',{...remote,id:101,status:1,partner:{extend_code:'MAIN-POS-AWB'}}),{status:409});
 assert.equal(all('orders').filter(order=>order.code==='MAIN-POS-CODE').length,1);
});

test('product filters distinguish out of stock, unassigned categories and services',async t=>{
 const {initCommerce,productsManagementPage}=await import('../public/commerce-workspace.js');
 const callbacks=new Map();
 const previous=globalThis.document;
 globalThis.document={addEventListener:(name,fn)=>callbacks.set(name,fn)};
 t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
 const products=[
  {id:'mainflow-out',sku:'SKU-OUT',name:'Hàng hết tồn',stock:2,reserved:2,active:true},
  {id:'mainflow-course',sku:'SKU-COURSE',name:'Khóa học fixture',productType:'course',stock:0,active:true,category:'Khóa học'},
  {id:'mainflow-inactive',sku:'SKU-INACTIVE',name:'Hàng ngừng bán',stock:0,active:false,category:'Khác'}
 ];
 initCommerce({state:{user:{id:'mainflow-operator'},products},render(){}});
 let html=productsManagementPage();
 assert.match(html,/data-status="out">Hết hàng/);
 assert.match(html,/data-status="active">Đang bán/);
 assert.match(html,/data-status="inactive">Ngừng bán/);
 assert.match(html,/<option value="uncategorized">Chưa phân loại<\/option>/);
 assert.match(html,/<option value="category:Khóa học">Khóa học<\/option>/);
 const filter=(name,value)=>callbacks.get('change')({target:{matches:()=>true,name,value}});
 filter('category','uncategorized');
 html=productsManagementPage();
 assert.match(html,/SKU-OUT/);
 assert.doesNotMatch(html,/SKU-COURSE|SKU-INACTIVE/);
 filter('category','');
 filter('active','true');
 html=productsManagementPage();
 assert.match(html,/SKU-COURSE/);
 assert.doesNotMatch(html,/SKU-OUT|SKU-INACTIVE/);
});

test('the order detail editor renders API-backed order and carrier totals consistently',async t=>{
 const {initOrderEditor,openOrderEditor,openCarrierOrder}=await import('../public/order-detail-editor.js');
 const state=await ok('GET','/api/state?view=orders');
 const previous=globalThis.document;
 globalThis.document={addEventListener(){},querySelector:selector=>selector==='.modal-backdrop'?{}:null};
 t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
 t.mock.method(globalThis,'setInterval',()=>({}));
 let html='';
 initOrderEditor({state,api:path=>ok('GET','/api'+path),modal:(_title,body)=>{html=body;}});
 await openOrderEditor('mainflow-order');
 assert.match(html,/data-editor-total>60\.000 ₫/);
 assert.match(html,/data-editor-due>50\.000 ₫/);
 assert.match(html,/<td>30\.000 ₫<\/td>/);
 openCarrierOrder('mainflow-other');
 assert.match(html,/Thu hộ theo hãng <strong data-editor-total>15\.000 ₫/);
 assert.match(html,/<dt>COD<\/dt><dd>15\.000 ₫<\/dd>/);
 assert.doesNotMatch(html,/data-editor-due/);
 assert.match(html,/Đơn giá khai báo/);
});

test('linked order and shipment statuses send through the real chat flow with a mocked channel',async t=>{
 const channel=put('connections',{id:'order-live',provider:'facebook',mode:'api',status:'connected',accountId:'fixture-page'});
 saveSecret(channel.id,{token:'fixture-token'});
 const customer=put('customers',{id:'order-live-customer',name:'Khách nhận QA',phone:'0900000000',address:'Địa chỉ QA'});
 const chat=put('conversations',{id:'order-live-chat',kind:'message',customerId:customer.id,connectionId:channel.id,
  externalUserId:'fixture-recipient',lastInboundAt:new Date().toISOString(),assignee:'assigned-staff',unread:true});
 const product=put('products',{id:'order-live-product',name:'Hàng QA',sku:'ORDER-QA',price:50000,stock:10,reserved:0});
 const requests=[];
 let channelError=false;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.equal(new URL(url).pathname.split('/').slice(-2).join('/'),'fixture-page/messages');
  const payload=JSON.parse(options.body);
  requests.push(payload);
  if(channelError)return Response.json({error:{code:10,message:'Từ chối quyền nhắn tin'}},{status:403});
  return Response.json({message_id:'fixture-message-'+requests.length});
 });
 const create=conversationId=>ok('POST','/api/orders',{customerId:customer.id,conversationId,items:[{productId:product.id,quantity:1}]});
 const act=(order,action)=>ok('POST',orderPath(order.id)+'/action',{action});
 const drafts=async order=>(await ok('GET',orderPath(order.id)+'/status-messages')).messages;

 const order=await create(chat.id);
 const confirmed=await act(order,'confirm');
 assert.equal(confirmed.status,'confirmed');
 assert.equal(requests.length,0);
 await Promise.all([orderStatusMessageTick(),orderStatusMessageTick()]);
 assert.deepEqual(requests.map(request=>request.recipient.id),['fixture-recipient','fixture-recipient']);
 const [confirmation,creation]=await drafts(order);
 assert.deepEqual([confirmation.state,creation.state],['sent','sent']);
 assert.deepEqual([confirmation.stage,creation.stage],['confirmed','created']);
 assert.match(requests[1].message.text,/Chào Khách nhận QA, Shop đã xác nhận đơn/);
 const message=get('messages',confirmation.messageId);
 assert.equal(message.conversationId,chat.id);
 assert.equal(message.externalId,'fixture-message-2');
 assert.equal(message.orderId,order.id);
 assert.equal(get('conversations',chat.id).assignee,'assigned-staff');
 assert.equal(get('conversations',chat.id).unread,true);

 const recordedAsSending=put('order_status_messages',{...confirmation,state:'sending',messageId:null});
 recoverOrderStatusMessages();
 assert.equal(get('order_status_messages',recordedAsSending.id).messageId,message.id);
 assert.equal(get('order_status_messages',recordedAsSending.id).state,'sent');

 const shipment=await ok('POST',orderPath(order.id)+'/shipments',{tracking:'QA-TRACK'});
 channelError=true;
 const shipmentPath='/api/shipments/'+shipment.id+'/action';
 assert.equal((await ok('POST',shipmentPath,{status:'in_transit'})).status,'in_transit');
 await orderStatusMessageTick();
 const [failed]=await drafts(order);
 assert.equal(failed.stage,'in_transit');
 assert.equal(failed.state,'failed');
 assert.match(failed.error,/Từ chối quyền nhắn tin/);
 assert.equal(get('conversations',chat.id).sending,false);
 assert.equal((await request('POST',shipmentPath,{status:'in_transit'})).status,400);
 await orderStatusMessageTick();
 assert.equal((await drafts(order)).length,3);
 assert.equal(requests.length,3);

 const queued=await create(chat.id);
 const settings=get('settings','general');
 const saveToggle=(enabled,version)=>ok('PATCH','/api/records/settings/general',{orderStatusAutoSend:enabled,version});
 const disabled=await saveToggle(false,settings.version);
 const whileOff=await create(chat.id);
 await saveToggle(true,disabled.version);
 await orderStatusMessageTick();
 assert.equal((await drafts(queued))[0].state,'skipped');
 assert.equal((await drafts(whileOff))[0].state,'skipped');
 assert.equal(requests.length,3);

 const rebound=await create(chat.id);
 put('conversations',{...get('conversations',chat.id),externalUserId:'different-recipient'});
 await orderStatusMessageTick();
 assert.equal((await drafts(rebound))[0].state,'failed');
 assert.equal(requests.length,3);

 const paused=await saveToggle(false,get('settings','general').version);
 const restricted=await create(chat.id);
 await saveToggle(true,paused.version);
 const staff={id:'order-staff',role:'support'};
 db.prepare('INSERT INTO users(id,email,name,role,password) VALUES(?,?,?,?,?)')
  .run(staff.id,'order-staff@example.test','Staff QA',staff.role,'fixture');
 assert.throws(()=>transaction(()=>{
  orderAction(staff,restricted.id,{action:'confirm'});
  throw Error('rollback fixture');
 }),/rollback fixture/);
 assert.equal((await drafts(restricted)).length,1);
 orderAction(staff,restricted.id,{action:'confirm'});
 await orderStatusMessageTick();
 const [unauthorized]=await drafts(restricted);
 assert.equal(unauthorized.state,'failed');
 assert.match(unauthorized.error,/chưa được phân công/);
 assert.equal(requests.length,3);

 const unsupported=put('connections',{id:'order-no-dm',provider:'youtube',mode:'api',status:'connected'});
 const noDmChat=put('conversations',{kind:'message',customerId:customer.id,connectionId:unsupported.id,externalUserId:'no-dm'});
 const noDmOrder=await create(noDmChat.id);
 const demo=put('connections',{id:'order-demo',provider:'facebook',mode:'demo',status:'connected'});
 const demoChat=put('conversations',{kind:'message',customerId:customer.id,connectionId:demo.id});
 const demoOrder=await create(demoChat.id);
 await orderStatusMessageTick();
 assert.equal((await drafts(noDmOrder))[0].state,'skipped');
 const [preview]=await drafts(demoOrder);
 assert.equal(preview.state,'pending_review');
 const simulated=await ok('POST',orderPath(demoOrder.id)+'/status-messages',{id:preview.id,version:preview.version,approved:true});
 assert.equal(simulated.state,'simulated');
 assert.equal(get('messages',simulated.messageId).conversationId,demoChat.id);
 assert.equal(requests.length,3);
});
