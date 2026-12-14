import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'vtp-test-'));process.env.PLAN_REMOTE_CATALOG='0';
const {put,get,all,secret,db}=await import('../server/store.mjs');
const {createOrder,orderAction,shipmentAction}=await import('../server/domain.mjs');
const {shippingRoute,dispatchShipment:dispatchActual,receiveVtpWebhook,shippingState}=await import('../server/shipping.mjs');
const {vtpRequest,providerDate,mappedStatus}=await import('../server/viettelpost.mjs');
const {addressCatalog,validateOrderAddress}=await import('../server/order-address.mjs');
const owner={id:'owner-vtp',role:'owner',name:'Owner'};
put('customers',{id:'vtp-customer',name:'Khách QA',phone:'0901234567',address:'12 Nguyễn Trãi, phường Bến Thành, TP Hồ Chí Minh',createdBy:owner.id});
put('products',{id:'vtp-product',name:'Sản phẩm QA',sku:'VTPQA',price:100000,cost:50000,stock:100,reserved:0,weight:250,productType:'physical'});
let account;
const request=async(env,path,options)=>{if(path==='/v2/user/listInventory')return [{groupaddressId:42,name:'Kho QA',phone:'0901234568',address:'19 Duy Tân, Hà Nội'}];throw Error('Unexpected '+path);};
const draftOrder=(address='12 Nguyễn Trãi, phường Bến Thành, TP Hồ Chí Minh')=>createOrder(owner,{customerId:'vtp-customer',phone:'0901234567',address,items:[{productId:'vtp-product',quantity:2}]});
const newOrder=address=>{
 const order=draftOrder(address);
 return orderAction(owner,order.id,{action:'pay',amount:order.total,method:'bank',reference:'QA-'+order.code});
};
const fixtureTracking=order=>order.id.replaceAll('_','-');
const quoteFixture={SENDER_ADDRESS:{PROVINCE_ID:1,DISTRICT_ID:2,WARD_ID:3},RECEIVER_ADDRESS:{PROVINCE_ID:4,DISTRICT_ID:5,WARD_ID:6},RESULT:[{MA_DV_CHINH:'VCN',GIA_CUOC:20000}]};
const dispatchShipment=(user,id,input,request)=>dispatchActual(user,id,input,async(env,path,options)=>path==='/v2/order/getPriceAllNlp'?quoteFixture:request(env,path,options));
const body=o=>({accountId:account.id,version:o.version,weight:500,length:20,width:15,height:10,service:'VCN',payment:3,cod:o.total,declaredValue:o.subtotal});
const event=(s,code,date='09/10/2026 15:00:00')=>({TOKEN:secret('carrier:'+account.id).webhookToken,DATA:{ORDER_NUMBER:s.tracking,ORDER_REFERENCE:s.reference,ORDER_STATUS:code,ORDER_STATUSDATE:date,STATUS_NAME:'Trạng thái '+code,MONEY_TOTAL:30000,EMPLOYEE_NAME:'Nhân viên giao QA'}});

test('restricted API details preserve verified export fields on subsequent sync without creating shop orders',async()=>{
 const {default:ExcelJS}=await import('exceljs'),w=new ExcelJS.Workbook(),sheet=w.addWorksheet('Export');
 sheet.addRow(['Mã Vận Đơn','Mã đơn hàng','Người nhận','Địa chỉ nhận','ĐT Nhận','Giá trị','Tiền thu hộ (4)','Tổng phí (9)= (3)+(5)+(6)+(7)-(8)']);sheet.addRow(['PKE-RESTRICTED','MGP-QA','QA','Full address','0901234567',260000,0,23519]);
 const a=await shippingRoute('/api/shipping/accounts','POST',{name:'Restricted QA',token:'restricted-token'},owner,request),before=JSON.stringify([all('orders'),all('products'),all('payments')]);
 const detail={ORDER_NUMBER:'PKE-RESTRICTED',ORDER_REFERENCE:'MGP-QA',GROUPADDRESS_ID:42,RECEIVER_FULLNAME:'QA',RECEIVER_PHONE:'******',RECEIVER_ADDRESS:'******',MONEY_COLLECTION:-1,MONEY_TOTAL:-1,PRODUCT_PRICE:-1,ORDER_STATUS:300,ORDER_STATUSDATE:'09/10/2026 15:00:00'};
 const fileBase64=Buffer.from(await w.xlsx.writeBuffer()).toString('base64');
 const result=await shippingRoute('/api/shipping/accounts/'+a.id+'/import-export','POST',{fileBase64},owner,async()=>detail);assert.equal(result.created,1);assert.deepEqual(result.failed,[]);
 await shippingRoute('/api/shipping/accounts/'+a.id+'/sync-history','POST',{},owner,async()=>detail);
 const saved=all('carrier_orders').find(o=>o.tracking==='PKE-RESTRICTED');assert.equal(saved.phone,'0901234567');assert.equal(saved.address,'Full address');assert.equal(saved.fee,23519);assert.equal(saved.cod,0);assert.equal(saved.dataRestricted,true);
 assert.equal(JSON.stringify([all('orders'),all('products'),all('payments')]),before);
 await assert.rejects(shippingRoute('/api/shipping/accounts/'+a.id+'/import-export','POST',{fileBase64},{role:'support'},async()=>detail),/chủ hệ thống/);
});

test('verified reconciliation rejects wrong reference and refreshes carrier state without a second stock dispatch',async()=>{
 const a=await shippingRoute('/api/shipping/accounts','POST',{name:'Verify QA',token:'verify-token',environment:'sandbox',sender:{name:'Kho QA',phone:'0901234568',address:'19 Duy Tân, Hà Nội',inventoryId:'42'}},owner,request);
 const o=newOrder();await assert.rejects(dispatchShipment(owner,o.id,{accountId:a.id,version:o.version,weight:500,service:'VCN',payment:3,cod:o.total},async()=>{throw Object.assign(Error('System error'),{unknown:true,diagnostics:{httpStatus:200,carrierStatus:500}});}));
 const s=all('shipments').find(s=>s.orderId===o.id),route='/api/shipping/shipments/'+s.id;
 const detail={ORDER_NUMBER:'PKE-VERIFY',ORDER_REFERENCE:o.code,GROUPADDRESS_ID:42,RECEIVER_FULLNAME:'Khách QA',RECEIVER_PHONE:o.phone,MONEY_COLLECTION:0,MONEY_TOTAL:24000,ORDER_STATUS:105,ORDER_STATUSDATE:'09/10/2026 15:00:00'};
 await assert.rejects(shippingRoute(route+'/reconcile','POST',{tracking:'PKE-VERIFY'},owner,async()=>({...detail,ORDER_REFERENCE:'OTHER'})),/tham chiếu/);
 assert.equal(get('shipments',s.id).status,'unknown');assert.equal(get('shipments',s.id).errorDetails.carrierStatus,500);
 const before=get('products','vtp-product').stock;
 const {default:ExcelJS}=await import('exceljs'),w=new ExcelJS.Workbook(),sheet=w.addWorksheet('Export');sheet.addRow(['Mã Vận Đơn','Mã đơn hàng','Người nhận','Địa chỉ nhận','ĐT Nhận','Tiền thu hộ (4)','Tổng phí (9)= (3)+(5)+(6)+(7)-(8)']);sheet.addRow(['PKE-VERIFY',o.code,detail.RECEIVER_FULLNAME,o.address,o.phone,0,24000]);
 const fileBase64=Buffer.from(await w.xlsx.writeBuffer()).toString('base64');
 const linked=await shippingRoute(route+'/reconcile','POST',{tracking:'PKE-VERIFY',fee:99999,fileBase64},owner,async()=>({...detail,RECEIVER_PHONE:'******',MONEY_COLLECTION:-1,MONEY_TOTAL:-1}));
 assert.equal(linked.status,'in_transit');assert.equal(linked.fee,24000);assert.equal(get('products','vtp-product').stock,before-2);
 for(let i=0;i<2;i++)await shippingRoute(route+'/refresh','POST',{},owner,async()=>({...detail,ORDER_STATUS:501,ORDER_STATUSDATE:'09/10/2026 17:00:00'}));
 assert.equal(get('orders',o.id).status,'delivered');assert.equal(get('products','vtp-product').stock,before-2);
 assert.equal(get('shipments',s.id).history.filter(h=>h.eventId==='detail:PKE-VERIFY:2026-10-09T10:00:00.000Z').length,1);
});
test('coded-address preparation includes warehouse and blocks missing ward or unavailable service',async()=>{
 const {prepareCarrierCreation}=await import('../server/shipment-create.mjs');const a={environment:'sandbox',sender:{inventoryId:'42'},inventories:[{groupaddressId:42}]},p={ORDER_NUMBER:'CODED-QA',ORDER_SERVICE:'VCN',PRODUCT_DETAIL:[{PRODUCT_NAME:'Hàng QA'}]};
 const ready=await prepareCarrierCreation(a,p,'secret',async()=>quoteFixture);assert.equal(ready.GROUPADDRESS_ID,42);assert.equal(ready.SENDER_WARD,3);assert.equal(ready.RECEIVER_WARD,6);assert.deepEqual(ready.LIST_ITEM,p.PRODUCT_DETAIL);assert.equal(ready.ORDER_NUMBER,'CODED-QA');
 await assert.rejects(prepareCarrierCreation(a,p,'secret',async()=>({...quoteFixture,RECEIVER_ADDRESS:{PROVINCE_ID:4}})),/phường\/xã người nhận/);
 await assert.rejects(prepareCarrierCreation(a,{...p,ORDER_SERVICE:'STALE'},'secret',async()=>quoteFixture),/không còn phù hợp/);
 const fallback=async(_env,path)=>path.endsWith('/getPriceAllNlp')
  ?{...quoteFixture,RESULT:{rows:[]}}
  :{status:200,data:{RESULT:{rows:quoteFixture.RESULT}}};
 assert.equal((await prepareCarrierCreation(a,p,'fixture-only',fallback)).ORDER_SERVICE,'VCN');
 await assert.rejects(prepareCarrierCreation(a,{...p,ORDER_SERVICE:'STALE'},'fixture-only',fallback),
  {status:400,message:/không còn phù hợp/});
 const confirmed={format:'old',provinceId:'4',districtId:'7',wardId:'8',fullAddress:'19 đường thử, Phường QA, Quận QA, Tỉnh QA'};
 const fromConfirmed=await prepareCarrierCreation(a,{...p,RECEIVER_ADDRESS:'Địa chỉ trên đơn'},'fixture-only',async(_env,path,{body})=>{
  if(path.endsWith('/getPriceAllNlp')){
   assert.equal(body.RECEIVER_ADDRESS,confirmed.fullAddress);
   return {...quoteFixture,RESULT:[]};
  }
  assert.equal(path,'/v2/order/getPriceAll');
  assert.equal(body.RECEIVER_DISTRICT,7);
  assert.equal(body.RECEIVER_WARD,8);
  return {RESULT:quoteFixture.RESULT};
 },confirmed);
 assert.equal(fromConfirmed.RECEIVER_ADDRESS,confirmed.fullAddress);
 assert.equal(fromConfirmed.RECEIVER_DISTRICT,7);
 assert.equal(fromConfirmed.RECEIVER_WARD,8);
});
test('quote selection uses the cheapest valid price regardless of default or order',async()=>{
 const {cheapestService}=await import('../public/shipping-policy.js');
 const rows=[{MA_DV_CHINH:'VCN',GIA_CUOC:41440,IS_DEFAULT:true},{MA_DV_CHINH:'VHT',GIA_CUOC:212800},{MA_DV_CHINH:'STK',GIA_CUOC:'28000'},{MA_DV_CHINH:'MISSING'},{GIA_CUOC:null},{GIA_CUOC:''},{GIA_CUOC:-1},{GIA_CUOC:'invalid'}];
 assert.equal(cheapestService(rows).MA_DV_CHINH,'STK');assert.equal(cheapestService(rows.reverse()).MA_DV_CHINH,'STK');
 assert.equal(cheapestService([{GIA_CUOC:10},{GIA_CUOC:0}]).GIA_CUOC,0);assert.equal(cheapestService([{GIA_CUOC:null}]),null);
});

test('transfer and free delivery policy chooses all four carrier collection modes',async()=>{
 const {collectionPolicy}=await import('../public/shipping-policy.js');
 assert.deepEqual(collectionPolicy({total:100000,freeShipping:true}),{cod:100000,payment:3});
 assert.deepEqual(collectionPolicy({total:100000,freeShipping:false}),{cod:100000,payment:2});
 assert.deepEqual(collectionPolicy({total:100000,bankTransfer:true,freeShipping:true}),{cod:0,payment:1});
 assert.deepEqual(collectionPolicy({total:100000,bankTransfer:true,freeShipping:false}),{cod:0,payment:4});
});
test('stored bank transfer intent overrides stale COD without recording payment',async()=>{
 const {shipmentPayload}=await import('../server/shipping.mjs');const o={code:'TRANSFER-QA',total:100000,paid:0,subtotal:100000,bankTransfer:true,freeShipping:true,phone:'0901234567',address:'12 Nguyễn Trãi, TP HCM',items:[{productId:'vtp-product',name:'Hàng QA',quantity:1,price:100000,productType:'physical'}]},a={sender:{name:'Shop QA',phone:'0901234568',address:'19 Duy Tân, Hà Nội'}};
 let p=shipmentPayload(o,{name:'Khách QA'},a,{weight:500,service:'SCN',cod:100000,payment:3});assert.equal(p.MONEY_COLLECTION,0);assert.equal(p.ORDER_PAYMENT,1);assert.equal(o.paid,0);
 p=shipmentPayload({...o,freeShipping:false},{name:'Khách QA'},a,{weight:500,service:'SCN',cod:100000,payment:3});assert.equal(p.MONEY_COLLECTION,0);assert.equal(p.ORDER_PAYMENT,4);
});

test('NLP price adapter accepts documented RESULT response while creation remains strict',async()=>{
 const rows=[{MA_DV_CHINH:'SCN',TEN_DICHVU:'Chuyển phát nhanh',GIA_CUOC:41440}];
 for(const value of [{SENDER_ADDRESS:{},RECEIVER_ADDRESS:{},RESULT:rows},{status:200,data:{RESULT:rows}},{status:200,data:rows}])assert.deepEqual(await vtpRequest('production','/v2/order/getPriceAllNlp',{fetcher:async()=>new Response(JSON.stringify(value))}),rows);
 await assert.rejects(vtpRequest('production','/v2/order/createOrderNlp',{fetcher:async()=>new Response(JSON.stringify({RESULT:rows}))}),e=>e.unknown===true);
 await assert.rejects(vtpRequest('production','/v2/order/getPriceAllNlp',{fetcher:async()=>new Response(JSON.stringify({status:400,error:true,message:'Rejected',RESULT:rows}))}),/Rejected/);
 await assert.rejects(vtpRequest('production','/v2/order/getPriceAllNlp',{fetcher:async()=>new Response(JSON.stringify({RESULT:[{MA_DV_CHINH:'SCN',GIA_CUOC:-1}]}))}),/thiếu dữ liệu hợp lệ/);
});
test('sandbox pricing reads service list and exact price responses with or without envelopes',async()=>{
 const rows=[{MA_DV_CHINH:'VCN',GIA_CUOC:0},{MA_DV_CHINH:'STK',GIA_CUOC:'20000'}];
 const send=(path,payload)=>vtpRequest('sandbox','/v2/order/'+path,{
  fetcher:async url=>{assert.equal(new URL(url).host,'partnerdev.viettelpost.vn');return Response.json(payload);}
 });
 for(const path of ['getPriceAllNlp','getPriceAll']){
  for(const payload of [rows,{RESULT:rows},{data:{RESULT:rows}},{status:'200',data:rows},{RESULT:[],data:{result:rows}},
   {status:200,data:{RESULT:{rows}}}]){
   assert.deepEqual(await send(path,payload),rows);
  }
  assert.deepEqual(await send(path,{RESULT:[],message:'OK'}),[]);
  await assert.rejects(send(path,{RESULT:[{MA_DV_CHINH:'VCN',GIA_CUOC:null}]}),/thiếu dữ liệu hợp lệ/);
 }
 const price={MONEY_TOTAL:0};
 for(const payload of [price,{RESULT:price},{data:price},{status:200,data:{result:price}}]){
  assert.deepEqual(await send('getPrice',payload),price);
 }
 await assert.rejects(send('getPrice',{status:200,data:{MONEY_TOTAL:''}}),/thiếu dữ liệu hợp lệ/);
});
test('sandbox errors preserve endpoint and status while removing credentials',async()=>{
 const path='/v2/order/getPriceAllNlp';
 const token='qa+token',password='qa password';
 const message=['Invalid address',`received ${token}, body ${password}, form qa%2Btoken and qa+password, URL qa%20password, password="echoed password", token=unknown-token, Bearer hidden-bearer, eyJfixture.value`];
 await assert.rejects(vtpRequest('sandbox',path,{token,body:{PASSWORD:password},fetcher:async()=>Response.json({
  status:200,data:{status:'422',RESULT:quoteFixture.RESULT,message}
 })}),error=>{
  assert.deepEqual({...error.diagnostics,at:null},{endpoint:path,environment:'sandbox',httpStatus:200,carrierStatus:422,at:null});
  assert.match(error.message,/getPriceAllNlp \(HTTP 200, mã hãng 422\): Invalid address/);
  return true;
 });
 await assert.rejects(vtpRequest('sandbox',path,{token,body:{PASSWORD:password},fetcher:async()=>Response.json({RESULT:[],message:[message[1]]},{status:403})}),error=>{
  assert.match(error.message,/HTTP 403, mã hãng —/);
  assert.doesNotMatch(error.message,/qa\+token|qa password|qa%2Btoken|qa\+password|qa%20password|echoed password|unknown-token|hidden-bearer|eyJfixture/);
  return true;
 });
 await assert.rejects(vtpRequest('sandbox',path,{fetcher:async()=>Response.json({message:'Price does not apply to this itinerary!'})}),
  error=>error.diagnostics.carrierStatus===null&&/Price does not apply/.test(error.message));
 await assert.rejects(vtpRequest('sandbox',path,{fetcher:async()=>{throw new DOMException('raw upstream URL','TimeoutError');}}),
  error=>error.timeout&&error.status===504&&error.diagnostics.httpStatus===null&&/getPriceAllNlp.*Hết thời gian/.test(error.message)&&!error.message.includes('raw upstream URL'));
 await assert.rejects(vtpRequest('sandbox','/v2/order/createOrder',{fetcher:async()=>Response.json({data:{status:200,ORDER_NUMBER:'MOCK'}})}),
  error=>error.unknown===true&&error.diagnostics.carrierStatus===null);
});
test('course-only quick order completion never dispatches to carrier even when account was previously selected',async()=>{
 const {completeOrderShipping}=await import('../public/shipping-ui.js');const o={id:'course-only-qa',requiresShipping:false,status:'draft'};
 assert.equal(await completeOrderShipping({elements:{vtpAccount:{value:'selected-account'}}},o,{api:(path,options)=>{assert.equal(path,'/orders/course-only-qa/action');assert.equal(options.body.action,'confirm');return o;}}),o);
});
test('explicit draft completion neither confirms nor dispatches and reports draft success',async()=>{
 const {completeOrderShipping,validateShippingForm,orderCreatedMessage}=await import('../public/shipping-ui.js');const o={id:'draft-choice',code:'DRAFT-QA',requiresShipping:true,status:'draft'},f={dataset:{},elements:{createDraft:{checked:true}}};
 validateShippingForm(f);assert.equal(await completeOrderShipping(f,o,{api:()=>{throw Error('Draft must not confirm or dispatch');}}),o);assert.match(orderCreatedMessage(f,o),/lưu nháp/);assert.equal(f.dataset.savedShippingOrder,o.id);
});
test('full NLP quotes preserve carrier parsed address as well as services',async()=>{
 const parsed={PROVINCE_ID:1,WARD_ID:7,ADDRESS:'Phường Hà Đông - Hà Nội'},rows=[{MA_DV_CHINH:'SCN',GIA_CUOC:20000}];
 const result=await vtpRequest('production','/v2/order/getPriceAllNlp',{fullResponse:true,fetcher:async()=>new Response(JSON.stringify({RECEIVER_ADDRESS:parsed,RESULT:rows}))});
 assert.deepEqual(result.RECEIVER_ADDRESS,parsed);assert.deepEqual(result.RESULT,rows);
});

test('historical import verifies identity and account warehouse, is idempotent and does not affect stock or payments',async()=>{
 const a=await shippingRoute('/api/shipping/accounts','POST',{token:'history-qa',name:'History QA'},owner,request),before=JSON.stringify([all('orders'),all('products'),all('payments')]);
 const detail={ORDER_NUMBER:'PKE-QA',GROUPADDRESS_ID:42,RECEIVER_FULLNAME:'Khách cũ QA',RECEIVER_PHONE:'0901234567',PRODUCT_NAME:'Hàng cũ',MONEY_COLLECTION:330000,ORDER_STATUS:400,ORDER_SYSTEMDATE:'08/10/2026 16:05:19',ORDER_STATUSDATE:'09/10/2026 03:04:11'};
 const mock=async(env,path,options)=>{assert.equal(path,'/v2/order/detail-v2');assert.equal(options.method,'GET');assert.deepEqual(options.query,{o:'PKE-QA'});return detail;};
 const route='/api/shipping/accounts/'+a.id+'/sync-history';let r=await shippingRoute(route,'POST',{tracking:'PKE-QA PKE-QA'},owner,mock);assert.equal(r.created,1);assert.equal(r.attempted,1);
 r=await shippingRoute(route,'POST',{tracking:'PKE-QA'},owner,mock);assert.equal(r.updated,1);assert.equal(all('carrier_orders').filter(o=>o.accountId===a.id).length,1);assert.equal(JSON.stringify([all('orders'),all('products'),all('payments')]),before);
 await assert.rejects(shippingRoute(route,'POST',{}, {id:'support',role:'support'},mock),/chủ hệ thống/);
 r=await shippingRoute(route,'POST',{tracking:'bad-qa'},owner,async()=>({...detail,ORDER_NUMBER:'different'}));assert.equal(r.failed.length,1);assert.equal(r.created,0);
 r=await shippingRoute(route,'POST',{tracking:'other-warehouse'},owner,async()=>({...detail,ORDER_NUMBER:'other-warehouse',GROUPADDRESS_ID:100}));assert.equal(r.failed.length,1);assert.equal(all('carrier_orders').filter(o=>o.accountId===a.id).length,1);
});
test('verified historical record replays callback and never treats unknown callback sample as a complete order',async()=>{
 const a=await shippingRoute('/api/shipping/accounts','POST',{token:'callback-history-qa',name:'Callback History QA'},owner,request),token=secret('carrier:'+a.id).webhookToken;
 const p={TOKEN:token,DATA:{ORDER_NUMBER:'old-callback',ORDER_STATUS:501,ORDER_STATUSDATE:'09/10/2026 18:00:00',STATUS_NAME:'Phát thành công'}};receiveVtpWebhook(a.id,{},p);
 let r=await shippingRoute('/api/shipping/accounts/'+a.id+'/sync-history','POST',{},owner,async()=>({ORDER_NUMBER:'old-callback',GROUPADDRESS_ID:42,RECEIVER_FULLNAME:'Khách cũ',ORDER_STATUS:400,ORDER_STATUSDATE:'09/10/2026 03:00:00'}));assert.equal(r.created,1);
 const o=all('carrier_orders').find(o=>o.accountId===a.id);assert.equal(o.status,'delivered');assert.equal(o.history.length,1);receiveVtpWebhook(a.id,{},p);assert.equal(get('carrier_orders',o.id).history.length,1);
 receiveVtpWebhook(a.id,{}, {...p,DATA:{...p.DATA,ORDER_STATUS:400,ORDER_STATUSDATE:'09/10/2026 02:00:00'}});assert.equal(get('carrier_orders',o.id).status,'delivered');
 const b=await shippingRoute('/api/shipping/accounts','POST',{token:'empty-history-qa',name:'Empty History QA'},owner,request);r=await shippingRoute('/api/shipping/accounts/'+b.id+'/sync-history','POST',{},owner,async()=>{throw Error('should not call');});assert.equal(r.attempted,0);assert.equal(r.created,0);
});
test('detail query is encoded and rejects unsupported parameters before network',async()=>{
 await vtpRequest('production','/v2/order/detail-v2',{method:'GET',query:{o:'PKE1542069448'},fetcher:async(url,opts)=>{assert.equal(url,'https://partner.viettelpost.vn/v2/order/detail-v2?o=PKE1542069448');assert.equal(opts.method,'GET');return new Response(JSON.stringify({status:200,data:{}}));}});
 await assert.rejects(vtpRequest('production','/v2/order/detail-v2',{query:{o:'a&b'},fetcher:()=>assert.fail('must not fetch')}),/Tham số/);
 await assert.rejects(vtpRequest('production','/v2/user/Login',{query:{o:'test'},fetcher:()=>assert.fail('must not fetch')}),/Tham số/);
});
test('carrier system error is ambiguous and default account changes are owner-only',async()=>{
 await assert.rejects(vtpRequest('production','/v2/order/createOrderNlp',{fetcher:async()=>new Response(JSON.stringify({status:400,error:true,message:'System error'}))}),e=>e.unknown===true);
 const a=await shippingRoute('/api/shipping/accounts','POST',{token:'default-qa',name:'Default QA'},owner,request),path='/api/shipping/accounts/'+a.id+'/default';
 await assert.rejects(shippingRoute(path,'POST',{version:a.version},{id:'support',role:'support'}),/chủ hệ thống/);
 const saved=await shippingRoute(path,'POST',{version:a.version},owner);assert.equal(saved.isDefault,true);assert.equal(all('shipping_accounts').filter(a=>a.isDefault).length,1);
});

test('website token is exchanged through LoginVTP before reading inventory, ignores unrelated credentials',async()=>{const calls=[];const a=await shippingRoute('/api/shipping/accounts','POST',{authMode:'website-token',name:'Website Token QA',token:'  opaque-website-key  ',ownerUsername:'autofill-shop',ownerPassword:'autofill-password'},owner,async(env,path,options)=>{calls.push(path);if(path.endsWith('/LoginVTP')){assert.deepEqual(options.body,{token:'opaque-website-key'});assert.equal(options.token,undefined);return {token:'exchanged-api-token'};}assert.equal(path,'/v2/user/listInventory');assert.equal(options.token,'exchanged-api-token');return [];});assert.deepEqual(calls,['/v2/user/LoginVTP','/v2/user/listInventory']);assert.equal(secret('carrier:'+a.id).token,'exchanged-api-token');assert.ok(!JSON.stringify(secret('carrier:'+a.id)).includes('opaque-website-key'));});
test('website exchange failures identify the stage and preserve saved credentials',async()=>{const a=await shippingRoute('/api/shipping/accounts','POST',{name:'Website failed QA',token:'existing-token'},owner,async()=>[]);await assert.rejects(shippingRoute('/api/shipping/accounts','POST',{id:a.id,version:a.version,name:a.name,authMode:'website-token',token:'secret-website-key'},owner,async()=>{throw Error('Rejected secret-website-key');}),e=>e.message.includes('LoginVTP')&&!e.message.includes('secret-website-key'));assert.equal(secret('carrier:'+a.id).token,'existing-token');assert.equal(get('shipping_accounts',a.id).version,a.version);await assert.rejects(shippingRoute('/api/shipping/accounts','POST',{name:'Empty website QA',authMode:'website-token',token:'key'},owner,async()=>({})),/chưa trả token từ LoginVTP/);});
test('adapter redacts website token in LoginVTP response errors',async()=>{await assert.rejects(vtpRequest('production','/v2/user/LoginVTP',{body:{token:'private-website-key'},fetcher:async()=>new Response(JSON.stringify({status:400,error:true,message:'Rejected private-website-key'}))}),e=>!e.message.includes('private-website-key'));});

test('supplied Partner token exchanges shop credentials even without Partner login',async()=>{const calls=[];const a=await shippingRoute('/api/shipping/accounts','POST',{name:'Supplied Partner QA',token:'  partner-token  ',ownerUsername:'shop-qa',ownerPassword:'shop-password'},owner,async(env,path,options)=>{calls.push(path);if(path.endsWith('/ownerconnect')){assert.equal(options.token,'partner-token');assert.deepEqual(options.body,{USERNAME:'shop-qa',PASSWORD:'shop-password'});return {token:'shop-long-token'};}assert.equal(path,'/v2/user/listInventory');assert.equal(options.token,'shop-long-token');return [];});assert.deepEqual(calls,['/v2/user/ownerconnect','/v2/user/listInventory']);assert.equal(secret('carrier:'+a.id).token,'shop-long-token');assert.ok(!JSON.stringify(secret('carrier:'+a.id)).includes('shop-password'));});
test('rejected shop exchange and missing token preserve an existing connection',async()=>{const a=await shippingRoute('/api/shipping/accounts','POST',{name:'Existing Auth QA',token:'original-token'},owner,async()=>[]);await assert.rejects(shippingRoute('/api/shipping/accounts','POST',{id:a.id,version:a.version,name:a.name,token:'invalid-partner',ownerUsername:'shop',ownerPassword:'password'},owner,async()=>{throw Error('Shop rejected');}),/Shop rejected/);assert.equal(secret('carrier:'+a.id).token,'original-token');assert.equal(get('shipping_accounts',a.id).version,a.version);await assert.rejects(shippingRoute('/api/shipping/accounts','POST',{name:'Missing token QA',ownerUsername:'shop',ownerPassword:'password'},owner,async()=>{throw Error('must not call');}),/token Partner/);await assert.rejects(shippingRoute('/api/shipping/accounts','POST',{name:'Empty exchange QA',token:'partner',ownerUsername:'shop',ownerPassword:'password'},owner,async()=>({})),/chưa trả token shop/);});
test('invalidated carrier session error gives actionable guidance and redacts secrets',async()=>{await assert.rejects(vtpRequest('production','/v2/user/listInventory',{token:'private-session',method:'GET',fetcher:async()=>new Response(JSON.stringify({status:400,error:true,message:'Account have logged in on another machine! private-session'}))}),error=>error.message.includes('LoginVTP')&&error.message.includes('token Partner')&&!error.message.includes('private-session'));});

test('sync diagnostics distinguish authenticated unmatched callbacks and never expose credentials',async()=>{const a=await shippingRoute('/api/shipping/accounts','POST',{name:'Diagnostic QA',token:'diagnostic-secret'},owner,request);await assert.rejects(shippingRoute('/api/shipping/accounts/'+a.id+'/diagnostics','GET',{}, {id:'support',role:'support'}),/chủ hệ thống/);let d=await shippingRoute('/api/shipping/accounts/'+a.id+'/diagnostics','GET',{},owner);assert.equal(d.connected,true);assert.equal(d.senderReady,false);assert.equal(d.events.total,0);assert.equal(d.historicalImportAvailable,true);receiveVtpWebhook(a.id,{}, {TOKEN:secret('carrier:'+a.id).webhookToken,DATA:{ORDER_NUMBER:'unmatched-qa',ORDER_STATUS:200,ORDER_STATUSDATE:'09/10/2026 15:00:00'}});d=await shippingRoute('/api/shipping/accounts/'+a.id+'/diagnostics','GET',{},owner);assert.equal(d.events.total,1);assert.equal(d.events.unmatched,1);assert.ok(d.events.lastReceivedAt);assert.ok(!JSON.stringify(d).includes('diagnostic-secret'));});
test('account connections are owner-only, validate remotely and encrypt credentials',async()=>{await assert.rejects(shippingRoute('/api/shipping/accounts','POST',{name:'Không được',token:'private'}, {id:'support',role:'support'},request),/chủ hệ thống/);account=await shippingRoute('/api/shipping/accounts','POST',{name:'VTP QA',token:'private-vtp-token',environment:'sandbox',sender:{name:'Kho QA',phone:'0901234568',address:'19 Duy Tân, Cầu Giấy, Hà Nội'}},owner,request);assert.equal(secret('carrier:'+account.id).token,'private-vtp-token');assert.ok(!JSON.stringify(shippingState(owner)).includes('private-vtp-token'));assert.ok(!db.prepare('SELECT value FROM secrets WHERE id=?').get('carrier:'+account.id).value.includes('private-vtp-token'));});
test('creates a real adapter request, stores reference, fees and prevents duplicate dispatch',async()=>{const o=newOrder();let calls=0;const s=await dispatchShipment(owner,o.id,body(o),async(env,path,{token,body:p})=>{calls++;assert.equal(env,'sandbox');assert.equal(path,'/v2/order/createOrder');assert.equal(p.SENDER_WARD,3);assert.equal(p.RECEIVER_WARD,6);assert.ok(p.LIST_ITEM.length);assert.equal(p.PRODUCT_DETAIL,undefined);assert.equal(token,'private-vtp-token');assert.equal(p.CHECK_UNIQUE,true);assert.equal(p.ORDER_NUMBER,o.code);assert.equal(p.PRODUCT_WEIGHT,500);assert.equal(p.MONEY_COLLECTION,0);return {ORDER_NUMBER:'VTP-QA-'+fixtureTracking(o),MONEY_TOTAL:30000};});assert.equal(s.status,'pickup_pending');assert.equal(s.fee,30000);assert.equal(get('orders',o.id).status,'confirmed');await assert.rejects(dispatchShipment(owner,o.id,{...body(o),version:get('orders',o.id).version},async()=>{calls++;}),/đã có vận đơn/);assert.equal(calls,1);});
test('unknown network result persists and cannot be automatically retried',async()=>{const o=newOrder();await assert.rejects(dispatchShipment(owner,o.id,body(o),async()=>{throw Object.assign(Error('Mất kết nối'),{unknown:true});}),/Mất kết nối/);assert.equal(get('orders',o.id).shippingState,'unknown');assert.equal(all('shipments').find(s=>s.orderId===o.id).status,'unknown');await assert.rejects(dispatchShipment(owner,o.id,{...body(o),version:get('orders',o.id).version},async()=>{throw Error('Must not call');}),/đã có vận đơn/);});
test('definite rejection permits an explicit retry using the same reference',async()=>{const o=newOrder();await assert.rejects(dispatchShipment(owner,o.id,body(o),async()=>{throw Error('Địa chỉ chưa đúng');}),/Địa chỉ/);assert.equal(get('orders',o.id).shippingState,'failed');const s=await dispatchShipment(owner,o.id,{...body(o),version:get('orders',o.id).version},async()=>({ORDER_NUMBER:'retry-'+fixtureTracking(o)}));assert.equal(s.status,'pickup_pending');assert.equal(db.prepare('SELECT COUNT(*) AS n FROM shipping_requests WHERE order_id=?').get(o.id).n,1);});
test('validates address, available COD, revision, and staff access before calling provider',async()=>{const o=newOrder(),noCall=async()=>{throw Error('Should never call');};await assert.rejects(dispatchShipment(owner,o.id,{...body(o),version:999},noCall),/đã thay đổi/);await assert.rejects(dispatchShipment({id:'outsider',role:'support'},o.id,body(o),noCall),/phân công/);assert.equal(get('orders',o.id).status,'draft');});
test('webhooks authenticate, deduplicate, preserve order chronology and dispatch inventory once',async()=>{const o=newOrder(),s=await dispatchShipment(owner,o.id,body(o),async()=>({ORDER_NUMBER:'events-'+fixtureTracking(o)}));const before=get('products','vtp-product').stock;assert.throws(()=>receiveVtpWebhook(account.id,{}, {...event(s,200),TOKEN:'wrong'}),/xác thực/);const p=event(s,200);receiveVtpWebhook(account.id,{},p);receiveVtpWebhook(account.id,{},p);assert.equal(get('products','vtp-product').stock,before-2);receiveVtpWebhook(account.id,{},event(s,501,'09/10/2026 16:00:00'));assert.equal(get('orders',o.id).status,'delivered');assert.equal(get('orders',o.id).paid,o.total);assert.equal(all('payments').filter(p=>p.orderId===o.id).length,1);receiveVtpWebhook(account.id,{},event(s,300,'09/10/2026 14:00:00'));assert.equal(get('shipments',s.id).status,'delivered');assert.equal(get('products','vtp-product').stock,before-2);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM shipping_events WHERE tracking=?').get(s.tracking).n,3);assert.throws(()=>shipmentAction(owner,s.id,{status:'returned'}),/nhận từ hãng/);});
test('carrier return waits for staff inspection and does not automatically restock',async()=>{const o=newOrder(),s=await dispatchShipment(owner,o.id,body(o),async()=>({ORDER_NUMBER:'return-'+fixtureTracking(o)}));receiveVtpWebhook(account.id,{},event(s,200));const before=get('products','vtp-product').stock;receiveVtpWebhook(account.id,{},event(s,504,'09/10/2026 17:00:00'));assert.equal(get('orders',o.id).status,'return_pending_check');assert.equal(get('products','vtp-product').stock,before);orderAction(owner,o.id,{action:'return',items:[{productId:'vtp-product',quantity:2,restock:true}],reason:'Đã kiểm hàng'});assert.equal(get('products','vtp-product').stock,before+2);});
test('Viettel Post distinguishes a cancellation request from confirmed cancellation',()=>{
 for(const code of [107,'107'])assert.equal(mappedStatus(code),'pickup_pending');
 for(const code of [101,201,203,'203'])assert.equal(mappedStatus(code),'cancelled');
});

const refreshCancellationStatus=(s,detail)=>shippingRoute('/api/shipping/shipments/'+s.id+'/refresh','POST',{},owner,
 (env,path,options)=>vtpRequest(env,path,{...options,fetcher:async(href,request)=>{
  const url=new URL(href);
  assert.equal(url.pathname,'/v2/order/detail-v2');
  assert.equal(url.searchParams.get('o'),s.tracking);
  assert.equal(request.method,'GET');
  return Response.json({status:200,data:{...detail,GROUPADDRESS_ID:42,RECEIVER_FULLNAME:'Khách QA'}});
 }}));

test('UpdateOrder 203 confirms cancellation immediately and later 107 events cannot overwrite it',async()=>{
 const o=newOrder();
 const s=await dispatchShipment(owner,o.id,body(o),async()=>({ORDER_NUMBER:'cancel-'+fixtureTracking(o)}));
 const {reserved,stock}=get('products','vtp-product');
 await refreshCancellationStatus(s,{...event(s,107).DATA,STATUS_NAME:undefined});
 const note='Khách hủy';
 const confirmed=await shippingRoute('/api/shipping/shipments/'+s.id+'/cancel','POST',{note},owner,
  (env,path,options)=>vtpRequest(env,path,{...options,fetcher:async(url,{body})=>{
   assert.equal(new URL(url).pathname,'/v2/order/UpdateOrder');
   assert.deepEqual(JSON.parse(body),{TYPE:4,ORDER_NUMBER:s.tracking,NOTE:note});
   return Response.json({status:203,error:true,message:'Đơn hàng đã hủy!'.normalize('NFD')});
  }}));
 assert.ok(confirmed.cancelRequestedAt);
 assert.equal(confirmed.status,'cancelled');
 assert.equal(confirmed.carrierStatus,203);
 assert.equal(confirmed.history.at(-1).name,'Đơn hàng đã hủy!');
 assert.equal(get('orders',o.id).status,'cancelled');
 assert.equal(get('orders',o.id).shippingState,'cancelled');
 assert.equal(get('products','vtp-product').reserved,reserved-2);
 assert.equal(all('carrier_orders').find(row=>row.tracking===s.tracking).status,'cancelled');

 const later=new Date(Date.parse(confirmed.carrierUpdatedAt)+1000).toISOString();
 receiveVtpWebhook(account.id,{},event(s,107,later));
 await refreshCancellationStatus(s,{...event(s,107,later).DATA,STATUS_NAME:undefined});
 assert.equal(get('shipments',s.id).carrierStatusName,'Đơn hàng đã hủy!');
 assert.equal(get('shipments',s.id).carrierUpdatedAt,confirmed.carrierUpdatedAt);
 const carrierOrder=all('carrier_orders').find(row=>row.tracking===s.tracking);
 assert.equal(carrierOrder.status,'cancelled');
 assert.equal(carrierOrder.carrierStatus,203);
 const cancelled=event(s,203,later);
 receiveVtpWebhook(account.id,{},cancelled);
 receiveVtpWebhook(account.id,{},cancelled);
 assert.equal(get('shipments',s.id).status,'cancelled');
 assert.equal(get('shipments',s.id).carrierStatus,203);
 assert.equal(get('orders',o.id).status,'cancelled');
 assert.equal(get('orders',o.id).shippingState,'cancelled');
 assert.equal(get('products','vtp-product').reserved,reserved-2);
 assert.equal(get('products','vtp-product').stock,stock);
 assert.equal(all('stock').filter(row=>row.type==='release'&&row.orderId===o.id).length,1);
});

test('a normal UpdateOrder 200 waits through status 107 until webhook 101 or 201 confirms cancellation',async()=>{
 for(const code of [101,201]){
  const o=newOrder();
  const s=await dispatchShipment(owner,o.id,body(o),async()=>({ORDER_NUMBER:'pending-cancel-'+fixtureTracking(o)}));
  const {reserved,stock}=get('products','vtp-product');
  const requested=await shippingRoute('/api/shipping/shipments/'+s.id+'/cancel','POST',{note:'Khách hủy'},owner,
   (env,path,options)=>vtpRequest(env,path,{...options,fetcher:async()=>Response.json({
    status:200,error:false,message:'OK',data:{status:203}
   })}));
  assert.ok(requested.cancelRequestedAt);
  assert.equal(requested.status,'pickup_pending');
  assert.equal(get('orders',o.id).status,'confirmed');
  assert.equal(get('products','vtp-product').reserved,reserved);

  const pending=event(s,107);
  pending.DATA.STATUS_NAME='Đối tác yêu cầu hủy qua API';
  pending.DATA.NOTE='Đối tác hủy đơn';
  const refreshed=await refreshCancellationStatus(s,{...pending.DATA,STATUS_NAME:undefined});
  assert.equal(refreshed.status,'pickup_pending');
  assert.equal(refreshed.carrierStatus,107);
  assert.equal(refreshed.carrierStatusName,pending.DATA.STATUS_NAME);
  assert.equal(refreshed.carrierUpdatedAt,providerDate(pending.DATA.ORDER_STATUSDATE));
  assert.equal(refreshed.history.at(-1).name,pending.DATA.STATUS_NAME);
  assert.equal(refreshed.history.at(-1).note,pending.DATA.NOTE);
  const carrierOrder=all('carrier_orders').find(row=>row.tracking===s.tracking);
  assert.equal(carrierOrder.status,'pickup_pending');
  assert.equal(carrierOrder.carrierStatusName,pending.DATA.STATUS_NAME);
  assert.equal(carrierOrder.history.at(-1).name,pending.DATA.STATUS_NAME);

  pending.DATA.ORDER_STATUSDATE='09/10/2026 15:01:00';
  receiveVtpWebhook(account.id,{},pending);
  const webhookShipment=get('shipments',s.id);
  assert.equal(webhookShipment.status,'pickup_pending');
  assert.equal(webhookShipment.carrierUpdatedAt,providerDate(pending.DATA.ORDER_STATUSDATE));
  assert.equal(webhookShipment.history.at(-1).name,pending.DATA.STATUS_NAME);
  assert.equal(get('orders',o.id).shippingState,'pickup_pending');
  assert.equal(get('products','vtp-product').reserved,reserved);

  receiveVtpWebhook(account.id,{},event(s,code,'09/10/2026 15:02:00'));
  assert.equal(get('shipments',s.id).status,'cancelled');
  assert.equal(get('shipments',s.id).carrierStatus,code);
  assert.equal(get('orders',o.id).status,'cancelled');
  assert.equal(get('products','vtp-product').reserved,reserved-2);
  assert.equal(get('products','vtp-product').stock,stock);
 }
});

test('UpdateOrder 203 respects shipment delivery recorded while awaiting a response',async()=>{
 const o=newOrder();
 const s=await dispatchShipment(owner,o.id,body(o),async()=>({ORDER_NUMBER:'cancel-race-'+fixtureTracking(o)}));
 const delivered=await shippingRoute('/api/shipping/shipments/'+s.id+'/cancel','POST',{note:'Khách hủy'},owner,
  (env,path,options)=>vtpRequest(env,path,{...options,fetcher:async()=>{
   receiveVtpWebhook(account.id,{},event(s,501));
   return Response.json({status:203,error:true,message:'Đơn hàng đã hủy!'});
  }}));
 assert.equal(delivered.status,'delivered');
 assert.equal(delivered.carrierStatus,501);
 assert.equal(get('orders',o.id).status,'delivered');
});

test('refresh applies carrier detail 203 to the shipment and order only once',async()=>{
 const o=newOrder();
 const s=await dispatchShipment(owner,o.id,body(o),async()=>({ORDER_NUMBER:'refresh-cancel-'+fixtureTracking(o)}));
 const {reserved,stock}=get('products','vtp-product');
 assert.equal(s.status,'pickup_pending');
 assert.equal(get('orders',o.id).status,'confirmed');
 assert.equal(get('orders',o.id).shippingState,'pickup_pending');
 const refresh=()=>shippingRoute('/api/shipping/shipments/'+s.id+'/refresh','POST',{},owner,
  (env,path,options)=>vtpRequest(env,path,{...options,fetcher:async(href,request)=>{
   const url=new URL(href);
   assert.equal(url.pathname,'/v2/order/detail-v2');
   assert.equal(url.searchParams.get('o'),s.tracking);
   assert.equal(request.method,'GET');
   return Response.json({status:200,data:{
    ...event(s,203).DATA,GROUPADDRESS_ID:42,RECEIVER_FULLNAME:'Khách QA',STATUS_NAME:'Đơn hàng đã hủy!'
   }});
  }}));
 for(let i=0;i<2;i++){
  const updated=await refresh();
  assert.equal(updated.status,'cancelled');
  assert.equal(updated.carrierStatus,203);
 }
 assert.equal(get('orders',o.id).status,'cancelled');
 assert.equal(get('orders',o.id).shippingState,'cancelled');
 assert.equal(get('products','vtp-product').reserved,reserved-2);
 assert.equal(get('products','vtp-product').stock,stock);
});

test('webhook 203 preserves delivered and returned shipments',async()=>{
 const o=newOrder();
 const s=await dispatchShipment(owner,o.id,body(o),async()=>({ORDER_NUMBER:'terminal-'+fixtureTracking(o)}));
 receiveVtpWebhook(account.id,{},event(s,501));
 receiveVtpWebhook(account.id,{},event(s,203,'09/10/2026 16:00:00'));
 assert.equal(get('shipments',s.id).status,'delivered');
 assert.equal(get('shipments',s.id).carrierStatus,501);
 assert.equal(get('orders',o.id).status,'delivered');
 receiveVtpWebhook(account.id,{},event(s,504,'09/10/2026 17:00:00'));
 receiveVtpWebhook(account.id,{},event(s,203,'09/10/2026 18:00:00'));
 assert.equal(get('shipments',s.id).status,'returned');
 assert.equal(get('shipments',s.id).carrierStatus,504);
 assert.equal(get('orders',o.id).status,'return_pending_check');
});

test('adapter still rejects 203 outside the confirmed cancellation response',async()=>{
 const cancelled={status:203,error:true,message:'Đơn hàng đã hủy!'};
 for(const [path,body,payload,httpStatus] of [
  ['/v2/order/UpdateOrder',{TYPE:4},{...cancelled,message:'Không thể hủy đơn hàng'},200],
  ['/v2/order/UpdateOrder',{TYPE:4},cancelled,403],
  ['/v2/order/UpdateOrder',{TYPE:2},cancelled,200],
  ['/v2/order/detail-v2',undefined,cancelled,200]
 ]){
  await assert.rejects(vtpRequest('sandbox',path,{
   body,fetcher:async()=>Response.json(payload,{status:httpStatus})
  }),error=>error.diagnostics?.carrierStatus===203);
 }
});
test('pending early callback is replayed after create response supplies tracking',async()=>{const o=newOrder(),s=await dispatchShipment(owner,o.id,body(o),async()=>{receiveVtpWebhook(account.id,{},event({tracking:'early-'+fixtureTracking(o),reference:o.code},200));return {ORDER_NUMBER:'early-'+fixtureTracking(o)};});assert.equal(s.status,'in_transit');assert.equal(get('orders',o.id).status,'fulfilling');});
test('HTTP adapter rejects cross-host endpoints, business errors and ambiguous gateway results',async()=>{await assert.rejects(vtpRequest('evil','/v2/user/Login'),/không hợp lệ/);await assert.rejects(vtpRequest('production','/v2/user/Login',{fetcher:async()=>new Response(JSON.stringify({status:400,error:true,message:'Bad login'}),{status:200})}),/Bad login/);await assert.rejects(vtpRequest('production','/v2/user/Login',{fetcher:async()=>new Response('not json',{status:502})}),e=>e.unknown===true);assert.equal(providerDate('09/10/2026 15:00:00'),'2026-10-09T08:00:00.000Z');});
test('late authenticated webhook recovers an ambiguous request using the scoped reference',async()=>{const o=newOrder();await assert.rejects(dispatchShipment(owner,o.id,body(o),async()=>{throw Object.assign(Error('Timeout'),{unknown:true});}));const s=all('shipments').find(s=>s.orderId===o.id);receiveVtpWebhook(account.id,{},event({...s,tracking:'recovered-'+fixtureTracking(o)},105));assert.equal(get('shipments',s.id).tracking,'recovered-'+fixtureTracking(o));assert.equal(get('shipments',s.id).status,'in_transit');assert.equal(db.prepare('SELECT state FROM shipping_requests WHERE id=?').get(s.requestId).state,'accepted');});
test('account login exchanges a partner token for the owner token and never stores passwords',async()=>{let step=0;const a=await shippingRoute('/api/shipping/accounts','POST',{name:'Shop token QA',username:'partner-qa',password:'secret-partner',ownerUsername:'shop-qa',ownerPassword:'secret-shop'},owner,async(env,path,options)=>{step++;if(path.endsWith('/Login'))return {token:'short-token'};if(path.endsWith('/ownerconnect')){assert.equal(options.token,'short-token');assert.equal(options.body.USERNAME,'shop-qa');return {token:'long-token'};}return [];});assert.equal(step,3);assert.equal(secret('carrier:'+a.id).token,'long-token');assert.ok(!JSON.stringify(secret('carrier:'+a.id)).includes('secret-shop'));});
test('official COD types and return status mapping prevent unintended collection',async()=>{const o=newOrder();assert.equal(mappedStatus(502),'returning');assert.equal(mappedStatus(515),'returning');assert.equal(mappedStatus(550),'in_transit');const s=await dispatchShipment(owner,o.id,body(o),async()=>({ORDER_NUMBER:'print-'+fixtureTracking(o)}));const r=await shippingRoute('/api/shipping/shipments/'+s.id+'/label','POST',{},owner,async(env,path,options)=>{assert.equal(path,'/v2/order/printing-code');assert.deepEqual(options.body.ORDER_ARRAY,[s.tracking]);assert.equal(options.fullResponse,true);return {message:'abcdefghijklmnopqrstuvwxyz123456='};});assert.equal(new URL(r.url).hostname,'dev-release-print.viettelpost.vn');});

test('editing connection preserves defaults and retained API token without re-exchanging it',async()=>{
 const created=await shippingRoute('/api/shipping/accounts','POST',{name:'Retain settings QA',authMode:'website-token',token:'website-source'},owner,async(env,path)=>path.endsWith('/LoginVTP')?{token:'retained-api-token'}:[]);
 const before=put('shipping_accounts',{...created,isDefault:true,defaultService:'VMCH',sender:{name:'Kho QA',phone:'0900000001',address:'Hà Nội',inventoryId:'42'}});
 const updated=await shippingRoute('/api/shipping/accounts','POST',{id:before.id,version:before.version,name:before.name,authMode:'website-token',token:''},owner,async(env,path,options)=>{assert.equal(path,'/v2/user/listInventory');assert.equal(options.token,'retained-api-token');return [];});
 assert.equal(updated.isDefault,true);assert.equal(updated.defaultService,'VMCH');assert.deepEqual(updated.sender,before.sender);assert.equal(updated.authMethod,'LoginVTP');
});

test('POS-routed orders cannot create a direct carrier shipment',async()=>{const o=newOrder();put('orders',{...o,fulfillmentTarget:'pos:other'});let calls=0;await assert.rejects(dispatchShipment(owner,o.id,body(o),async()=>{calls++;}),{status:409});assert.equal(calls,0);});

test('concurrent orders with the same carrier reference send only one create request',async()=>{
 const a=await shippingRoute('/api/shipping/accounts','POST',{name:'Reference QA',token:'fixture-only',environment:'sandbox',sender:{name:'Kho QA',phone:'0901234568',address:'19 Duy Tân, Hà Nội',inventoryId:'42'}},owner,request);
 const first=newOrder(),second=put('orders',{...newOrder(),code:first.code});
 let quoted=0,creates=0,release;
 const ready=new Promise(resolve=>{release=resolve;});
 const mock=async(_env,path)=>{
  if(path==='/v2/order/getPriceAllNlp'){
   if(++quoted===2)release();
   await ready;
   return quoteFixture;
  }
  assert.equal(path,'/v2/order/createOrder');
  creates++;
  return {ORDER_NUMBER:'PKE-REFERENCE-QA',MONEY_TOTAL:20000};
 };
 const results=await Promise.allSettled([first,second].map(o=>dispatchActual(owner,o.id,{
  accountId:a.id,version:o.version,service:'VCN',weight:500,payment:3,cod:o.total,declaredValue:o.subtotal
 },mock)));
 assert.equal(creates,1);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.match(results.find(r=>r.status==='rejected').reason.message,/Mã tham chiếu/);
});

test('coded quotes use the carrier service list and calculate the selected service separately',async()=>{
 const input={accountId:account.id,receiverAddress:'12 Nguyễn Trãi, Bến Thành, TP HCM',weight:500,service:'VCN',additionalServices:'GTT'};
 const calls=[];
 const mock=async (_env,path,{body})=>{
  calls.push(path);
  if(path.endsWith('/getPriceAllNlp'))return {...quoteFixture,RESULT:{rows:quoteFixture.RESULT}};
  assert.equal(body.SENDER_WARD,3);
  assert.equal(body.RECEIVER_WARD,6);
  if(path.endsWith('/getPriceAll'))return {data:{RESULT:{rows:quoteFixture.RESULT}}};
  assert.equal(path,'/v2/order/getPrice');
  assert.equal(body.NATIONAL_TYPE,1);
  assert.equal(body.ORDER_SERVICE,'VCN');
  assert.equal(body.ORDER_SERVICE_ADD,'GTT');
  return {MONEY_TOTAL:30900};
 };
 assert.deepEqual(await shippingRoute('/api/shipping/quote','POST',input,owner,mock),quoteFixture.RESULT);
 assert.deepEqual(await shippingRoute('/api/shipping/quote','POST',{...input,exact:true},owner,mock),{fee:30900});
 assert.deepEqual(calls,[
  '/v2/order/getPriceAllNlp','/v2/order/getPriceAll',
  '/v2/order/getPriceAllNlp','/v2/order/getPriceAll','/v2/order/getPrice'
 ]);
});

test('sandbox quote falls through an empty or omitted NLP list and prices the selected service',async()=>{
 assert.equal(account.environment,'sandbox');
 const input={accountId:account.id,receiverAddress:'12 Nguyễn Trãi, Phường Bến Thành, Quận 1, TP HCM',weight:300,length:10,width:10,height:10};
 const calls=[];
 const rows=[{MA_DV_CHINH:'VCN',GIA_CUOC:24000},{MA_DV_CHINH:'STK',GIA_CUOC:20000}];
 const mock=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async(url,request)=>{
  calls.push(new URL(url).pathname);
  const body=JSON.parse(request.body);
  assert.equal(body.PRODUCT_WEIGHT,300);
  if(path.endsWith('/getPriceAllNlp')){
   const data={SENDER_ADDRESS:quoteFixture.SENDER_ADDRESS,RECEIVER_ADDRESS:{PROVINCE_ID:'4',DISTRICT_ID:'5',WARDS_ID:'6'}};
   return Response.json({data:calls.length===1?{...data,RESULT:[]}:data});
  }
  assert.equal(body.SENDER_WARD,3);
  assert.equal(body.RECEIVER_WARD,6);
  assert.equal(body.PRODUCT_LENGTH,10);
  if(path.endsWith('/getPriceAll'))return Response.json({status:200,data:rows});
  assert.equal(body.NATIONAL_TYPE,1);
  assert.equal(body.ORDER_SERVICE,'STK');
  assert.equal(body.ORDER_SERVICE_ADD,'GTT');
  return Response.json({RESULT:{MONEY_TOTAL:'30900'}});
 }});
 const services=await shippingRoute('/api/shipping/quote','POST',input,owner,mock);
 assert.deepEqual(services,rows);
 assert.deepEqual(await shippingRoute('/api/shipping/quote','POST',{...input,exact:true,service:services[1].MA_DV_CHINH,additionalServices:'GTT'},owner,mock),{fee:30900});
 assert.deepEqual(calls,[
  '/v2/order/getPriceAllNlp','/v2/order/getPriceAll',
  '/v2/order/getPriceAllNlp','/v2/order/getPriceAll','/v2/order/getPrice'
 ]);
});

test('an empty sandbox district catalog supports v3 confirmation, pricing and a linked shipment',async()=>{
 const a=await shippingRoute('/api/shipping/accounts','POST',{
  name:'Two-level QA',token:'fixture-only',environment:'sandbox',
  sender:{name:'Kho QA',phone:'0901234568',address:'19 Duy Tân, Hà Nội',inventoryId:'42'}
 },owner,request);
 const order=newOrder(),target='vtp:'+a.id,tracking='VTP-TWO-LEVEL-QA';
 const provinceId='79',wardId='26734',street='12 Nguyễn Trãi';
 const province='Thành phố Hồ Chí Minh',ward='Phường Bến Thành';
 const receiverAddress=[street,ward,province].join(', ');
 const rows=quoteFixture.RESULT,calls=[];
 const vtp=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async(href,request)=>{
  const url=new URL(href);
  assert.equal(url.host,'partnerdev.viettelpost.vn');
  calls.push(url.pathname);
  switch(url.pathname){
   case '/v2/categories/listDistrict':
    assert.equal(url.searchParams.get('provinceId'),provinceId);
    return Response.json({status:200,data:{RESULT:{rows:[]}}});
   case '/v3/categories/listProvinceNew':
    return Response.json({status:200,data:[{PROVINCE_ID:provinceId,WPROVINCE_NAME:province}]});
   case '/v3/categories/listWardsNew':
    assert.equal(url.searchParams.get('provinceId'),provinceId);
    return Response.json({status:200,data:{wards:[{PROVINCE_ID:provinceId,WARD_ID:wardId,WARD_NAME:ward}]}});
   case '/v2/order/getPriceAllNlp':
    assert.equal(JSON.parse(request.body).RECEIVER_ADDRESS,receiverAddress);
    return Response.json({status:200,data:{SENDER_ADDRESS:quoteFixture.SENDER_ADDRESS,
     RECEIVER_ADDRESS:{PROVINCE_ID:provinceId,DISTRICT_ID:'0',WARDS_ID:wardId},RESULT:{rows}}});
   case '/v2/order/createOrder': {
    const payload=JSON.parse(request.body);
    assert.equal(payload.ORDER_NUMBER,order.code);
    assert.equal(payload.ORDER_SERVICE,rows[0].MA_DV_CHINH);
    assert.equal(payload.RECEIVER_PROVINCE,Number(provinceId));
    assert.equal(payload.RECEIVER_DISTRICT,null);
    assert.equal(payload.RECEIVER_WARD,Number(wardId));
    assert.equal(payload.RECEIVER_ADDRESS,receiverAddress);
    return Response.json({status:200,data:{ORDER_NUMBER:tracking,MONEY_TOTAL:rows[0].GIA_CUOC}});
   }
   default: assert.fail('Unexpected Viettel Post endpoint '+url.pathname);
  }
 }});
 const deps={vtp};
 const fallback=await addressCatalog({target,format:'old',level:'district',provinceId,allowTwoLevelFallback:true},deps);
 assert.equal(fallback.format,'new');
 assert.equal(fallback.rows[0].id,provinceId);
 assert.match(fallback.notice,/listDistrict .*rows 0 dòng/);
 const {location,proof}=await validateOrderAddress({target,format:fallback.format,provinceId,wardId,street},deps);
 assert.equal(location.fullAddress,receiverAddress);
 assert.equal(location.districtId,'');

 const input={...body(order),accountId:a.id,receiverAddress,cod:0};
 const quote=await shippingRoute('/api/shipping/quote','POST',{...input,includeAddress:true},owner,vtp);
 assert.deepEqual(quote.services,rows);
 assert.equal(quote.receiverAddress.addressType,'new');
 const shipment=await shippingRoute('/api/shipping/orders/'+order.id+'/dispatch','POST',{
  ...input,service:quote.services[0].MA_DV_CHINH,addressProof:proof,requireAddressValidation:true
 },owner,vtp);
 assert.equal(shipment.orderId,order.id);
 assert.equal(shipment.tracking,tracking);
 assert.equal(shipment.status,'pickup_pending');
 const linked=get('orders',order.id);
 assert.equal(linked.shipmentId,shipment.id);
 assert.equal(linked.shippingState,'pickup_pending');
 assert.deepEqual(linked.addressLocation,location);
 assert.equal(db.prepare('SELECT state FROM shipping_requests WHERE id=?').get(shipment.requestId).state,'accepted');
 assert.equal(calls.filter(path=>path==='/v2/order/createOrder').length,1);
 assert.ok(!calls.includes('/v2/order/getPriceAll'));
});

test('dispatch uses the confirmed v3 ward when NLP differs within the province and rejects a different province',async()=>{
 const original='1 Đường Lê Lợi, PHƯỜNG BẾN NGHÉ, QUẬN 1, Hồ Chí Minh';
 const order=newOrder(original),target='vtp:'+account.id;
 const province={PROVINCE_ID:79,PROVINCE_NAME:'Thành phố Hồ Chí Minh'};
 const ward={PROVINCE_ID:'79',WARDS_ID:26734,WARDS_NAME:'Phường Sài Gòn'};
 const {location,proof}=await validateOrderAddress({
  target,format:'new',provinceId:'79',wardId:'26734',street:'1 Đường Lê Lợi'
 },{vtp:async(_env,path)=>path.endsWith('/listProvinceNew')?[province]:[ward]});
 const receiverAddress='1 Đường Lê Lợi, Phường Sài Gòn, Thành phố Hồ Chí Minh';
 const input={...body(order),receiverAddress,addressProof:proof,requireAddressValidation:true,cod:0};
 const tracking=fixtureTracking(order),calls=[];
 const nlpWard={...province,DISTRICT_ID:760,WARDS_ID:26740,WARDS_NAME:'Phường Bến Nghé'};
 let parsed={...nlpWard,PROVINCE_ID:'48',PROVINCE_NAME:'Đà Nẵng\nBearer mock-sensitive-value'};
 const mock=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async(_href,request)=>{
  assert.equal(env,'sandbox');
  calls.push(path);
  const payload=JSON.parse(request.body);
  assert.equal(payload.RECEIVER_ADDRESS,receiverAddress);
  if(path.endsWith('/getPriceAllNlp'))return Response.json({...quoteFixture,RECEIVER_ADDRESS:parsed});
  assert.equal(path,'/v2/order/createOrder');
  assert.equal(payload.RECEIVER_PROVINCE,79);
  assert.equal(payload.RECEIVER_DISTRICT,null);
  assert.equal(payload.RECEIVER_WARD,26734);
  return Response.json({status:200,data:{ORDER_NUMBER:tracking,MONEY_TOTAL:20000}});
 }});
 const dispatch=overrides=>shippingRoute('/api/shipping/orders/'+order.id+'/dispatch','POST',{...input,...overrides},owner,mock);
 await assert.rejects(dispatch({addressProof:''}),/Chọn và xác nhận/);
 await assert.rejects(dispatch({receiverAddress:original}),/Địa chỉ đã thay đổi/);
 assert.deepEqual(calls,[]);
 await assert.rejects(dispatch(),error=>{
  assert.equal(error.status,400);
  assert.match(error.message,/Hãng nhận diện tỉnh\/thành 48 Đà Nẵng.*phường\/xã 26740 Phường Bến Nghé/);
  assert.match(error.message,/Đã xác nhận tỉnh\/thành 79 Thành phố Hồ Chí Minh, phường\/xã 26734 Phường Sài Gòn/);
  assert.doesNotMatch(error.message,/mock-sensitive-value|\n/);
  return true;
 });
 assert.deepEqual(calls,['/v2/order/getPriceAllNlp']);
 assert.equal(get('orders',order.id).address,original);
 assert.equal(db.prepare('SELECT state FROM shipping_requests WHERE order_id=?').get(order.id),undefined);
 parsed={...nlpWard,PROVINCE_ID:'79'};
 const shipment=await dispatch();
 assert.equal(shipment.tracking,tracking);
 assert.equal(shipment.status,'pickup_pending');
 const linked=get('orders',order.id);
 assert.equal(linked.shipmentId,shipment.id);
 assert.equal(linked.address,receiverAddress);
 assert.deepEqual(linked.addressLocation,location);
 assert.deepEqual([shipment.receiver.provinceId,shipment.receiver.districtId,shipment.receiver.wardId],[79,null,26734]);
 assert.deepEqual(calls,['/v2/order/getPriceAllNlp','/v2/order/getPriceAllNlp','/v2/order/createOrder']);
});

test('Production dispatch records verified v2 province, district and ward in the order and shipment',async()=>{
 const a=await shippingRoute('/api/shipping/accounts','POST',{
  name:'Legacy area QA',environment:'production',token:'fixture-only',
  sender:{name:'Kho QA',phone:'0901234568',address:'19 Duy Tân, Hà Nội',inventoryId:'42'}
 },owner,request);
 const order=newOrder(),target='vtp:'+a.id;
 const rows={
  listProvince:[{PROVINCE_ID:1,PROVINCE_NAME:'Hà Nội'}],
  listDistrict:[{PROVINCE_ID:1,DISTRICT_ID:7,DISTRICT_NAME:'Quận Đống Đa'}],
  listWards:[{PROVINCE_ID:1,DISTRICT_ID:7,WARDS_ID:71,WARDS_NAME:'Phường Kim Liên'}]
 };
 const {location,proof}=await validateOrderAddress({target,format:'old',street:'12 phố Huế',provinceId:'1',districtId:'7',wardId:'71'},
  {vtp:async(_env,path)=>rows[path.split('/').at(-1)]});
 const shipment=await shippingRoute('/api/shipping/orders/'+order.id+'/dispatch','POST',{
  ...body(order),accountId:a.id,cod:0,receiverAddress:location.fullAddress,addressProof:proof,requireAddressValidation:true
 },owner,async(env,path,{body:payload})=>{
  assert.equal(env,'production');
  if(path==='/v2/order/getPriceAllNlp')return {...quoteFixture,RECEIVER_ADDRESS:{PROVINCE_ID:1,WARD_ID:81}};
  assert.equal(path,'/v2/order/createOrder');
  assert.deepEqual([payload.RECEIVER_PROVINCE,payload.RECEIVER_DISTRICT,payload.RECEIVER_WARD],[1,7,71]);
  return {ORDER_NUMBER:fixtureTracking(order),MONEY_TOTAL:20000};
 });
 assert.deepEqual(get('orders',order.id).addressLocation,location);
 assert.deepEqual([shipment.receiver.provinceId,shipment.receiver.districtId,shipment.receiver.wardId],[1,7,71]);
});

test('partial bank transfers and cash settlement cannot dispatch a transfer order',async()=>{
 const draft=draftOrder(),stop=()=>assert.fail('Carrier must not be called');
 const part=orderAction(owner,draft.id,{action:'pay',amount:100000,method:'bank',reference:'QA-PARTIAL'});
 await assert.rejects(dispatchActual(owner,part.id,body(part),stop),/Ghi nhận đủ tiền chuyển khoản/);
 const cash=orderAction(owner,part.id,{action:'pay',amount:100000,method:'cash',reference:'QA-CASH'});
 assert.equal(cash.paymentStatus,'paid');
 await assert.rejects(dispatchActual(owner,cash.id,body(cash),stop),/Ghi nhận đủ tiền chuyển khoản/);
});

test('early verified callback recovers the tracking code if the create response times out',async()=>{
 const order=newOrder();
 const shipment=await dispatchShipment(owner,order.id,body(order),async()=>{
  receiveVtpWebhook(account.id,{},event({tracking:'CALLBACK-QA',reference:order.code},200));
  throw Object.assign(Error('Timeout'),{unknown:true});
 });
 assert.equal(shipment.tracking,'CALLBACK-QA');
 assert.equal(shipment.status,'in_transit');
 assert.equal(get('orders',order.id).shipmentId,shipment.id);
 assert.equal(db.prepare('SELECT state FROM shipping_requests WHERE id=?').get(shipment.requestId).state,'accepted');
 await assert.rejects(dispatchShipment(owner,order.id,body(get('orders',order.id)),()=>assert.fail('Must not create again')),/không thể tạo vận đơn/);
});
