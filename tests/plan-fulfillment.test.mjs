import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'qld-plan-fulfillment-'));
process.env.PLAN_REMOTE_CATALOG='0';
const {all,db,get,put}=await import('../server/store.mjs');
const {createOrder,orderAction,reply}=await import('../server/domain.mjs');
const {observeCareMessage}=await import('../server/taophacdo.mjs');
const {savePlan}=await import('../server/plan-bridge.mjs');
const {fulfillPaidPlans}=await import('../server/plan-fulfillment.mjs');
const {paidLessonStart,checkPlanRecipient}=await import('../server/plan-fulfillment-rules.mjs');
const {receiptAmountFromText}=await import('../server/order-receipt-ocr.mjs');
const user={id:'owner',role:'owner',email:'staff@example.test'};

test('chat → order → full payment → publish → one private delivery',async()=>{
 db.prepare('INSERT INTO users(id,email,name,role,password) VALUES(?,?,?,?,?)').run(user.id,user.email,'Owner',user.role,'fixture');
 put('connections',{id:'chat-channel',provider:'zalo_personal',mode:'demo',status:'connected'});
 put('customers',{id:'fixture-customer',name:'Học viên fixture'});
 const chat=put('conversations',{id:'chat',customerId:'fixture-customer',connectionId:'chat-channel',externalUserId:'zalo-fixture',status:'open',kind:'message',threadType:0});
 const message=put('messages',{conversationId:chat.id,direction:'incoming',text:'SĐT 0901234567'});
 observeCareMessage(chat,message);
 put('products',{id:'fixture-course',sku:'COURSE',name:'Khóa học',productType:'course',price:500000});
 const order=createOrder(user,{customerId:'fixture-customer',conversationId:chat.id,sourceMessageId:message.id,items:[{productId:'fixture-course',quantity:1}]});
 assert.equal(order.sourceMessageId,message.id);
 orderAction(user,order.id,{action:'confirm'});
 orderAction(user,order.id,{action:'pay',amount:100000,reference:'Cọc fixture'});
 assert.equal(all('plan_handoffs').length,0);
 const receipt=put('messages',{conversationId:chat.id,direction:'incoming',attachments:[{type:'image'}]});
 const payment={action:'pay',amount:400000,reference:'Fixture transfer',receiptMessageId:receipt.id};
 assert.throws(()=>orderAction(user,order.id,{...payment,receiptAmount:390000}),{status:409});
 assert.equal(get('orders',order.id).paid,100000);
 assert.equal(all('plan_handoffs').length,0);
 put('receipt_ocr',{id:receipt.id,messageVersion:receipt.version,amount:390000});
 assert.throws(()=>orderAction(user,order.id,{...payment,receiptAmount:400000}),{status:409});
 put('receipt_ocr',{id:receipt.id,messageVersion:receipt.version,amount:400000});
 orderAction(user,order.id,{...payment,receiptAmount:400000});
 assert.ok(all('payments').some(row=>row.receiptMessageId===receipt.id&&row.confirmationSource==='receipt'));
 const [handoff]=all('plan_handoffs');
 assert.equal(all('journeys')[0].stage,'DONG_TIEN');
 const open=Date.parse(handoff.lessonStartsAt);
 assert.equal(handoff.lessonStartsAt,paidLessonStart(handoff.paidAt).at);
 const link='https://example.test/client/fixture';
 let publishes=0;
 const options={group:'chuẩn',actorId:user.id,
  catalog:async()=>({tasks:[{day:1,nhom:'chuẩn',video_date:'2026-12-01'}]}),
  publish:async customer=>{publishes++;return {...customer,updated_at:new Date(open).toISOString(),link};},
  send:reply
 };
 const template=await options.catalog();
 const planInput={version:0,customer:{start_date:'2026-01-01',duration_days:60,video_date:'2026-12-01',ma_vd:'chuẩn'},tasks:[]};
 await assert.rejects(savePlan(user,handoff.id,planInput,template.tasks,options.publish,{time:open-1}),
  {status:409,message:/giờ Việt Nam/});
 await assert.rejects(savePlan(user,'draft:'+order.customerId,planInput,template.tasks,options.publish,{time:open-1}),
  {status:409,message:/lượt bàn giao/});
 await fulfillPaidPlans({...options,time:open-1});
 assert.equal(publishes,0);
 await fulfillPaidPlans({...options,time:open});
 await fulfillPaidPlans({...options,time:open+15000});
 const saved=get('plan_handoffs',handoff.id);
 assert.equal(publishes,1);
 assert.equal(saved.deliveryStatus,'sent');
 assert.equal(get('study_plans',saved.canonicalId).customer.start_date,paidLessonStart(handoff.paidAt).date);
 assert.equal(get('messages',saved.deliveryMessageId).conversationId,chat.id);
 assert.equal(all('messages').filter(m=>m.direction==='outgoing'&&m.text.includes(link)).length,1);
 assert.equal(all('journeys')[0].stage,'DANG_HOC');
 orderAction(user,order.id,{action:'refund',amount:1,reference:'Hoàn một phần fixture'});
 assert.equal(get('plan_handoffs',handoff.id).status,'payment_review');
 assert.ok(all('notifications').some(n=>n.title.includes('đối soát thanh toán')));
});

test('lesson opens next day at 06:00 Vietnam time across month boundary',()=>{
 assert.deepEqual(paidLessonStart('2026-12-31T16:59:59Z'),{date:'2027-01-01',at:'2026-12-31T23:00:00.000Z'});
 assert.deepEqual(paidLessonStart('2026-12-31T17:00:00Z'),{date:'2027-01-02',at:'2027-01-01T23:00:00.000Z'});
});

test('automatic delivery blocks group chats and names shared with another active customer',()=>{
 const conversation={id:'chat',customerId:'owner',kind:'message',connectionId:'zalo',threadType:0};
 const customer={id:'owner',name:'Fixture Customer',phone:'0901234567'};
 const order={customerId:customer.id,conversationId:conversation.id,phone:'+84901234567'};
 assert.equal(checkPlanRecipient(order,customer,conversation,[],[customer]),true);
 assert.equal(checkPlanRecipient(order,customer,{...conversation,threadType:1},[],[customer]),false);
 assert.equal(checkPlanRecipient(order,customer,conversation,[],[customer,{id:'different',name:customer.name}]),false);
 const identity={connectionId:'zalo',externalUserId:'fixture-zalo',customerId:customer.id};
 const linked={...conversation,externalUserId:identity.externalUserId};
 assert.equal(checkPlanRecipient(order,customer,linked,[{...identity,customerId:'another'}],[customer],'zalo'),false);
 assert.equal(checkPlanRecipient({...order,phone:''},customer,linked,[identity],[customer],'zalo'),true);
 assert.equal(checkPlanRecipient({...order,phone:''},customer,linked,[identity],[customer],'facebook'),false);
});

test('receipt OCR accepts a single labeled amount and rejects ambiguous or unrelated figures',()=>{
 assert.equal(receiptAmountFromText('Số tiền chuyển khoản: 400.000 VND\nMã giao dịch: 123456'),400000);
 assert.equal(receiptAmountFromText('Số dư: 400.000 VND\nPhí: 10.000 VND'),null);
 assert.equal(receiptAmountFromText('Số tiền: 400.000 VND\nAmount: 390,000'),null);
});
