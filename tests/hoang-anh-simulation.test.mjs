import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('Hoàng Anh: tư vấn, phác đồ, tin trạng thái, hủy và dọn dữ liệu giả',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'qld-hoang-anh-'));
 process.env.DATA_DIR=dir;
 process.env.PLAN_REMOTE_CATALOG='0';
 let db;
 t.after(()=>{
  db?.close();
  rmSync(dir,{recursive:true,force:true});
  assert.equal(existsSync(dir),false);
 });
 const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('Simulation forbids network requests');});
 const {all,get,put,db:database,secret}=await import('../server/store.mjs');
 db=database;
 const {createOrder,ingestDemo,orderAction}=await import('../server/domain.mjs');
 const {chatRoute}=await import('../server/chat.mjs');
 const {customerReminderTick,reminderTick}=await import('../server/chat-reminders.mjs');
 const {consultationRoute,consultationTick}=await import('../server/consultation-review.mjs');
 const {fulfillPaidPlans}=await import('../server/plan-fulfillment.mjs');
 const {orderStatusMessageRoute}=await import('../server/order-status-messages.mjs');
 const {shippingRoute,dispatchShipment,receiveVtpWebhook}=await import('../server/shipping.mjs');
 const {vtpRequest}=await import('../server/viettelpost.mjs');
 const {applyPosRow}=await import('../server/pancake-pos.mjs');
 const {purgePreview,purgeChats}=await import('../server/customer-purge.mjs');
 const user={id:'owner-qa',role:'owner',email:'hoang-anh-qa@example.test'};
 db.prepare('INSERT INTO users(id,email,name,role,password) VALUES(?,?,?,?,?)').run(user.id,user.email,'QA',user.role,'fixture');
 const start=Date.parse('2026-12-12T02:00:00Z');
 t.mock.timers.enable({apis:['Date'],now:start});
 const channel=put('connections',{id:'demo-qa',name:'Kênh QA',mode:'demo',provider:'facebook',status:'connected'});
 const c=put('customers',{name:'Hoàng Anh',phone:'0900000000',address:'Địa chỉ giả lập'});
 const chat=ingestDemo(user,{connectionId:channel.id,customerId:c.id,text:'Mình muốn đăng ký khóa học.'});
 const course=put('products',{id:'course-qa',sku:'COURSE-QA',name:'Khóa học QA',productType:'course',price:500000});
 const product=put('products',{id:'product-qa',sku:'PRODUCT-QA',name:'Sản phẩm QA',productType:'physical',price:125000,stock:10,reserved:0});
 const makeOrder=(productId,quantity=1)=>createOrder(user,{customerId:c.id,conversationId:chat.id,items:[{productId,quantity}]});
 const act=(order,action,input={})=>orderAction(user,order.id,{action,...input});
 const pay=order=>act(order,'pay',{amount:order.total,method:'bank',reference:'CHUYEN-KHOAN-GIA'});
 assert.equal(all('messages').find(m=>m.direction==='incoming').status,'demo');
 t.diagnostic('Hội thoại Hoàng Anh có tin đến trên kênh demo.');

 const tuition=makeOrder(course.id);
 act(tuition,'confirm');
 assert.equal(pay(tuition).paymentStatus,'paid');
 assert.equal(all('payments').find(p=>p.orderId===tuition.id).amount,500000);
 assert.equal(all('plan_handoffs').find(h=>h.orderId===tuition.id).status,'ready');
 t.diagnostic('Đã ghi nhận 500.000 ₫ học phí giả, tạo lượt bàn giao.');
 const due=start+3600000;
 const appointment=await chatRoute('/api/chat/conversations/'+chat.id+'/reminders','POST',{
  title:'Tư vấn Hoàng Anh',dueAt:new Date(due).toISOString(),customerReminder:true,
  reminderMinutes:15,reminderText:'Hoàng Anh ơi, còn 15 phút nữa đến lịch tư vấn.'
 },user);
 assert.equal(appointment.dueAt,new Date(due).toISOString());
 t.mock.timers.setTime(due-15*60000);
 await customerReminderTick();
 await customerReminderTick();
 const reminder=get('chat_reminders',appointment.id);
 assert.equal(get('messages',reminder.customerReminderMessageId).status,'demo');
 assert.equal(all('messages').filter(m=>m.text===appointment.reminderText).length,1);
 t.mock.timers.setTime(due-5*60000);
 reminderTick();
 t.mock.timers.setTime(due);
 assert.equal(reminderTick(),1);
 assert.ok(all('notifications').some(n=>n.reminderId===appointment.id&&n.title==='Sắp đến giờ nhắc hẹn'));
 assert.ok(get('notifications','chat-reminder:'+appointment.id));
 t.mock.timers.setTime(due+3600000);
 assert.equal(consultationTick(),1);
 const review=get('consultation_reviews','consultation:'+appointment.id);
 assert.equal(consultationRoute('/api/chat/consultation-reviews/'+encodeURIComponent(review.id),'POST',
  {version:review.version,answer:'CONSULTED'},user).status,'resolved');
 assert.equal(get('chat_reminders',appointment.id).consultationOutcome,'CONSULTED');
 t.diagnostic('Lịch tư vấn có nhắc khách demo đúng một lần, thông báo nội bộ và kết quả CONSULTED.');

 let published=0;
 const link='https://example.test/hoang-anh';
 const planOptions={group:'qa', actorId:user.id,instructions:'Hoàng Anh mở bài học tại {link}.',
  catalog:async()=>({tasks:[{day:1,title:'Bài học thử',nhom:'qa',video_date:'2026-12-01'}]}),
  publish:async customer=>{published++;return {...customer,link,updated_at:new Date().toISOString()};}};
 t.mock.timers.setTime(start+2*86400000);
 await fulfillPaidPlans(planOptions);
 await fulfillPaidPlans(planOptions);
 const [plan]=all('study_plans'),handoff=get('plan_handoffs',plan?.handoffId);
 assert.equal(published,1);
 assert.equal(plan.customer.customer_name,'Hoàng Anh');
 assert.equal(handoff.deliveryStatus,'sent');
 assert.equal(get('messages',handoff.deliveryMessageId).text,'Hoàng Anh mở bài học tại '+link+'.');
 assert.equal(get('messages',handoff.deliveryMessageId).status,'demo');
 t.diagnostic('Phác đồ Hoàng Anh được lưu qua bộ xuất bản giả, hướng dẫn học xuất hiện trong chat demo.');

 const carrierCalls=[];
 const carrier=async (env,path,options)=>vtpRequest(env,path,{...options,fetcher:async (url,request)=>{
  const target=new URL(url);
  assert.equal(target.hostname,'partnerdev.viettelpost.vn');
  const body=request.body&&JSON.parse(request.body);
  carrierCalls.push(target.pathname);
  switch(target.pathname){
   case '/v2/user/listInventory':
    return Response.json({status:200,data:[{groupaddressId:42,name:'Kho QA',phone:'0900000001',address:'Địa chỉ kho giả'}]});
   case '/v2/order/getPriceAllNlp':
    return Response.json({SENDER_ADDRESS:{PROVINCE_ID:1,DISTRICT_ID:2,WARD_ID:3},
     RECEIVER_ADDRESS:{PROVINCE_ID:4,DISTRICT_ID:5,WARD_ID:6},RESULT:[{MA_DV_CHINH:'VCN',GIA_CUOC:20000}]});
   case '/v2/order/createOrder':
    assert.match(body.ORDER_NUMBER,/^MOC-/);
    assert.equal(body.RECEIVER_FULLNAME,'Hoàng Anh');
    assert.equal(body.MONEY_COLLECTION,0);
    return Response.json({status:200,data:{ORDER_NUMBER:'VTP-QA-'+body.ORDER_NUMBER,MONEY_TOTAL:20000}});
   case '/v2/order/UpdateOrder':
    assert.equal(body.TYPE,4);
    return Response.json({status:200,data:{}});
   default: throw Error('Unexpected carrier request '+target.pathname);
  }
 }});
 const account=await shippingRoute('/api/shipping/accounts','POST',{name:'VTP QA',environment:'sandbox',
  token:'fixture',sender:{name:'Kho QA',phone:'0900000001',address:'Địa chỉ kho giả',inventoryId:'42'}},user,carrier);
 const diagnostics=await shippingRoute('/api/shipping/accounts/'+account.id+'/diagnostics','GET',{},user);
 assert.equal(diagnostics.connected,true);
 assert.equal(diagnostics.senderReady,true);
 t.diagnostic('Viettel Post sandbox giả lập qua adapter: kiểm tra kho, báo giá, tạo vận đơn và yêu cầu hủy.');

 const path=order=>'/api/orders/'+order.id+'/status-messages';
 const list=order=>orderStatusMessageRoute(path(order),'GET',{},user);
 const submit=(order,draft,input={})=>orderStatusMessageRoute(path(order),'POST',
  {id:draft.id,version:draft.version,approved:true,...input},user);
 const approve=(order,stage,tracking='Chưa có')=>{
  const view=list(order);
  assert.equal(view.canSimulate,true);
  const [draft]=view.messages;
  assert.equal(draft.stage,stage);
  assert.equal(draft.state,'pending_review');
  assert.equal(draft.text.includes('{'),false);
  assert.ok(draft.text.includes('Chào Hoàng Anh,'));
  assert.ok(draft.text.includes(order.code));
  assert.ok(draft.text.includes('Mã vận đơn: '+tracking));
  assert.ok(draft.text.includes('Tổng tiền: '+order.total.toLocaleString('vi-VN')+' ₫'));
  assert.equal(all('messages').some(m=>m.direction==='outgoing'&&m.text===draft.text),false);
  assert.throws(()=>submit(order,draft,{approved:false}),{status:409});
  const saved=submit(order,draft);
  const msg=get('messages',saved.messageId);
  assert.equal(saved.state,'simulated');
  assert.equal(msg.status,'demo');
  assert.equal(msg.conversationId,chat.id);
  assert.equal(msg.text,draft.text);
  assert.throws(()=>submit(order,draft),{status:409});
  return draft;
 };
 const ship=async order=>{
  act(order,'confirm');
  approve(order,'confirmed');
  const shipment=await dispatchShipment(user,order.id,{accountId:account.id,version:pay(order).version,
   weight:500,length:20,width:15,height:10,service:'VCN',payment:3,cod:0},carrier);
  assert.equal(shipment.tracking,'VTP-QA-'+order.code);
  return shipment;
 };
 const event=(shipment,status,time)=>receiveVtpWebhook(account.id,{},{
  TOKEN:secret('carrier:'+account.id).webhookToken,
  DATA:{ORDER_NUMBER:shipment.tracking,ORDER_REFERENCE:shipment.reference,ORDER_STATUS:status,
   ORDER_STATUSDATE:'14/12/2026 '+time}
 });

 const delivery=makeOrder(product.id,2),initial=list(delivery).messages[0];
 const live=put('connections',{...channel,mode:'api'});
 assert.equal(list(delivery).canSimulate,false);
 assert.throws(()=>submit(delivery,initial),{status:409});
 put('connections',{...live,mode:'demo'});
 approve(delivery,'created');
 const delivered=await ship(delivery);
 assert.equal(delivered.status,'pickup_pending');
 event(delivered,105,'09:00:00');
 approve(delivery,'in_transit',delivered.tracking);
 event(delivered,501,'10:00:00');
 const deliveredDraft=approve(delivery,'delivered',delivered.tracking);
 event(delivered,501,'10:00:00');
 event(delivered,505,'09:30:00');
 assert.equal(list(delivery).messages[0].id,deliveredDraft.id);
 assert.throws(()=>act(delivery,'cancel'),/phải xử lý hoàn hàng/);
 const returnItem={items:[{productId:product.id,quantity:1}],reason:'Kiểm đếm QA'};
 act(delivery,'return',returnItem);
 approve(delivery,'partially_returned',delivered.tracking);
 act(delivery,'return',returnItem);
 approve(delivery,'returned',delivered.tracking);

 const failed=makeOrder(product.id),stale=list(failed).messages[0];
 const returned=await ship(failed);
 assert.throws(()=>submit(failed,stale),{status:409});
 event(returned,105,'09:00:00');
 event(returned,505,'10:00:00');
 approve(failed,'delivery_failed',returned.tracking);
 event(returned,502,'11:00:00');
 approve(failed,'returning',returned.tracking);
 event(returned,504,'12:00:00');
 const returnedDraft=approve(failed,'returned',returned.tracking);
 act(failed,'return',returnItem);
 assert.equal(list(failed).messages[0].id,returnedDraft.id);

 const cancelled=makeOrder(product.id),cancelShipment=await ship(cancelled);
 await shippingRoute('/api/shipping/shipments/'+cancelShipment.id+'/cancel','POST',{note:'Hủy QA'},user,carrier);
 assert.equal(get('orders',cancelled.id).status,'confirmed');
 act(cancelled,'refund',{amount:cancelled.total,reference:'Hoàn tiền QA'});
 event(cancelShipment,201,'09:00:00');
 assert.equal(get('orders',cancelled.id).status,'cancelled');
 assert.equal(get('products',product.id).reserved,0);
 approve(cancelled,'cancelled',cancelShipment.tracking);
 t.diagnostic('Đủ chín mẫu với tên, mã đơn, vận đơn và tiền; lặp webhook, tin cũ, duyệt lặp và kênh API đều được kiểm tra.');

 const posAccount={id:'pos-qa',shopId:70,ownerId:user.id};
 await applyPosRow(posAccount,'products',{id:9,shop_id:70,name:'Sản phẩm POS QA',sku:'POS-QA',retail_price:125000});
 const posRow={id:11,shop_id:70,status:0,bill_phone_number:c.phone,items:[{
  variation_id:9,quantity:1,variation_info:{retail_price:125000}}]};
 await applyPosRow(posAccount,'orders',posRow);
 const posOrder=get('orders','pos:pos-qa:orders:11');
 assert.equal(list(posOrder).messages[0].stage,'created');
 const outbound={...posRow,status:2,partner:{extend_code:'VTP-POS-QA',partner_status:'picked_up'}};
 await applyPosRow(posAccount,'orders',outbound);
 const undelivered={...outbound,partner:{...outbound.partner,partner_status:'undeliverable'}};
 assert.equal((await applyPosRow(posAccount,'orders',undelivered)).unchanged,true);
 await applyPosRow(posAccount,'orders',undelivered);
 assert.deepEqual(list(posOrder).messages.map(m=>m.stage),['delivery_failed','in_transit','created']);
 t.diagnostic('POS đổi riêng trạng thái vận đơn sang giao thất bại sinh đúng một bản nháp.');

 for(const order of [tuition,delivery,failed,cancelled]){
  const saved=get('orders',order.id);
  if(saved.paid>0)act(saved,'refund',{amount:saved.paid,reference:'Dọn thanh toán QA'});
 }
 const prune={items:[{id:chat.id,version:get('conversations',chat.id).version}]};
 const preview=purgePreview(user,prune);
 assert.equal(preview.conversationCount,1);
 await purgeChats(user,{...prune,confirm:true,confirmStage:true,previewToken:preview.token});
 for(const kind of ['customers','conversations','messages','orders','shipments','payments','chat_reminders',
  'study_plans','plan_handoffs','order_status_messages']){
  assert.deepEqual(all(kind),[],kind);
 }
 assert.equal(get('customer_purge_jobs',all('customer_purge_jobs')[0].id).status,'done');
 assert.equal(carrierCalls.filter(path=>path==='/v2/order/createOrder').length,3);
 assert.equal(carrierCalls.filter(path=>path==='/v2/order/UpdateOrder').length,1);
 assert.equal(network.mock.callCount(),0);
 t.diagnostic('Đã hủy đơn còn chờ lấy hàng, xóa hồ sơ liên đới và kiểm tra không phát sinh HTTP ra ngoài.');
});
