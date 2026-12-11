import assert from 'node:assert/strict';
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
delete process.env.SUPABASE_URL;
const {all,db,get,put}=await import('../server/store.mjs');
const {server}=await import('../server/index.mjs');
const {reply}=await import('../server/domain.mjs');
const {observeCareMessage}=await import('../server/taophacdo.mjs');
const {fulfillPaidPlans}=await import('../server/plan-fulfillment.mjs');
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

test('catalog course → private chat order → full payment → once-only plan delivery',async()=>{
 const customer=put('customers',{id:'plan-fixture',name:'Học viên kiểm thử'});
 const connection=put('connections',{id:'plan-chat-fixture',provider:'zalo_personal',mode:'demo',status:'connected'});
 const chat=put('conversations',{id:'course-chat',customerId:customer.id,connectionId:connection.id,externalUserId:'course-chat-user',status:'open',kind:'message',threadType:0});
 const message=put('messages',{conversationId:chat.id,direction:'incoming',text:'SĐT 0901234567'});
 observeCareMessage(chat,message);
 const course=await ok('POST',catalog,{name:'Khóa học kiểm thử',sku:'QA-COURSE',productType:'course',price:500000});
 const order=await ok('POST','/api/orders',{customerId:customer.id,conversationId:chat.id,sourceMessageId:message.id,salesChannel:'online',items:[{productId:course.id,quantity:1}]});
 assert.equal(order.sourceMessageId,message.id);
 assert.equal(order.requiresShipping,false);
 await ok('POST',orderPath(order.id)+'/action',{action:'confirm',version:order.version});
 await ok('POST',orderPath(order.id)+'/action',{action:'pay',amount:100000,reference:'Cọc fixture khóa học'});
 assert.equal(all('plan_handoffs').some(row=>row.orderId===order.id),false);
 await ok('POST',orderPath(order.id)+'/action',{action:'pay',amount:400000,reference:'Thanh toán đủ fixture khóa học'});
 const handoff=all('plan_handoffs').find(row=>row.orderId===order.id);
 assert.ok(handoff);
 const actorId=db.prepare('SELECT id FROM users WHERE role=?').get('owner').id;
 const time=Date.parse(handoff.lessonStartsAt);
 const link='https://example.test/client/commerce-fixture';
 let publications=0;
 const fulfillment={group:'chuẩn',actorId,send:reply,
  catalog:async()=>({tasks:[{day:1,nhom:'chuẩn',video_date:'2026-12-01'}]}),
  publish:async profile=>{publications++;return {...profile,updated_at:handoff.lessonStartsAt,link};}
 };
 await fulfillPaidPlans({...fulfillment,time:time-1});
 assert.equal(publications,0);
 await fulfillPaidPlans({...fulfillment,time});
 await fulfillPaidPlans({...fulfillment,time:time+15000});
 assert.equal(publications,1);
 const delivery=get('plan_handoffs',handoff.id);
 assert.equal(delivery.deliveryStatus,'sent',delivery.fulfillmentIssue);
 assert.equal(get('messages',delivery.deliveryMessageId).conversationId,chat.id);
 assert.equal(all('messages').filter(row=>row.direction==='outgoing'&&row.text.includes(link)).length,1);
 assert.equal(all('journeys').find(row=>row.customerId===customer.id).stage,'DANG_HOC');
});
