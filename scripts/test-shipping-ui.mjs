import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';import {spawn,execFileSync} from 'node:child_process';import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';import {join,resolve} from 'node:path';import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_PATH || 'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');mkdirSync('test-data',{recursive:true});mkdirSync('test-results',{recursive:true});const output=process.env.SHIPPING_TEST_OUTPUT||'test-results';mkdirSync(output,{recursive:true});const dir=mkdtempSync(join(resolve('test-data'),'shipping-ui-')),mock=join(dir,'mock.mjs'),base='http://127.0.0.1:4434';
writeFileSync(mock,`const real=globalThis.fetch;globalThis.fetch=async(url,opts)=>{if(String(url).startsWith('https://partner.viettelpost.vn/')||String(url).startsWith('https://partnerdev.viettelpost.vn/')){let data;if(String(url).endsWith('/user/listInventory'))data=[{groupaddressId:42,name:'Kho thử nghiệm',phone:'0901234568',address:'19 Duy Tân, Cầu Giấy, Hà Nội'}];else if(String(url).includes('/detail-v2?'))data={ORDER_NUMBER:new URL(url).searchParams.get('o'),GROUPADDRESS_ID:42,RECEIVER_FULLNAME:'Khách lịch sử QA',RECEIVER_PHONE:'0901234567',RECEIVER_ADDRESS:'Địa chỉ cũ QA',PRODUCT_NAME:'Sản phẩm lịch sử QA',PRODUCT_QUANTITY:2,MONEY_COLLECTION:330000,MONEY_TOTAL:25000,ORDER_STATUS:400,ORDER_SYSTEMDATE:'08/10/2026 16:05:19',ORDER_STATUSDATE:'09/10/2026 03:04:11'};else if(String(url).endsWith('/getPriceAllNlp'))data=[{MA_DV_CHINH:'VCN',TEN_DICHVU:'Chuyển phát nhanh',GIA_CUOC:30000,IS_DEFAULT:true},{MA_DV_CHINH:'VHT',TEN_DICHVU:'Chuyển phát hỏa tốc',GIA_CUOC:200000},{MA_DV_CHINH:'STK',TEN_DICHVU:'Chuyển phát tiết kiệm',GIA_CUOC:20000}];else if(String(url).endsWith('/getPriceAll'))data=[{MA_DV_CHINH:'VCN',GIA_CUOC:30000},{MA_DV_CHINH:'STK',GIA_CUOC:20000}];else if(String(url).endsWith('/getPrice'))data={MONEY_TOTAL:30900};else if(String(url).endsWith('/listProvinceNew')||String(url).endsWith('/listProvince'))data=[{PROVINCE_ID:2,PROVINCE_NAME:'Hồ Chí Minh'}];else if(String(url).includes('/listDistrict?'))data=[{PROVINCE_ID:2,DISTRICT_ID:1,DISTRICT_NAME:'Quận 1'}];else if(String(url).includes('/listWards?'))data=[{PROVINCE_ID:2,DISTRICT_ID:1,WARDS_ID:3,WARDS_NAME:'Phường Bến Thành'}];else if(String(url).includes('/listWardsNew?'))data=[];else if(String(url).endsWith('/createOrder')){const order=JSON.parse(opts.body);if(!order.CHECK_UNIQUE||order.MONEY_COLLECTION!==0)throw Error('Unexpected create payload');data={ORDER_NUMBER:'VTP-UI-0001',MONEY_TOTAL:30000};}else throw Error('Unmocked carrier endpoint '+url);return new Response(JSON.stringify(String(url).endsWith('/getPriceAllNlp')?{SENDER_ADDRESS:{PROVINCE_ID:1,DISTRICT_ID:2,WARD_ID:3},RECEIVER_ADDRESS:{PROVINCE_ID:2,DISTRICT_ID:1,WARD_ID:3,ADDRESS:'P. Bến Thành - TP. Hồ Chí Minh'},RESULT:data}:{status:200,error:false,message:'OK',data}),{status:200});}return real(url,opts);};`);
const server=spawn(process.execPath,['--import',pathToFileURL(mock).href,'server/index.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'4434',DATA_DIR:dir,PLAN_REMOTE_CATALOG:'0'},stdio:'pipe',windowsHide:true});let browser,page;server.stderr.on('data',b=>console.error(String(b)));
try{
 let healthy=false;
 for(let i=0;i<100&&server.exitCode===null;i++){
  try{healthy=(await fetch(base+'/api/health')).ok;if(healthy)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.ok(healthy,'Local shipping fixture did not start.');
 browser=await chromium.launch({executablePath:process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1100}});const owner=await (await context.request.post(base+'/api/setup',{data:{email:'shipping-ui@qa.test',name:'Vận chuyển QA',password:'ShippingQA2026!',demo:true}})).json();page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/#settings');
 await page.getByRole('button',{name:'Đơn vị vận chuyển',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'Pancake POS',exact:true}).count(),0);
 assert.equal((await context.request.get(base+'/api/pos/accounts')).status(),404);
await page.getByRole('button',{name:'Kết nối Viettel Post',exact:true}).click();await page.locator('#vtp-connect [name=authMode]').selectOption('shop-token');await page.locator('#vtp-connect [name=token]').fill('FAKE-QA-TOKEN');await page.locator('#vtp-connect [name=environment]').selectOption('sandbox');await page.locator('#vtp-connect [type=submit]').click();await page.locator('#vtp-sender').waitFor();await page.locator('#vtp-sender [name=inventoryId]').selectOption('42');assert.match(await page.locator('#vtp-sender [name=address]').inputValue(),/Duy Tân/);await page.locator('#vtp-sender [type=submit]').click();await page.locator('#vtp-sender').waitFor({state:'detached'});await page.getByRole('button',{name:'Webhook nhận trạng thái',exact:true}).click();const hookToken=await page.locator('[name=hookToken]').inputValue(),hookUrl=await page.locator('[name=hookUrl]').inputValue();await page.locator('[data-action=close-modal]').click();await page.locator('[data-route=orders]').first().click();const course=await(await context.request.post(base+'/api/records/products',{headers:{'X-CSRF-Token':owner.csrf},data:{name:'Gia hạn khóa học QA',sku:'COURSE-QA',price:100000,cost:0,stock:0,productType:'course'}})).json();await page.reload();await page.getByRole('button',{name:'Tạo đơn',exact:true}).click();await page.locator('#order-form [name=customerId]').selectOption('c1');await page.locator('#order-form [name=productSelector]').selectOption(course.id);await page.waitForTimeout(100);assert.equal(await page.locator('#order-form .shipping-fields').isVisible(),false);await page.locator('[form=order-form][type=submit]').click();await page.locator('#order-form').waitFor({state:'detached'});const courseState=await(await context.request.get(base+'/api/state')).json();const courseOrder=courseState.orders.find(o=>o.items.some(i=>i.productId===course.id));assert.equal(courseOrder.requiresShipping,false);assert.equal(courseState.shipments.some(s=>s.orderId===courseOrder.id),false);await page.getByRole('button',{name:'Tạo đơn',exact:true}).click();await page.locator('#order-form [name=customerId]').selectOption('c1');await page.locator('#order-form [name=productSelector]').selectOption('p1');assert.equal(await page.locator('#order-form [name=createDraft]').isChecked(),false);await page.locator('#order-form [name=address]').fill('12 Nguyễn Trãi, Phường Bến Thành, Quận 1, Hồ Chí Minh');
const addressForm=page.locator('#order-form');
await addressForm.locator('[name=phone]').fill('0901234567');
await addressForm.locator('[data-address-manual]').click();
const addressLevel=level=>addressForm.locator('[data-address-level="'+level+'"]');
await addressForm.locator('[data-address-format]').selectOption('new');
await addressLevel('province').fill('Hồ Chí Minh');
await addressForm.getByText('Danh mục thử nghiệm dùng địa chỉ ba cấp.',{exact:false}).waitFor();
assert.equal(await addressForm.locator('[data-address-format]').inputValue(),'old');
assert.equal(await addressLevel('province').inputValue(),'');
await addressLevel('province').fill('Hồ Chí Minh');
await addressLevel('district').fill('Quận 1');
await addressForm.locator('[data-address-street]').fill('12 Nguyễn Trãi');
await addressLevel('ward').fill('Phường Bến Thành');
await addressForm.locator('[data-address-confirm]').click();
await addressForm.getByText('Đã xác nhận:',{exact:false}).waitFor();
assert.equal(await addressForm.locator('[name=address]').inputValue(),'12 Nguyễn Trãi, Phường Bến Thành, Quận 1, Hồ Chí Minh');
await page.locator('#order-form [name=service] option[value=VCN]').waitFor({state:'attached'});
assert.equal(await page.locator('#order-form [name=cod]').inputValue(),'0');
await page.locator('#order-form [name=service]').selectOption('VCN');
await page.getByRole('button',{name:'Kiểm tra cước dịch vụ đã chọn',exact:true}).click();
await page.getByText('Cước dự kiến cho VCN', {exact:false}).waitFor();
await page.screenshot({path:output+'/shipping-order-create.png',fullPage:true});
await page.locator('[form=order-form][type=submit]').click();
await page.locator('#order-form').waitFor({state:'detached'});
const draftState=await(await context.request.get(base+'/api/state')).json();
const draft=draftState.orders.find(o=>o.status==='draft'&&o.items.some(i=>i.productId==='p1'));
assert.ok(draft);
assert.equal(draftState.shipments.filter(s=>s.orderId===draft.id).length,0);
execFileSync(process.execPath,['--input-type=module','-e',`
 const {put,get}=await import('./server/store.mjs');
 put('connections',{id:'shipping-qa-chat',name:'Chat thử nghiệm',provider:'zalo_personal',status:'connected',mode:'demo'});
 put('conversations',{id:'shipping-qa-conversation',customerId:'c1',connectionId:'shipping-qa-chat',kind:'message',lastMessage:'Đơn thử nghiệm'});
 put('orders',{...get('orders',${JSON.stringify(draft.id)}),conversationId:'shipping-qa-conversation'});
`],{env:{...process.env,DATA_DIR:dir}});
await page.reload();
await page.locator('button[data-action="order-detail"][data-id="'+draft.id+'"]').click();
await page.locator('#order-detail-editor').waitFor();
assert.equal(await page.getByRole('button',{name:'Lưu & tạo vận đơn',exact:true}).count(),0);
await page.getByRole('button',{name:'Ghi nhận đã nhận tiền',exact:true}).click();
await page.locator('#order-editor-payment [name=reference]').fill('QA-BANK-0001');
await page.locator('#order-editor-payment [type=submit]').click();
await page.getByRole('button',{name:'Lưu & tạo vận đơn',exact:true}).click();
await page.locator('#vtp-dispatch [name=service] option[value=VCN]').waitFor({state:'attached'});
await page.getByRole('button',{name:'Tạo vận đơn trên Viettel Post',exact:true}).click();
await page.getByRole('heading',{name:'Duyệt tin báo vận đơn'}).waitFor();
assert.match(await page.locator('#vtp-customer-message textarea').inputValue(),/VTP-UI-0001/);
assert.equal(await page.getByRole('button',{name:'Duyệt và gửi cho khách'}).count(),0);
const state=await (await context.request.get(base+'/api/state')).json();
const shipment=state.shipments.find(s=>s.tracking==='VTP-UI-0001');
assert.equal(shipment.status,'pickup_pending');
assert.equal(shipment.cod,0);
assert.equal(state.orders.find(o=>o.id===shipment.orderId).paymentStatus,'paid');
await page.screenshot({path:output+'/shipping-review-desktop.png'});
for(const [width,height] of [[390,844],[840,700],[1100,600]]){
 await page.setViewportSize({width,height});
 await page.waitForTimeout(230);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 assert.equal(await page.locator('#vtp-customer-message textarea').isVisible(),true);
 await page.screenshot({path:output+'/shipping-review-'+width+'.png'});
}
await page.setViewportSize({width:1440,height:1100});
await page.locator('[data-action=close-modal]').click();
const response=await context.request.post(hookUrl,{data:{TOKEN:hookToken,DATA:{ORDER_NUMBER:shipment.tracking,ORDER_REFERENCE:shipment.reference,ORDER_STATUS:501,ORDER_STATUSDATE:'09/10/2026 18:00:00',STATUS_NAME:'Phát thành công',MONEY_TOTAL:30000,EMPLOYEE_NAME:'Giao hàng QA'}}});assert.equal(response.status(),200);await page.reload();
await page.locator('button[data-action="order-detail"][data-id="'+draft.id+'"]').click();
await page.getByRole('button',{name:'Xử lý vận đơn',exact:true}).click();
await page.getByText('Phát thành công',{exact:true}).first().waitFor();
await page.screenshot({path:output+'/shipping-order-history.png',fullPage:true});
await page.locator('[data-action=close-modal]').click();
await page.locator('[data-route=settings]').first().click();await page.getByRole('button',{name:'Đơn vị vận chuyển',exact:true}).click();await page.getByRole('button',{name:'Kiểm tra đồng bộ',exact:true}).click();await page.getByText('Webhook đã nhận: 1',{exact:false}).waitFor();await page.getByText('Mở Đơn hàng → Đồng bộ vận đơn cũ',{exact:false}).waitFor();await page.locator('[data-action=close-modal]').click();assert.deepEqual(errors,[]);
console.log('Shipping UI passed: setup, quote, bank transfer, dispatch, review, webhook and viewport checks with a mocked carrier.');
}catch(error){await page?.screenshot({path:output+'/shipping-ui-failure.png',fullPage:true});throw error;}finally{await browser?.close();server.kill();}
