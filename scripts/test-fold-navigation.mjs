import {createRequire} from 'node:module';
import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_PATH || 'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const output=process.env.FOLD_TEST_OUTPUT||resolve('test-results/fold-navigation');
mkdirSync('test-data',{recursive:true});mkdirSync(output,{recursive:true});
const dir=mkdtempSync(join(resolve('test-data'),'fold-')),port=process.env.FOLD_TEST_PORT||'4481',base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:port,DATA_DIR:dir,PLAN_REMOTE_CATALOG:'0'},stdio:'pipe',windowsHide:true});let browser,serverError='';server.stderr.on('data',chunk=>{serverError+=chunk;});
try{
 let ready=false;
 for(let i=0;i<250;i++){
  if(server.exitCode!==null)break;
  try{ready=(await fetch(base+'/api/health')).ok;if(ready)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.ok(ready,'Fold fixture failed to start. '+serverError);
 const assets=JSON.parse(readFileSync('public/app.bundle.meta.json','utf8'));
 const html=await fetch(base+'/').then(response=>response.text());
 assert.ok(html.includes('/app.bundle.js?v='+assets.version));
 for(const [file,digest] of Object.entries(assets.files).filter(([file])=>file==='public/app.bundle.js'||file.startsWith('public/app-chunks/'))){
  const response=await fetch(base+file.slice('public'.length));
  assert.ok(response.ok,file);
  const hash=createHash('sha256').update((await response.text()).replace(/\r\n/g,'\n')).digest('hex');
  assert.equal(hash,digest,file);
 }
 browser=await chromium.launch({executablePath:process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const context=await browser.newContext({viewport:{width:840,height:700},isMobile:true,hasTouch:true});const page=await context.newPage();
 assert.equal((await context.request.post(base+'/api/setup',{data:{name:'Fold QA',email:'fold@example.test',password:'FoldQATest2026!',demo:true}})).status(),200);await page.clock.setFixedTime(new Date('2026-12-11T04:00:00Z'));await page.goto(base);await page.waitForSelector('.sidebar');
 execFileSync(process.execPath,['--input-type=module','-e',`const {put}=await import('./server/store.mjs');put('connections',{id:'fold-demo',name:'Fold QA',provider:'zalo_personal',mode:'demo',status:'connected'});put('customers',{id:'fold-customer',name:'Khách QA Fold',tags:[]});put('conversations',{id:'fold-conversation',customerId:'fold-customer',connectionId:'fold-demo',kind:'message',threadType:0,mode:'demo',status:'open',unread:false,tags:[],lastMessage:'Kiểm thử bố cục',lastAt:new Date().toISOString()});put('messages',{id:'fold-message',conversationId:'fold-conversation',direction:'incoming',status:'demo',text:'Kiểm thử bố cục'});put('connections',{id:'fold-comments',name:'Kênh Bình Luận QA',provider:'facebook',mode:'demo',status:'connected'});put('customers',{id:'fold-comment-author',name:'Huyền Mướp QA'});for(const [id,direction,text] of [['fold-comment','incoming','Bình luận cần trả lời'],['fold-own','outgoing','Bình luận của kênh']]){put('conversations',{id,kind:'comment',customerId:'fold-comment-author',connectionId:'fold-comments',externalCommentId:id+'-ext',status:'open',ownComment:direction==='outgoing',lastCommentDirection:direction,postUrl:'https://www.facebook.com/qa-original',postMedia:[{type:'image',url:'${base}/qa-broken-comment-image'}],lastAt:'2026-12-06T08:00:00.000Z',lastMessage:text});put('messages',{id:id+'-msg',conversationId:id,externalId:id+'-ext',direction,status:'demo',text,createdAt:'2026-12-06T08:00:00.000Z'});}put('contents',{id:'fold-search',title:'Enterogel QA',caption:'Kiểm thử tìm trên mọi ngày',channels:['fold-demo'],createdAt:'2026-11-02T12:00:00.000Z'});for(let n=1;n<=31;n++){const day=String(n).padStart(2,'0'),id='fold-scheduled-'+day;put('contents',{id,title:'Lịch QA '+day,channels:['fold-demo'],status:'scheduled'});put('publications',{id:id+'-pub',contentId:id,connectionId:'fold-demo',mode:'assisted',title:'Lịch QA '+day,status:'scheduled',scheduleAt:'2026-12-'+day+'T08:00:00.000Z'});}`],{env:{...process.env,DATA_DIR:dir},stdio:'pipe'});
 execFileSync(process.execPath,['--input-type=module','-e',`
  const {put}=await import('./server/store.mjs');
  put('products',{id:'fold-product',sku:'FOLD-SKU',name:'Sản phẩm Fold QA',price:125000,stock:8,reserved:0,active:true});
  put('orders',{id:'fold-order',code:'FOLD-ORDER',customerId:'fold-customer',salesChannel:'online',status:'draft',paymentStatus:'unpaid',total:125000,paid:0,requiresShipping:true,phone:'0900000000',address:'Địa chỉ Fold QA',items:[{productId:'fold-product',name:'Sản phẩm Fold QA',sku:'FOLD-SKU',quantity:1,price:125000}]});
 `],{env:{...process.env,DATA_DIR:dir},stdio:'pipe'});
 const cases=[];
 for(const [name,width,height]of [['phone',390,844],['fold-open',840,700],['fold-landscape',1100,600]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(300);
  assert.ok(await page.locator('.sidebar').evaluate(el=>el.getBoundingClientRect().right<=1),'drawer hidden '+name);
  assert.equal(await page.locator('.mobile-bottom').isVisible(),true);
  await page.locator('.mobile-bottom [data-action=menu]').click();await page.waitForTimeout(250);
  assert.ok(await page.locator('.sidebar').evaluate(el=>el.getBoundingClientRect().left>=-1));
  await page.locator('.sidebar [data-route=settings]').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('.sidebar [data-route=settings]').isVisible(),true);
  await page.screenshot({path:output+'/'+name+'-menu.png'});
  await page.locator('.sidebar-toggle').click();await page.waitForTimeout(250);assert.ok(await page.locator('.sidebar').evaluate(el=>el.getBoundingClientRect().right<=1));
  await page.locator('.mobile-bottom [data-action=menu]').click();await page.locator('.mobile-scrim').click({position:{x:width-20,y:100}});await page.waitForTimeout(250);assert.ok(await page.locator('.sidebar').evaluate(el=>el.getBoundingClientRect().right<=1));
  await page.locator('.mobile-bottom [data-action=menu]').click();await page.locator('.sidebar [data-route=content]').click();await page.waitForTimeout(250);assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('menu-open')),false);
  await page.screenshot({path:output+'/'+name+'.png'});
  for(const route of ['dashboard','content','calendar','media','handoffs','campaigns','comments','inbox','phacdo','products','orders','shipping','automation','reports','settings']){
   await page.goto(base+'/#'+route);await page.waitForSelector('#page[data-page='+route+']');await page.locator('.route-skeleton').waitFor({state:'hidden'});await page.waitForTimeout(200);
   assert.equal(await page.locator('.sidebar .nav-item[aria-current=page]').getAttribute('data-route'),route,'active navigation '+route+' '+name);
   await page.waitForFunction(()=>document.querySelector('#page')?.innerText.trim()||document.querySelector('#page iframe'));assert.ok((await page.locator('#page').innerText()).trim()||await page.locator('#page iframe').count(),'empty '+route+' '+name);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'body overflow '+route+' '+name);
   if(route==='comments'||route==='calendar'){
    assert.equal(await page.locator('#global-search').isVisible(),true,'mobile search '+route);
    assert.equal(await page.locator('.topbar [data-action=notifications]').isVisible(),true,'mobile notifications '+route);
   }
   if(route==='orders'||route==='products')await checkCommerceTable(page,route,name);
   if(route==='comments')await checkComments(page,{width,height,compact:true,name});
   if(route==='settings')await checkMuseSettings(page,name);
   if(route==='calendar')assert.equal(await page.locator('[data-event-key^="post:fold-scheduled-"]').count(),31,'scheduled December posts');
   if(route==='inbox'){
    await checkChatTime(page,name);
    await page.locator('.chat-toolbar summary').click();
    await page.locator('[data-chat="channel-status"]').click();
    await page.waitForSelector('#chat-channel-status');
    await page.waitForFunction(()=>document.querySelector('#chat-channel-status')?.textContent.includes('Chưa có kênh'));
    await page.screenshot({path:output+'/'+name+'-channel-status.png'});
    await page.keyboard.press('Escape');
    await page.locator('.conversation-item').first().click();await page.locator('#reply-form').waitFor();
    const list=await page.locator('.conversation-list').boundingBox(),chat=await page.locator('.chat').boundingBox(),compose=await page.locator('.chat-compose').boundingBox(),bottom=await page.locator('.mobile-bottom').boundingBox();
    assert.equal(await page.locator('.conversation-list').isVisible(),false,'selected list hidden '+name);
    assert.ok(compose.y+compose.height<=bottom.y+2,'composer behind bottom navigation '+name);
    if(name==='phone'){
     await page.locator('#reply-form textarea').focus();
     await page.setViewportSize({width,height:height-220});
     await page.waitForFunction(()=>{
      const box=document.querySelector('.chat-compose')?.getBoundingClientRect();
      return box&&box.bottom<=(window.visualViewport?.height||innerHeight)+2;
     },null,{timeout:5000});
     await page.setViewportSize({width,height});
     await page.locator('#reply-form textarea').blur();
    }
   }
   await page.screenshot({path:output+'/'+name+'-'+route+'.png'});
  }
  await page.locator('#global-search').fill('Enterogel');
  await page.locator('#global-search').press('Enter');
  await page.locator('.content-card[data-id=fold-search]').waitFor();
  await page.locator('#global-search').fill('Missing Enterogel QA');
  await page.locator('#global-search').press('Enter');
  await page.getByText("Không tìm thấy nội dung chứa 'Missing Enterogel QA'",{exact:true}).waitFor();
  cases.push({name,width,height,passed:true});
 }
 const desktopContext=await browser.newContext({storageState:await context.storageState(),viewport:{width:1280,height:900}}),desktop=await desktopContext.newPage();await desktop.goto(base);await desktop.waitForSelector('.sidebar');assert.equal(await desktop.locator('.mobile-bottom').isVisible(),false);assert.ok(await desktop.locator('.sidebar').evaluate(el=>el.getBoundingClientRect().left===0));await desktop.setViewportSize({width:1024,height:900});await desktop.goto(base+'/#products');
 await desktop.waitForSelector('.product-catalog-table');
 await checkCommerceTable(desktop,'products','desktop-1024');
 await desktop.screenshot({path:output+'/desktop-1024-products.png'});
 await desktop.setViewportSize({width:1280,height:900});await desktop.goto(base+'/#orders');
 await checkCommerceTable(desktop,'orders','desktop-1280');
 await desktop.getByRole('button',{name:'Chọn đơn',exact:true}).click();
 await desktop.getByRole('button',{name:'Quét mã / dán danh sách'}).click();
 await desktop.locator('[name=codes]').fill('FOLD-ORDER');
 await desktop.locator('[data-orders-form=scan] button[type=submit]').click();
 assert.equal(await desktop.getByRole('checkbox',{name:'Chọn FOLD-ORDER',exact:true}).isChecked(),true);
 await desktop.screenshot({path:output+'/desktop-1280-orders.png'});
 for(const width of [768,1440]){
  await desktop.setViewportSize({width,height:900});await desktop.goto(base+'/#comments');await desktop.reload();
  await checkComments(desktop,{width,height:900,compact:false,name:'desktop-'+width});
  await desktop.goto(base+'/#inbox');
  await checkChatTime(desktop,'desktop-'+width);
  await desktop.screenshot({path:output+'/desktop-'+width+'-inbox.png'});
  cases.push({name:'desktop-'+width,width,height:900,passed:true});
 }
 await desktop.goto(base+'/#settings');
 await checkMuseSettings(desktop,'desktop-1440',true);
 writeFileSync(output+'/report.json',JSON.stringify({cases},null,2));console.log(JSON.stringify(cases));
}finally{await browser?.close();server.kill();}

async function checkMuseSettings(page,name,exerciseKeys=false){
 await page.getByRole('button',{name:'Kết nối AI/Muse',exact:true}).click();
 const panel=page.locator('#muse-settings');
 await panel.waitFor();
 const create=panel.getByRole('button',{name:'Tạo khóa',exact:true});
 await create.click();
 const dialog=page.getByRole('dialog',{name:'Tạo khóa Muse'});
 await dialog.waitFor();
 const scopes=dialog.locator('input[name=scopes]');
 assert.equal(await scopes.count(),15);
 assert.ok(await scopes.evaluateAll(controls=>controls.every(control=>control.checked===control.value.endsWith(':read'))));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Muse document overflow '+name);
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Muse dialog overflow '+name);
 await page.screenshot({path:output+'/'+name+'-muse-form.png'});
 if(exerciseKeys){
  await dialog.getByLabel('Tên khóa').fill('Muse QA');
  await dialog.getByRole('button',{name:'Tạo khóa Muse',exact:true}).click();
  const issued=page.getByRole('dialog',{name:'Sao chép khóa Muse'});
  await issued.waitFor();
  const value=await issued.getByLabel('Khóa API').inputValue();
  assert.ok(/^muse_v1_[\w-]{43}$/.test(value),'one-time fixture token shape');
  assert.equal((await page.request.get(base+'/api/operator/v1/health',{headers:{Authorization:'Bearer '+value}})).status(),200);
  await issued.getByRole('button',{name:'Đóng',exact:true}).last().click();
  await panel.getByRole('button',{name:'Xem nhật ký',exact:true}).click();
  await panel.getByText('GET /health',{exact:true}).waitFor();
  await panel.getByRole('button',{name:'Thu hồi',exact:true}).click();
  await page.getByRole('dialog',{name:'Thu hồi khóa Muse'}).getByRole('button',{name:'Thu hồi khóa Muse',exact:true}).click();
  await panel.getByText('Đã thu hồi',{exact:true}).waitFor();
  assert.equal((await page.request.get(base+'/api/operator/v1/health',{headers:{Authorization:'Bearer '+value}})).status(),401);
 }else await dialog.getByRole('button',{name:'Hủy',exact:true}).click();
 await page.screenshot({path:output+'/'+name+'-muse-settings.png'});
}

async function checkChatTime(page,name){
 const row=page.locator('.conversation-item[data-id=fold-conversation]');
 const stamp=row.locator('.chat-list-title time');
 await stamp.waitFor();
 assert.match(await stamp.innerText(),/\d{2}:\d{2}/);
 assert.ok(await stamp.evaluate(el=>{
  const time=el.getBoundingClientRect(),row=el.closest('.conversation-item').getBoundingClientRect();
  const list=el.closest('.conversation-list').getBoundingClientRect();
  return time.width>0&&time.right<=Math.min(row.right,list.right)+1;
 }),'conversation time clipped '+name);
}

async function checkCommerceTable(page,route,name){
 const orders=route==='orders';
 const wrap=page.locator(orders?'.orders-table-scroll':'.commerce-scroll');
 await wrap.getByText(orders?'FOLD-ORDER':'Sản phẩm Fold QA',{exact:true}).waitFor();
 const sizes=await wrap.evaluate((wrapper,stickySelector)=>{
  const sticky=wrapper.querySelector(stickySelector);
  const edge=wrapper.getBoundingClientRect().left+wrapper.clientLeft+wrapper.clientWidth;
  const before=sticky.getBoundingClientRect().right;
  wrapper.scrollLeft=wrapper.scrollWidth;
  const after=sticky.getBoundingClientRect().right;
  const overflow=document.documentElement.scrollWidth>innerWidth+2;
  wrapper.scrollLeft=0;
  return {edge,before,after,overflow};
 },orders?'tbody [data-column=status]':'tbody .commerce-sticky');
 assert.equal(sizes.overflow,false,route+' page overflow '+name);
 assert.ok(Math.abs(sizes.before-sizes.edge)<=3,route+' sticky status before scroll '+name);
 assert.ok(Math.abs(sizes.after-sizes.edge)<=3,route+' sticky status after scroll '+name);
}
async function checkComments(page,{width,height,compact,name}){
 await page.route('**/qa-broken-comment-image',route=>route.fulfill({status:404,body:''}));
 const list=page.locator('.comment-post-list'),form=page.locator('#reply-form');
 const customer=page.locator('.comment-person-card[data-id=fold-comment]'),own=page.locator('.comment-person-card[data-id=fold-own]');
 await customer.waitFor();
 const sidebar=await page.locator('.sidebar').boundingBox(),listBox=await list.boundingBox();
 assert.ok(listBox.x>=sidebar.x+sidebar.width-1,'sidebar overlaps comments '+name);
 if(compact){
  await page.locator('.mobile-bottom [data-action=menu]').click();
  await page.waitForFunction(()=>document.querySelector('.sidebar').getBoundingClientRect().left>=-1);
  assert.ok(await page.evaluate(()=>document.elementFromPoint(30,120)?.closest('.sidebar')),'drawer above comments '+name);
  await page.locator('.mobile-scrim').click({position:{x:width-20,y:100}});
  await page.waitForFunction(()=>document.querySelector('.sidebar').getBoundingClientRect().right<=1);
 }
 assert.match(await list.locator('.comment-list-footer').innerText(),/Hiển thị 1\/1/);
 assert.equal(await own.count(),0,'channel-owned comment hidden by default '+name);
 const search=await page.locator('#page-search').elementHandle();
 await page.locator('#page-search').fill('huyen muop qa');
 const clearSearch=page.getByRole('button',{name:'Xóa tìm kiếm'});
 await clearSearch.waitFor();
 await customer.waitFor();
 await clearSearch.click();
 assert.ok(await search.evaluate(input=>input===document.querySelector('#page-search')),'search field replaced '+name);
 await search.dispose();
 await page.getByRole('button',{name:'Của kênh 1',exact:true}).click();
 await own.waitFor();
 await page.getByRole('button',{name:'Tất cả 2',exact:true}).click();
 await own.waitFor();
 await page.getByRole('button',{name:'Chưa trả lời 1',exact:true}).click();
 await customer.click();
 await form.waitFor();
 await page.locator('.comment-chat-head').getByText('Facebook Page · Kênh Bình Luận QA').waitFor();
 await page.getByText('Bình luận cần trả lời',{exact:true}).last().waitFor();
 const deleteButton=page.locator('[data-message=fold-comment-msg] [data-action=delete-comment]');
 assert.ok(await deleteButton.evaluate(button=>button.closest('.comment-message-meta')&&!button.closest('.comment-message-bubble')),'delete action placement '+name);
 assert.equal(await list.isVisible(),!compact,'comment list visibility '+name);
 assert.ok(await form.locator('[type=submit]').isDisabled(),'blank comment draft '+name);
 assert.ok(await form.locator('.comment-send-locked').isVisible(),'blank send lock '+name);
 await form.locator('textarea').fill('Bản nháp QA');
 assert.ok(await form.locator('[type=submit]').isEnabled(),'typed comment draft '+name);
 const box=await form.boundingBox(),boundary=compact?(await page.locator('.mobile-bottom').boundingBox()).y:height;
 assert.ok(box.y+box.height<=boundary+2,'comment composer inside viewport '+name);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'comment detail overflow '+name);
 if(width===390){
  await form.locator('textarea').focus();
  await page.setViewportSize({width,height:height-220});
  await page.waitForFunction(()=>{
   const box=document.querySelector('#reply-form')?.getBoundingClientRect();
   return box&&box.bottom<=(window.visualViewport?.height||innerHeight)+2;
  });
  await page.setViewportSize({width,height});
  await form.locator('textarea').blur();
 }
 const disclosure=page.locator('.comment-context-disclosure');
 assert.equal(await disclosure.locator('summary').first().evaluate(summary=>summary.parentElement.open),false,'context collapsed '+name);
 await disclosure.locator('summary').first().click();
 const fallback=disclosure.locator('.comment-media-fallback');
 await fallback.waitFor();
 assert.equal(await fallback.getByRole('link').getAttribute('href'),'https://www.facebook.com/qa-original');
 assert.ok((await fallback.boundingBox()).height<=48,'compact media fallback '+name);
 assert.ok(await page.locator('.comment-feed-scroll').evaluate(feed=>feed.getBoundingClientRect().bottom<=document.querySelector('.comment-context-disclosure').getBoundingClientRect().top+1),'comments above context '+name);
 await page.screenshot({path:output+'/'+name+'-comment-detail.png'});
 if(compact){
  await page.getByRole('button',{name:'Quay lại danh sách bình luận'}).click();
  await customer.waitFor();
 }
}
