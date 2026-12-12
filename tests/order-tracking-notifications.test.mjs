import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'tracking-review-'));
const {put,get,all}=await import('../server/store.mjs');
const {createOrder,orderAction}=await import('../server/domain.mjs');
const {shippingRoute,dispatchShipment}=await import('../server/shipping.mjs');
const {trackingNotificationRoute,recoverTrackingNotifications}=await import('../server/order-tracking-notifications.mjs');

const owner={id:'owner',role:'owner'};
const mockCarrier=async (_environment,path,{body}={})=>{
 if(path.endsWith('/listInventory'))return [];
 if(path.endsWith('/getPriceAllNlp'))return {
  SENDER_ADDRESS:{PROVINCE_ID:1,WARD_ID:2},RECEIVER_ADDRESS:{PROVINCE_ID:3,WARD_ID:4},
  RESULT:[{MA_DV_CHINH:'VCN',GIA_CUOC:20000}]
 };
 assert.equal(path,'/v2/order/createOrder');
 assert.equal(body.CHECK_UNIQUE,true);
 assert.equal(body.MONEY_COLLECTION,0);
 return {ORDER_NUMBER:'PKE-APPROVAL-QA',MONEY_TOTAL:20000};
};

test('record bank transfer, dispatch once and send only the approved preview into the customer chat',async()=>{
 put('customers',{id:'customer',name:'Khách kiểm thử',phone:'0901234567',address:'12 Âu Cơ, Hà Nội'});
 put('connections',{id:'channel',name:'Kênh kiểm thử',mode:'api',status:'connected'});
 put('conversations',{id:'chat',customerId:'customer',connectionId:'channel',kind:'message'});
 put('products',{id:'book',name:'Sách',price:120000,stock:4,reserved:0,productType:'physical'});
 const account=await shippingRoute('/api/shipping/accounts','POST',{
  name:'Kho kiểm thử',token:'fixture-key',sender:{name:'Kho',address:'1 Hà Nội',phone:'0901234567'}
 },owner,mockCarrier);
 let order=createOrder(owner,{items:[{productId:'book',quantity:1}],conversationId:'chat',customerId:'customer',freeShipping:true,bankTransfer:true});
 const dispatch=()=>dispatchShipment(owner,order.id,{accountId:account.id,version:order.version,weight:500,service:'VCN'},mockCarrier);
 await assert.rejects(dispatch(),/Ghi nhận đủ tiền chuyển khoản/);
 assert.equal(all('shipments').length,0);
 order=orderAction(owner,order.id,{action:'pay',amount:120000,method:'bank',reference:'TEST-TRANSFER-001'});
 const shipment=await dispatch();
 order=get('orders',order.id);
 await assert.rejects(dispatch(),/đã có vận đơn/);
 const path='/api/shipping/shipments/'+shipment.id+'/customer-message';
 let sends=0;
 const send=async (user,id,body,{beforeSend})=>{
  beforeSend();
  sends++;
  assert.equal(user.id,owner.id);
  assert.equal(id,'chat');
  assert.equal(body.text,review.text);
  return {id:'message-qa'};
 };
 let review=await trackingNotificationRoute(path,'GET',{},owner,send);
 assert.match(review.text,/đã được tạo thành công.*PKE-APPROVAL-QA/);
 assert.equal(all('tracking_notifications').length,0);
 await assert.rejects(trackingNotificationRoute(path,'POST',review,owner,send),/duyệt/);
 await assert.rejects(trackingNotificationRoute(path,'POST',{...review,text:'Bản khác',approved:true},owner,send),/duyệt/);
 put('conversations',{...get('conversations','chat'),lastMessage:'Tin mới đến'});
 await assert.rejects(trackingNotificationRoute(path,'POST',{...review,approved:true},owner,send),/duyệt/);
 assert.equal(sends,0);
 review=await trackingNotificationRoute(path,'GET',{},owner,send);
 const input={...review,approved:true};
 const results=await Promise.allSettled([
  trackingNotificationRoute(path,'POST',input,owner,send),
  trackingNotificationRoute(path,'POST',input,owner,send)
 ]);
 assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
 assert.equal(sends,1);
 assert.equal((await trackingNotificationRoute(path,'GET',{},owner,send)).state,'sent');
 put('shipments',{...shipment,id:'sandbox-bill',tracking:'SANDBOX-QA',environment:'sandbox'});
 const sandbox='/api/shipping/shipments/sandbox-bill/customer-message';
 assert.equal((await trackingNotificationRoute(sandbox,'GET',{},owner,send)).canSend,false);
 await assert.rejects(trackingNotificationRoute(sandbox,'POST',input,owner,send),/chưa đủ điều kiện/);
 assert.equal(sends,1);
});

test('interrupted sends remain pending reconciliation across restarts',()=>{
 put('tracking_notifications',{id:'interrupted',state:'sending'});
 recoverTrackingNotifications();
 assert.equal(get('tracking_notifications','interrupted').state,'unknown');
});
