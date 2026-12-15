import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'qld-plan-fulfillment-'));
process.env.PLAN_REMOTE_CATALOG='0';
const {all,db,get,put,saveSecret}=await import('../server/store.mjs');
const {createOrder,orderAction,reply,schedule,tick}=await import('../server/domain.mjs');
const {serviceTick}=await import('../server/taophacdo.mjs');
const {buildCustomerDirectory}=await import('../server/customer-directory-model.mjs');
const {upsertComment}=await import('../server/comments.mjs');
const {draftPublicComment}=await import('../server/comment-suggestion.mjs');
const {openCommentPrivateChat}=await import('../server/comment-private.mjs');
const {ingestFacebookMessage}=await import('../server/facebook-chat.mjs');
const {botTick,botRoute}=await import('../server/chatbot.mjs');
const {createChatReminder,customerReminderTick,reminderTick}=await import('../server/chat-reminders.mjs');
const {consultationTick,consultationRoute}=await import('../server/consultation-review.mjs');
const {planRenewalTick}=await import('../server/plan-renewal.mjs');
const {savePlan}=await import('../server/plan-bridge.mjs');
const {fulfillPaidPlans}=await import('../server/plan-fulfillment.mjs');
const {paidLessonStart,checkPlanRecipient}=await import('../server/plan-fulfillment-rules.mjs');
const {receiptAmountFromText}=await import('../server/order-receipt-ocr.mjs');
const user={id:'owner',role:'owner',email:'staff@example.test'};

test('comment → private chat → approved AI template → call → payment → plan → reminders',async t=>{
 db.prepare('INSERT INTO users(id,email,name,role,password) VALUES(?,?,?,?,?)').run(user.id,user.email,'Owner',user.role,'fixture');
 const channel=put('connections',{id:'chat-channel',provider:'facebook',accountId:'fixture-page',mode:'api',status:'connected'});
 saveSecret(channel.id,{token:'fixture-only'});
 const fixtureNow=Date.now();
 t.mock.timers.enable({apis:['Date'],now:fixtureNow});
 const stamp=new Date(fixtureNow).toISOString(),requests=[];
 const originalFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=originalFetch;});
 globalThis.fetch=async(url,options)=>{
  const endpoint=new URL(url);
  assert.equal(endpoint.hostname,'graph.facebook.com');
  assert.equal(options.method,'POST');
  const body=JSON.parse(options.body);
  requests.push({endpoint:endpoint.pathname,body});
  return Response.json(endpoint.pathname.endsWith('/messages')?
    {message_id:'fixture-receipt-'+requests.length,recipient_id:'fixture-peer'}:{id:endpoint.pathname.endsWith('/feed')?'fixture-post':'fixture-public-reply'});
 };
 const content=put('contents',{title:'Khóa học fixture',caption:'Bài giới thiệu khóa học',type:'text',channels:[channel.id],assets:[]});
 const [job]=schedule(user,content.id,{version:content.version,immediate:true});
 await tick();
 const published=get('publications',job.id);
 assert.equal(published.status,'published');
 assert.equal(published.externalId,'fixture-post');
 const incoming=upsertComment(channel,{id:'fixture-comment',message:'Cho mình hỏi về khóa học',from:{id:'fixture-peer',name:'Học viên fixture'},created_time:stamp},{id:published.externalId,message:content.caption},true);
 const source=get('conversations',incoming.conversationId);
 const suggestion=await draftPublicComment(user,source.id,async prompt=>{
  assert.match(prompt,/Mời người hỏi nhắn riêng/);
  return {text:'Bạn nhắn riêng để được tư vấn chi tiết nhé.'};
 });
 assert.equal(requests.length,1);
 await reply(user,source.id,{version:source.version,text:suggestion.text});
 const chat=openCommentPrivateChat(user,source.id);
 assert.equal(chat.postId,published.externalId);
 assert.equal(chat.contentId,content.id);
 await reply(user,chat.id,{version:chat.version,text:'Chào bạn, mình có thể tư vấn thêm về khóa học.'});
 assert.equal(requests[2].body.recipient.comment_id,'fixture-comment');
 t.mock.timers.setTime(fixtureNow+1000);
 const question=ingestFacebookMessage(channel,{id:'fixture-chat-question',from:{id:'fixture-peer'},message:'Chào bạn, mình muốn tìm hiểu thêm.',created_time:new Date().toISOString()});
 assert.equal(question.conversationId,chat.id);
 assert.equal(all('customers').length,1);
 const directory=()=>buildCustomerDirectory(Object.fromEntries(['customers','orders','conversations','study_plans','journeys','plan_handoffs'].map(k=>[k,all(k)])));
 assert.deepEqual(directory(),[]);
 const ai=await botRoute('/api/chatbot/connections','POST',{name:'Fixture AI',provider:'openai',model:'fixture-model',apiKey:'fixture-only'},user);
 const template=put('templates',{name:'Tư vấn',text:'Chào bạn, để tư vấn khóa học phù hợp, bạn gửi giúp mình ảnh tình trạng nhé.',enabled:true});
 await botRoute('/api/chatbot/bots','POST',{name:'Muse fixture',aiConnectionId:ai.id,stages:['NEW'],channels:[channel.id],
  templateIds:[template.id],generalInstructions:'Dùng mẫu đã duyệt',responseDelaySeconds:0,enabled:true},user);
 await botTick(async()=>JSON.stringify({templateIds:[template.id],needsStaff:false}));
 assert.ok(all('messages').some(m=>m.senderType==='ai'&&m.conversationId===chat.id&&m.text===template.text),JSON.stringify(all('chatbot_runs').map(r=>({status:r.status,error:r.error}))));
 t.mock.timers.setTime(fixtureNow+2000);
 const message=ingestFacebookMessage(channel,{id:'fixture-chat-message',from:{id:'fixture-peer'},message:'SĐT 0901234567',created_time:new Date().toISOString()});
 assert.deepEqual(directory(),[]);
 const due=fixtureNow+3600000;
 const reminder=await createChatReminder(user,get('conversations',chat.id),{title:'Call tư vấn',dueAt:new Date(due).toISOString(),
  customerReminder:true,reminderMinutes:15,reminderText:'Nhắc lịch call đã hẹn.'});
 assert.equal(get('customers',chat.customerId).learnerProgress.stage,'APPOINTMENT');
 t.mock.timers.setTime(due-600000);
 await customerReminderTick(due-600000);
 await customerReminderTick(due-600000);
 assert.equal(get('chat_reminders',reminder.id).customerReminderStatus,'sent');
 assert.equal(requests.filter(r=>r.body?.message?.text==='Nhắc lịch call đã hẹn.').length,1);
 reminderTick(due);
 assert.ok(all('notifications').some(n=>n.reminderId===reminder.id&&n.title==='Đến giờ nhắc hẹn'));
 put('products',{id:'fixture-course',sku:'COURSE',name:'Khóa học',productType:'course',price:500000});
 const order=createOrder(user,{customerId:chat.customerId,conversationId:chat.id,sourceMessageId:message.id,items:[{productId:'fixture-course',quantity:1}]});
 assert.equal(order.sourceMessageId,message.id);
 assert.equal(order.contentId,content.id);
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
 let open=Date.parse(handoff.lessonStartsAt);
 assert.deepEqual(directory(),[]);
 assert.equal(handoff.lessonStartsAt,paidLessonStart(handoff.paidAt).at);
 const link='https://example.test/client/fixture';
 let publishes=0;
 const options={group:'chuẩn',actorId:user.id,
  catalog:async()=>({tasks:[{day:1,nhom:'chuẩn',video_date:'2026-12-01'}]}),
  publish:async customer=>{publishes++;return {...customer,updated_at:new Date(open).toISOString(),link};},
  instructions:'Bắt đầu học tại {link}.',send:reply
 };
 const master=await options.catalog();
 const planInput={version:0,customer:{start_date:'2026-01-01',duration_days:60,video_date:'2026-12-01',ma_vd:'chuẩn'},tasks:[]};
 await assert.rejects(savePlan(user,handoff.id,planInput,master.tasks,options.publish,{time:open}),{status:409,message:/Xác nhận đã tư vấn/});
 await fulfillPaidPlans({...options,time:open});
 assert.equal(publishes,0);
 t.mock.timers.setTime(due+3600000);
 assert.equal(consultationTick(due+3600000),1);
 const review=get('consultation_reviews','consultation:'+reminder.id);
 consultationRoute('/api/chat/consultation-reviews/'+review.id,'POST',{version:review.version,answer:'CONSULTED'},user);
 assert.equal(get('chat_reminders',reminder.id).consultationOutcome,'CONSULTED');
 open=Date.parse(paidLessonStart(new Date(Math.max(due+3600000,Date.parse(handoff.paidAt))).toISOString()).at);
 await assert.rejects(savePlan(user,handoff.id,planInput,master.tasks,options.publish,{time:open-1}),{status:409,message:/giờ Việt Nam/});
 await assert.rejects(savePlan(user,'draft:'+order.customerId,planInput,master.tasks,options.publish,{time:open-1}),
  {status:409,message:/lượt bàn giao/});
 await fulfillPaidPlans({...options,time:open-1});
 assert.equal(publishes,0);
 t.mock.timers.setTime(open);
 ingestFacebookMessage(channel,{id:'fixture-ready',from:{id:'fixture-peer'},message:'Cho mình xin hướng dẫn.',created_time:new Date().toISOString()});
 await fulfillPaidPlans({...options,time:open});
 await fulfillPaidPlans({...options,time:open+15000});
 const saved=get('plan_handoffs',handoff.id);
 assert.equal(publishes,1);
 assert.equal(saved.deliveryStatus,'sent');
 assert.equal(get('study_plans',saved.canonicalId).customer.start_date,new Date(open+7*3600000).toISOString().slice(0,10));
 assert.equal(get('messages',saved.deliveryMessageId).conversationId,chat.id);
 assert.equal(all('messages').filter(m=>m.direction==='outgoing'&&m.text.includes(link)).length,1);
 assert.equal(all('journeys')[0].stage,'DANG_HOC');
 assert.equal(directory().length,1);
 const end=Date.parse(get('study_plans',saved.canonicalId).customer.end_date+'T23:59:59.999+07:00');
 const renew={actorId:user.id,expiring:'Sắp hết hạn ngày {end_date}.',expired:'Phác đồ đã hết hạn. Nhắn lại nếu muốn gia hạn.',days:5};
 serviceTick(end-86400000);
 assert.equal(all('journeys')[0].stage,'SAP_HET_HAN');
 for(const time of [end-86400000,end+1]){
  t.mock.timers.setTime(time);
  ingestFacebookMessage(channel,{id:'fixture-renew-'+time,from:{id:'fixture-peer'},message:'Mình muốn hỏi thời hạn.',created_time:new Date().toISOString()});
  await planRenewalTick({...renew,time});
  await planRenewalTick({...renew,time});
 }
 serviceTick(end+1);
 assert.equal(all('journeys')[0].stage,'HET_HAN');
 const deliveries=all('plan_renewal_deliveries');
 assert.equal(deliveries.length,2);
 assert.ok(deliveries.every(r=>r.status==='sent'&&r.conversationId===chat.id));
 assert.equal(requests.filter(r=>r.body?.message?.text?.includes('hết hạn')).length,2);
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
