import {createRequire} from 'node:module';
import {Readable,Writable} from 'node:stream';
import {tmpdir} from 'node:os';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_PATH || 'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const output=process.env.FOLD_TEST_OUTPUT||resolve('test-results/fold-navigation');
mkdirSync(output,{recursive:true});
const dir=mkdtempSync(join(tmpdir(),'fold-navigation-')),base='http://localhost:4481';
process.env.DATA_DIR=dir;
process.env.PLAN_REMOTE_CATALOG='0';
delete process.env.SUPABASE_URL;
const {db,put,saveSecret,all}=await import('../server/store.mjs');
const {server}=await import('../server/index.mjs');
const {migrateLocal}=await import('../server/taophacdo.mjs');
const serve=server.listeners('request')[0];
globalThis.fetch=async()=>{throw Error('External HTTP is disabled in the Fold fixture.');};
let browser;

async function fixtureRequest(url,{method='GET',headers={},body}={}){
 const req=Readable.from(body?[Buffer.from(body)]:[]);
 Object.assign(req,{url,method,headers,socket:{remoteAddress:'fixture'}});
 const chunks=[],responseHeaders={};
 const res=new Writable({write(chunk,encoding,done){chunks.push(chunk);done();}});
 Object.assign(res,{
  req,statusCode:200,
  setHeader(name,value){responseHeaders[name.toLowerCase()]=String(value);},
  getHeader(name){return responseHeaders[name.toLowerCase()];},
  writeHead(status,values={}){this.statusCode=status;for(const [name,value] of Object.entries(values))this.setHeader(name,value);}
 });
 const done=new Promise((resolve,reject)=>res.once('finish',resolve).once('error',reject));
 await serve(req,res);
 await done;
 return {status:res.statusCode,headers:responseHeaders,body:Buffer.concat(chunks)};
}
async function interceptFixture(context){
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==base)return route.abort();
  // SSE is exercised by the direct integration test, which can keep the response open.
  if(url.pathname==='/api/events')return route.fulfill({status:204});
  if(url.pathname==='/qa-avatar')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#27634b"/></svg>'});
  const headers=await request.allHeaders();
  headers.host=url.host;
  delete headers['accept-encoding'];
  const response=await fixtureRequest(url.pathname+url.search,{method:request.method(),headers,body:request.postDataBuffer()});
  await route.fulfill(response);
 });
}
try{
 migrateLocal();
 assert.equal((await fixtureRequest('/api/health')).status,200);
 const assets=JSON.parse(readFileSync('public/app.bundle.meta.json','utf8'));
 const html=(await fixtureRequest('/')).body.toString();
 assert.ok(html.includes('/app.bundle.js?v='+assets.version));
 for(const [file,digest] of Object.entries(assets.files).filter(([file])=>file==='public/app.bundle.js'||file.startsWith('public/app-chunks/'))){
  const response=await fixtureRequest(file.slice('public'.length));
  assert.equal(response.status,200,file);
  const hash=createHash('sha256').update(response.body.toString().replace(/\r\n/g,'\n')).digest('hex');
  assert.equal(hash,digest,file);
 }
 browser=await chromium.launch({executablePath:process.env.BROWSER_PATH || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined),headless:true});
 const context=await browser.newContext({viewport:{width:840,height:700},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await interceptFixture(context);
 const page=await context.newPage();
 const setup=await fixtureRequest('/api/setup',{method:'POST',body:JSON.stringify({name:'Fold QA',email:'fold@example.test',password:'FoldQATest2026!',demo:true})});
 assert.equal(setup.status,200);
 const [cookie]=setup.headers['set-cookie'].split(';'),separator=cookie.indexOf('=');
 await context.addCookies([{name:cookie.slice(0,separator),value:cookie.slice(separator+1),url:base}]);
 const chatCardNow=new Date('2026-12-11T04:00:00Z');
 await page.clock.setFixedTime(chatCardNow);
 put('connections',{id:'fold-demo',name:'Fold QA',provider:'zalo_personal',mode:'demo',status:'connected'});
 put('customers',{id:'fold-customer',name:'Khách QA Fold có tên rất dài để kiểm tra cột giờ',avatar:base+'/qa-avatar',tags:[]});
 put('conversations',{id:'fold-conversation',customerId:'fold-customer',connectionId:'fold-demo',kind:'message',threadType:0,mode:'demo',status:'open',unread:true,tags:[],lastMessage:'Kiểm thử bố cục',lastAt:'2026-12-11T04:00:00.000Z'});
 put('messages',{id:'fold-message',conversationId:'fold-conversation',direction:'incoming',status:'demo',text:'Kiểm thử bố cục'});
 for(const [id,lastAt,unread] of [
  ['fold-yesterday','2026-12-10T16:59:00.000Z',true],
  ['fold-older','2026-12-09T11:05:00.000Z',false]
 ]){
  put('customers',{id:id+'-customer',name:'Khách QA tên dài để kiểm tra cột thời gian'});
  put('conversations',{id,connectionId:'fold-demo',customerId:id+'-customer',kind:'message',mode:'demo',status:'open',unread,lastAt,lastMessage:'Tin nhắn kiểm thử'});
  put('messages',{id:id+'-message',conversationId:id,direction:'incoming',status:'demo',text:'Tin nhắn kiểm thử',createdAt:lastAt});
 }
 put('connections',{id:'fold-offline',name:'Kênh QA ngoại tuyến',provider:'zalo_personal',mode:'demo',status:'disconnected'});
 put('connections',{id:'fold-error',name:'Kênh QA lỗi',provider:'zalo_personal',mode:'demo',status:'error'});
 put('customers',{id:'fold-offline-customer',name:'Khách QA lưu trữ'});
 put('conversations',{id:'fold-offline-history',customerId:'fold-offline-customer',connectionId:'fold-offline',kind:'message',status:'open',unread:true,lastMessage:'Lịch sử QA',lastAt:'2026-12-10T04:00:00.000Z'});
 put('messages',{id:'fold-offline-message',conversationId:'fold-offline-history',direction:'incoming',text:'Nội dung QA ngoại tuyến',createdAt:'2026-12-10T04:00:00.000Z'});
 for(const [id,connectionId] of [['fold-empty-online','fold-demo'],['fold-empty-offline','fold-offline']]){
  put('customers',{id:id+'-customer',name:'Khách '+id});
  put('conversations',{id,customerId:id+'-customer',connectionId,kind:'message',status:'open',lastAt:'1970-01-01T00:00:00.000Z',lastMessage:''});
 }
 put('connections',{id:'fold-comments',name:'Kênh Bình Luận QA',provider:'facebook',mode:'demo',status:'connected'});
 put('connections',{id:'fold-comments-other',name:'Kênh QA khác',provider:'facebook',mode:'demo',status:'connected'});
 put('comment_sync',{id:'fold-comments',status:'error',error:'Không đủ quyền đọc bình luận <feed>.',lastSuccessAt:'2026-12-13T20:30:00.000Z',nextRetryAt:Date.parse('2026-12-14T03:30:00.000Z')});
 put('customers',{id:'fold-comment-author',name:'Huyền Mướp QA'});
 for(const [id,direction,text] of [['fold-comment','incoming','Bình luận cần trả lời'],['fold-own','outgoing','Bình luận của kênh']]){
  put('conversations',{id,kind:'comment',customerId:'fold-comment-author',connectionId:'fold-comments',externalCommentId:id+'-ext',status:'open',unread:direction==='incoming',ownComment:direction==='outgoing',lastCommentDirection:direction,postUrl:'https://www.facebook.com/qa-original',postMedia:[{type:'image',url:base+'/qa-broken-comment-image'}],lastAt:'2026-12-06T08:00:00.000Z',lastMessage:text});
  put('messages',{id:id+'-msg',conversationId:id,externalId:id+'-ext',direction,status:'demo',text,createdAt:'2026-12-06T08:00:00.000Z'});
 }
 put('contents',{id:'fold-search',title:'Enterogel QA',caption:'Kiểm thử tìm trên mọi ngày',channels:['fold-demo'],createdAt:'2026-11-02T12:00:00.000Z'});
 for(let n=1;n<=31;n++){
  const day=String(n).padStart(2,'0'),id='fold-scheduled-'+day;
  put('contents',{id,title:'Lịch QA '+day,channels:['fold-demo'],status:'scheduled'});
  put('publications',{id:id+'-pub',contentId:id,connectionId:'fold-demo',mode:'assisted',title:'Lịch QA '+day,status:'scheduled',scheduleAt:'2026-12-'+day+'T08:00:00.000Z'});
 }
 put('products',{id:'fold-product',sku:'FOLD-SKU',name:'Sản phẩm Fold QA',price:125000,stock:8,reserved:0,active:true});
 put('orders',{id:'fold-order',code:'FOLD-ORDER',customerId:'fold-customer',salesChannel:'online',status:'draft',paymentStatus:'unpaid',total:125000,paid:0,requiresShipping:true,phone:'0900000000',address:'Địa chỉ Fold QA',items:[{productId:'fold-product',name:'Sản phẩm Fold QA',quantity:1,price:125000}]});
 for(let i=1;i<=8;i++){
  const id='fold-topic-'+i;
  put('quick_reply_topics',{id,name:'Chủ đề trả lời nhanh '+i+' '+('từ rất dài '.repeat(i)),color:'#64786c',sortOrder:i});
  put('templates',{id:'fold-template-'+i,name:'Mẫu '+i,text:'Trả lời fixture',topicId:id,sortOrder:i});
 }
 await page.goto(base);
 await page.waitForSelector('.sidebar');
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
   if(route==='settings'){
    await checkOrderStatusSetting(page,name);
    await checkMuseSettings(page,name);
   }
   if(route==='calendar')assert.equal(await page.locator('[data-event-key^="post:fold-scheduled-"]').count(),31,'scheduled December posts');
   if(route==='inbox'){
    await checkChatTime(page,name);
    await page.screenshot({path:output+'/'+name+'-chat-cards.png'});
    await checkEmptyChat(page,{name,compact:true});
    await page.locator('.chat-toolbar summary').click();
    await page.locator('[data-chat="channel-status"]').click();
    await page.waitForSelector('#chat-channel-status');
    await page.waitForFunction(()=>document.querySelector('#chat-channel-status')?.textContent.includes('Chưa có kênh'));
    await page.screenshot({path:output+'/'+name+'-channel-status.png'});
    await page.keyboard.press('Escape');
    await page.locator('[data-id=fold-conversation].conversation-item').click();await page.locator('#reply-form').waitFor();
    const compose=await page.locator('.chat-compose').boundingBox(),bottom=await page.locator('.mobile-bottom').boundingBox();
    assert.equal(await page.locator('.conversation-list').isVisible(),false,'selected list hidden '+name);
    assert.ok(compose.y+compose.height<=bottom.y+2,'composer behind bottom navigation '+name);
    await checkQuickTopics(page,name);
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
 const desktopContext=await browser.newContext({storageState:await context.storageState(),viewport:{width:1280,height:900},serviceWorkers:'block'});await interceptFixture(desktopContext);const desktop=await desktopContext.newPage();await desktop.clock.setFixedTime(chatCardNow);await desktop.goto(base);await desktop.waitForSelector('.sidebar');assert.equal(await desktop.locator('.mobile-bottom').isVisible(),false);assert.ok(await desktop.locator('.sidebar').evaluate(el=>el.getBoundingClientRect().left===0));await desktop.setViewportSize({width:1024,height:900});await desktop.goto(base+'/#products');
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
  await checkEmptyChat(desktop,{name:'desktop-'+width,compact:false});
  await desktop.locator('[data-id=fold-conversation].conversation-item').click();
  await checkQuickTopics(desktop,'desktop-'+width);
  if(width===1440)await checkChatCardStates(desktop);
  await desktop.screenshot({path:output+'/desktop-'+width+'-inbox.png'});
  cases.push({name:'desktop-'+width,width,height:900,passed:true});
 }
 await desktop.goto(base+'/#settings');
 await checkOrderStatusSetting(desktop,'desktop-1440');
 await checkMuseSettings(desktop,'desktop-1440',true);
 await checkMetaReplyWindows(page,desktop);
 await checkCommentPrivateDraft(desktop);
 await checkChatImages(page,desktop);
 writeFileSync(output+'/report.json',JSON.stringify({cases},null,2));console.log(JSON.stringify(cases));
}finally{await browser?.close();db.close();rmSync(dir,{recursive:true,force:true});}

async function checkMetaReplyWindows(touch,desktop){
 const now=Date.now(),hour=3600000,sends=[],denied='(#10) HUMAN_AGENT permission is required.';
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async (url,options)=>{
  if(url!=='https://graph.facebook.com/v25.0/fold-meta-page/messages'||options?.method!=='POST')return originalFetch(url,options);
  const body=JSON.parse(options.body);
  sends.push(body);
  return body.message.text==='Từ chối fixture'
   ? Response.json({error:{code:10,message:denied}},{status:403})
   : Response.json({message_id:'fixture-meta-'+sends.length});
 };
 try{
  put('connections',{id:'fold-meta',name:'Facebook QA',provider:'facebook',accountId:'fold-meta-page',apiVersion:'v25.0',mode:'api',status:'connected'});
  saveSecret('fold-meta',{token:'fixture-token'});
  put('connections',{id:'fold-ig',name:'Instagram QA',provider:'instagram',mode:'demo',status:'connected'});
  for(const [suffix,hours,connectionId] of [['standard',3,'fold-meta'],['extended',30,'fold-meta'],['closed',192,'fold-meta'],['missing',null,'fold-meta'],['instagram',30,'fold-ig']]){
   const id='reply-'+suffix;
   put('customers',{id:id+'-customer',name:'Khách QA '+suffix});
   put('conversations',{id,connectionId,customerId:id+'-customer',kind:'message',externalUserId:id+'-recipient',status:'open',lastAt:new Date(now).toISOString(),lastMessage:'Tin nhắn fixture',lastInboundAt:hours===null?null:new Date(now-hours*hour).toISOString()});
  }
  for(const [page,width,height,name] of [[touch,390,844,'phone'],[touch,840,700,'fold-open'],[touch,1100,600,'fold-landscape'],[desktop,1440,900,'desktop']]){
   await page.setViewportSize({width,height});
   await page.clock.setFixedTime(new Date(now));
   await page.goto(base+'/#inbox');
   await page.reload();
   const row=id=>page.locator('.conversation-item[data-id='+id+']');
   const label=id=>row(id).locator('.chat-meta-window-label');
   const banner=page.locator('.chat-meta-window');
   const field=page.locator('#reply-form textarea');
   const send=page.locator('#reply-form [type=submit]');
   const choice=page.getByLabel('Gửi bằng thẻ nhân viên hỗ trợ (HUMAN_AGENT)',{exact:true});
   const open=async (id,kind)=>{
    const back=page.locator('[data-action=back-inbox]');
    if(!await row(id).isVisible()&&await back.isVisible())await back.click();
    await row(id).click();
    await page.locator('#reply-form[data-id='+id+']').waitFor();
    if(kind)await page.locator('.chat-meta-window[data-kind='+kind+']').waitFor();
   };
   await row('reply-standard').waitFor();
   assert.equal(await label('reply-standard').count(),0);
   for(const suffix of ['extended','closed','missing','instagram'])assert.equal(await label('reply-'+suffix).innerText(),'Ngoài cửa sổ 24h');
   await open('reply-standard','standard');
   assert.match(await banner.innerText(),/Còn 21 giờ 0 phút/);
   assert.equal(await send.isEnabled(),true);
   if(name==='desktop'){
    await field.fill('Trả lời chuẩn fixture');
    await send.click();
    await page.locator('.chat-messages .bubble').getByText('Trả lời chuẩn fixture',{exact:true}).waitFor();
    assert.equal(sends[0]?.messaging_type,'RESPONSE');
    assert.equal(sends[0]?.tag,undefined);
   }
   await open('reply-extended','choice');
   assert.match(await banner.innerText(),/Đã quá cửa sổ trả lời tiêu chuẩn 24 giờ/);
   assert.equal(await choice.isChecked(),true);
   await choice.uncheck();
   assert.equal(await send.isDisabled(),true);
   await choice.check();
   assert.equal(await send.isEnabled(),true);
   await page.screenshot({path:output+'/'+name+'-meta-extended.png'});
   if(name==='desktop'){
    await field.fill('Trả lời hỗ trợ fixture');
    await send.click();
    await page.waitForFunction(()=>document.querySelector('#reply-form button[type=submit]')?.disabled===false);
    assert.equal(sends[1]?.messaging_type,'MESSAGE_TAG');
    assert.equal(sends[1]?.tag,'HUMAN_AGENT');
    await field.fill('Từ chối fixture');
    await send.click();
    await page.locator('.toast.error').getByText(denied,{exact:true}).waitFor();
    assert.equal(await field.inputValue(),'Từ chối fixture');
   }
   for(const suffix of ['closed','missing','instagram']){
    await open('reply-'+suffix,'closed');
    const noteToggle=page.locator('#reply-form [data-chat=toggle-note]');
    if(await noteToggle.getAttribute('aria-pressed')==='true')await noteToggle.click();
    assert.match(await banner.innerText(),/Ngoài cửa sổ nhắn tin của Meta/);
    assert.equal((await banner.innerText()).includes('khách nhắn cuối: chưa có'),suffix==='missing');
    const link=banner.getByRole('link',{name:'Mở Meta Business Suite'});
    assert.equal(await link.getAttribute('href'),'https://business.facebook.com/latest/inbox/');
    assert.equal(await link.getAttribute('target'),'_blank');
    assert.equal(await field.isDisabled(),true);
    assert.equal(await send.isDisabled(),true);
    assert.equal(await choice.count(),0);
    const bounds=await page.locator('#reply-form').boundingBox(),nav=await page.locator('.mobile-bottom').boundingBox();
    assert.ok(bounds.y+bounds.height<=(nav?.y??height)+2,'composer visibility '+name);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'reply window overflow '+name);
    if(suffix==='closed')await page.screenshot({path:output+'/'+name+'-meta-closed.png'});
   }
   await page.locator('#reply-form [data-chat=toggle-note]').click();
   assert.equal(await field.isEnabled(),true);
   assert.match(await send.innerText(),/Lưu ghi chú/);
   await open('fold-conversation');
   assert.equal(await banner.count(),0);
   assert.equal(await send.isEnabled(),true);
  }
  assert.equal(sends.length,3);
 }finally{globalThis.fetch=originalFetch;}
}

async function checkEmptyChat(page,{name,compact}){
 const rows=page.locator('.conversation-item[data-id^=fold-]');
 const status=page.locator('.chat-history-empty');
 const offline=page.locator('.conversation-item[data-id=fold-empty-offline]');
 const online=page.locator('.conversation-item[data-id=fold-empty-online]');
 const historyRow=page.locator('.conversation-item[data-id=fold-offline-history]');
 const unread=page.locator('.toolbar [data-action=filter][data-id=unread]');
 const total=page.locator('.toolbar [data-action=filter][data-id=all]');
 const search=page.locator('#page-search');
 const apply=page.getByRole('button',{name:'Áp dụng bộ lọc',exact:true});
 const openPicker=async()=>{
  await page.getByRole('button',{name:'Bộ lọc và sắp xếp',exact:true}).click();
  await page.locator('.chat-channel-picker summary').click();
 };
 await online.waitFor();
 assert.equal(await offline.count(),0,'default hides unsynced disconnected chat '+name);
 assert.equal(await historyRow.count(),0,'default hides disconnected history '+name);
 const baselineUnread=Number(await unread.getAttribute('data-count')),baselineTotal=Number(await total.getAttribute('data-count'));
 const checkCounts=async(extra)=>{
  assert.equal(await unread.getAttribute('data-count'),String(baselineUnread+extra),'tab unread '+name);
  assert.equal(await total.getAttribute('data-count'),String(baselineTotal+(extra?2:0)),'tab total '+name);
  const badge=page.locator((compact?'.mobile-bottom':'.sidebar')+' [data-route=inbox] .nav-badge');
  assert.equal(await badge.count()?Number(await badge.textContent()):0,baselineUnread+extra,'Chat badge '+name);
 };
 if(name==='phone'){
  await search.fill('Nội dung QA ngoại tuyến');
  await page.locator('.inbox-empty').waitFor();
  assert.equal(await total.getAttribute('data-count'),'0');
  await search.fill('');
  await online.waitFor();
 }
 await openPicker();
 const oldChannel=page.getByRole('checkbox',{name:/Kênh QA ngoại tuyến.*Mất kết nối/});
 const errorChannel=page.getByRole('checkbox',{name:/Kênh QA lỗi.*Lỗi/});
 assert.equal(await oldChannel.isChecked(),false);
 assert.equal(await errorChannel.isChecked(),false);
 assert.equal(await page.getByRole('checkbox',{name:'Tất cả kênh đang hoạt động'}).isChecked(),true);
 if(compact)await oldChannel.check();
 else{await oldChannel.focus();await page.keyboard.press('Space');}
 assert.equal(await oldChannel.isChecked(),true);
 assert.ok(await page.locator('.chat-channel-picker > div').evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1));
 await page.screenshot({path:output+'/'+name+'-inbox-channel-picker.png'});
 await apply.click();
 await offline.waitFor();
 await historyRow.waitFor();
 await checkCounts(1);
 assert.equal(await rows.first().getAttribute('data-id'),'fold-conversation');
 const ids=await rows.evaluateAll(items=>items.map(item=>item.dataset.id));
 assert.ok(ids.indexOf('fold-offline-history')<ids.indexOf('fold-empty-offline'));
 if(name==='phone'){
  await search.fill('Nội dung QA ngoại tuyến');
  await online.waitFor({state:'hidden'});
  await historyRow.waitFor();
  assert.equal(await total.getAttribute('data-count'),'1');
  await search.fill('');
  await online.waitFor();
  await page.reload();
  await historyRow.waitFor();
  assert.ok(await page.evaluate(()=>Object.entries(localStorage).some(([key,value])=>key.startsWith('chat-filters:')&&JSON.parse(value).connectionIds?.includes('fold-offline'))));
  await checkCounts(1);
 }
 for(const row of [offline,online]){
  assert.equal(await row.locator('.grow > p').textContent(),'Chưa đồng bộ tin nhắn');
  assert.equal(await row.locator('time').count(),0);
 }
 const history='**/api/chat/conversations/fold-empty-offline/live?*';
 let release;
 const paused=new Promise(resolve=>{release=resolve;});
 const intercept=async route=>{await paused;await route.fallback();};
 await page.route(history,intercept);
 try{
  await offline.click();
  await page.getByText('Đang tải tin nhắn…',{exact:true}).waitFor();
  assert.equal(await status.count(),0);
 }finally{release();await page.unroute(history,intercept);}
 await status.getByText('Chưa có tin nhắn đã đồng bộ cho hội thoại này.',{exact:true}).waitFor();
 await status.getByText('Kênh Kênh QA ngoại tuyến đang ngắt kết nối — kết nối lại để đồng bộ lịch sử.',{exact:true}).waitFor();
 assert.ok(await page.locator('.chat-compose').isVisible());
 assert.ok(await status.evaluate(el=>el.getBoundingClientRect().width<=el.parentElement.clientWidth));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'empty chat overflow '+name);
 await page.screenshot({path:output+'/'+name+'-inbox-empty.png'});
 const back=async()=>{if(compact)await page.locator('[data-action=back-inbox]').click();};
 await back();
 await online.click();
 await status.getByText('Hội thoại chưa có tin nhắn nào được đồng bộ.',{exact:true}).waitFor();
 await back();
 await openPicker();
 assert.equal(await oldChannel.isChecked(),true);
 await oldChannel.uncheck();
 await apply.click();
 await offline.waitFor({state:'hidden'});
 assert.equal(await historyRow.count(),0);
 await checkCounts(0);
 if(name==='phone'){
  await page.goto(base+'/?conversation=fold-offline-history&message=fold-offline-message#inbox');
  await page.locator('#reply-form[data-id=fold-offline-history]').waitFor();
  await page.locator('.chat-messages [data-message=fold-offline-message]').waitFor();
  await back();
  assert.equal(await historyRow.count(),0);
 }
 await page.locator('.conversation-item[data-id=fold-conversation]').click();
 await page.locator('.chat-messages').getByText('Kiểm thử bố cục',{exact:true}).waitFor();
 assert.equal(await status.count(),0);
 await back();
}

async function checkOrderStatusSetting(page,name){
 await page.getByRole('button',{name:'Không gian',exact:true}).click();
 const toggle=page.getByRole('switch',{name:'Tự gửi tin theo trạng thái đơn'});
 await toggle.waitFor();
 assert.equal(await toggle.getAttribute('aria-checked'),'true');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Order status settings overflow '+name);
 assert.ok((await toggle.boundingBox()).height>=40,'Switch touch target '+name);
 await toggle.press('Space');
 await page.waitForFunction(()=>document.querySelector('.order-status-switch')?.getAttribute('aria-checked')==='false');
 await page.screenshot({path:output+'/'+name+'-order-status-setting.png'});
 await page.reload();
 await page.getByRole('button',{name:'Không gian',exact:true}).click();
 assert.equal(await toggle.getAttribute('aria-checked'),'false');
 await toggle.click();
 await page.waitForFunction(()=>document.querySelector('.order-status-switch')?.getAttribute('aria-checked')==='true');
}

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
  assert.equal((await fixtureRequest('/api/operator/v1/health',{headers:{authorization:'Bearer '+value}})).status,200);
  await issued.getByRole('button',{name:'Đóng',exact:true}).last().click();
  await panel.getByRole('button',{name:'Xem nhật ký',exact:true}).click();
  await panel.getByText('GET /health',{exact:true}).waitFor();
  await panel.getByRole('button',{name:'Thu hồi',exact:true}).click();
  await page.getByRole('dialog',{name:'Thu hồi khóa Muse'}).getByRole('button',{name:'Thu hồi khóa Muse',exact:true}).click();
  await panel.getByText('Đã thu hồi',{exact:true}).waitFor();
  assert.equal((await fixtureRequest('/api/operator/v1/health',{headers:{authorization:'Bearer '+value}})).status,401);
 }else await dialog.getByRole('button',{name:'Hủy',exact:true}).click();
 await page.screenshot({path:output+'/'+name+'-muse-settings.png'});
}

async function checkChatTime(page,name){
 const row=page.locator('.conversation-item[data-id=fold-conversation]');
 for(const [id,label] of [['fold-conversation','11:00'],['fold-yesterday','23:59 Hôm qua'],['fold-older','09/12']]){
  const stamp=page.locator('.conversation-item[data-id='+id+'] .chat-list-title time');
  await stamp.waitFor();
  assert.equal(await stamp.innerText(),label);
  assert.ok(await stamp.evaluate(el=>{
   const text=document.createRange();text.selectNodeContents(el);
   const time=text.getBoundingClientRect(),row=el.closest('.conversation-item').getBoundingClientRect();
   const list=el.closest('.conversation-list').getBoundingClientRect();
   const dot=el.closest('.conversation-item').querySelector('.unread-dot')?.getBoundingClientRect();
   return time.width>0&&time.right<=Math.min(row.right,list.right)+1&&(!dot||dot.top>=time.bottom||dot.left>=time.right);
  }),'conversation time clipped '+name+' '+id);
 }
 const avatar=row.locator('.list-avatar');
 assert.ok((await avatar.textContent()).trim(),'avatar initials '+name);
 assert.equal(await avatar.locator('img').getAttribute('loading'),'lazy');
 const box=await avatar.boundingBox();
 assert.deepEqual([box.width,box.height],[40,40],'fixed avatar size '+name);
}

async function checkChatCardStates(page){
 const card=id=>page.locator('.conversation-item[data-id='+id+']');
 const unread=card('fold-yesterday'),read=card('fold-older'),open=card('fold-conversation');
 const background=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
 await page.mouse.move(5,5);
 assert.equal(await background(unread),'rgb(228, 240, 252)');
 assert.equal(await background(open),'rgb(217, 234, 223)');
 assert.equal(await background(read),'rgba(0, 0, 0, 0)');
 await page.screenshot({path:output+'/desktop-chat-card-states.png'});
 const markedRead=page.waitForResponse(response=>response.url().endsWith('/chat/conversations/fold-yesterday/read')&&response.ok());
 await unread.click();
 await markedRead;
 await page.locator('#reply-form[data-id=fold-yesterday]').waitFor();
 await page.locator('.conversation-item[data-id=fold-yesterday]:not(.chat-unread)').waitFor();
 assert.equal(all('conversations').find(row=>row.id==='fold-yesterday').unread,false);
 await page.waitForFunction(()=>{
  const row=document.querySelector('.conversation-item[data-id=fold-yesterday].active');
  return row&&getComputedStyle(row).backgroundColor==='rgb(217, 234, 223)';
 });
 await read.click();
 await page.mouse.move(5,5);
 await page.locator('#reply-form[data-id=fold-older]').waitFor();
 await page.waitForFunction(()=>{
  const row=document.querySelector('.conversation-item[data-id=fold-yesterday]:not(.active)');
  return row&&getComputedStyle(row).backgroundColor==='rgba(0, 0, 0, 0)';
 });
}

async function checkQuickTopics(page,name){
 const strip=page.locator('.chat-topic-strip');
 await strip.locator('button').last().waitFor({state:'attached'});
 assert.ok(await strip.evaluate(el=>el.scrollWidth>el.clientWidth),'topics scroll inside composer '+name);
 assert.ok(await strip.evaluate(el=>{
  el.scrollLeft=el.scrollWidth;
  const edge=el.getBoundingClientRect().right;
  return el.lastElementChild.getBoundingClientRect().right<=edge+1;
 }),'last topic scrolls fully into view '+name);
 const toggle=page.locator('[data-topic-expand]');
 await toggle.click();
 assert.ok(await strip.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'expanded topics wrap '+name);
 assert.ok(await page.locator('#reply-form textarea').isVisible(),'composer retains input '+name);
 await page.screenshot({path:output+'/'+name+'-topics.png'});
 await toggle.click();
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
 const warning=list.locator('.comment-sync-warning');
 await warning.waitFor();
 const summary=warning.locator('summary'),warningDetails=warning.locator('.comment-sync-warning-details');
 assert.match(await summary.innerText(),/Đồng bộ cần kiểm tra.*Kênh Bình Luận QA.*Thử lại 10:30/s);
 assert.equal(await warningDetails.isVisible(),false,'warning starts collapsed '+name);
 const wrapping=await list.evaluate(el=>{
  const row=el.querySelector('.comment-list-controls');
  const card=el.querySelector('.comment-person-card');
  const summary=el.querySelector('.comment-sync-warning > summary');
  const body=card.querySelector('p'),channel=summary.querySelector('.comment-sync-channel');
  const search=row.querySelector('.search-field');
  const original=[body.textContent,channel.textContent,search.style.minWidth];
  const before=[body.offsetHeight,channel.offsetHeight];
  const horizontalBounds=()=>[card,summary].flatMap(node=>{
   const {left,right}=node.getBoundingClientRect();
   return [left,right];
  });
  try{
   body.textContent=channel.textContent='LongUnbrokenCommentText'.repeat(20);
   search.style.minWidth='100%';
   const bounds=horizontalBounds();
   row.scrollLeft=row.scrollWidth;
   const rowScrolled=row.scrollLeft>0;
   el.scrollLeft=el.scrollWidth;
   return {
    rowScrolled,
    columnOverflow:el.scrollWidth-el.clientWidth,
    columnScroll:el.scrollLeft,
    contentMoved:horizontalBounds().some((edge,i)=>edge!==bounds[i]),
    cardWrapped:body.offsetHeight>before[0]&&body.scrollWidth<=body.clientWidth,
    warningWrapped:channel.offsetHeight>before[1]&&channel.scrollWidth<=channel.clientWidth
   };
  }finally{
   [body.textContent,channel.textContent,search.style.minWidth]=original;
   row.scrollLeft=el.scrollLeft=0;
  }
 });
 assert.deepEqual(wrapping,{
  rowScrolled:true,columnOverflow:0,columnScroll:0,contentMoved:false,cardWrapped:true,warningWrapped:true
 },'long comment and warning stay in the column while toolbar scrolls '+name);
 await summary.click();
 const warningText=await warning.innerText();
 assert.match(warningText,/Đồng bộ cần kiểm tra/);
 assert.match(warningText,/Kênh Bình Luận QA\s+Không đủ quyền đọc bình luận <feed>\./);
 assert.match(warningText,/Đồng bộ thành công gần nhất · 03:30/);
 assert.match(warningText,/Thử lại kế tiếp · 10:30/);
 await summary.click();
 assert.equal(await warningDetails.isVisible(),false,'warning collapses '+name);
 const tabs=list.locator('.comment-filter-row .tabs'),tabButtons=tabs.locator('button');
 const unread=all('conversations').find(c=>c.id==='fold-comment').unread?1:0;
 const counts={pending:'1',unread:String(unread),all:'2',resolved:'0',own:'1',open:'0'};
 const tabCounts=()=>tabButtons.evaluateAll(buttons=>Object.fromEntries(buttons.map(button=>[
  button.dataset.id,button.querySelector('.comment-tab-count').textContent
 ])));
 assert.deepEqual(await tabCounts(),counts);
 const layout=await list.evaluate(el=>{
  const tabs=el.querySelector('.tabs'),row=el.querySelector('.comment-list-controls');
  const oneRow=(parent,items)=>{
   const centers=[...parent.querySelectorAll(items)].map(item=>{
    const box=item.getBoundingClientRect();
    return box.top+box.height/2;
   });
   return Math.max(...centers)-Math.min(...centers)<=1;
  };
  return {tabsAligned:oneRow(tabs,'.tab'),toolsAligned:oneRow(row,'.search-field,summary,.comment-sync-button'),
   tabOverflow:tabs.scrollWidth>tabs.clientWidth,listOverflow:el.scrollWidth-el.clientWidth};
 });
 assert.equal(layout.tabsAligned,true,'tabs stay on one row '+name);
 assert.equal(layout.toolsAligned,true,'search and tools stay on one row '+name);
 assert.ok(layout.listOverflow<=1,'comment list does not overflow horizontally '+name);
 if(width===390||!compact){
  assert.equal(layout.tabOverflow,true,'tabs can scroll '+name);
  assert.ok(await tabs.evaluate(el=>{el.scrollLeft=el.scrollWidth;const moved=el.scrollLeft>0;el.scrollLeft=0;return moved;}));
 }
 assert.equal(await customer.locator('time').innerText(),'06/12');
 assert.equal(await customer.evaluate(el=>getComputedStyle(el).backgroundColor),unread?'rgb(228, 240, 252)':'rgb(255, 255, 255)');
 assert.equal(await list.locator('.comment-channel-selection').count(),0,'no default channel chip '+name);
 await page.screenshot({path:output+'/'+name+'-comment-list.png'});
 const channelPicker=list.locator('#comment-channel-picker');
 await channelPicker.locator('summary').click();
 await channelPicker.getByText(/Còn mở gồm mục đã trả lời/).waitFor();
 const channelBounds=await channelPicker.locator('.comment-channel-options').boundingBox(),listBounds=await list.boundingBox();
 assert.ok(channelBounds.x>=listBounds.x&&channelBounds.x+channelBounds.width<=listBounds.x+listBounds.width);
 await channelPicker.locator('[data-comment-channel=fold-comments-other]').uncheck();
 const chip=list.locator('.comment-channel-selection');
 assert.equal(await chip.locator('span').innerText(),'Kênh Bình Luận QA');
 await chip.getByRole('button',{name:'Xóa lọc kênh'}).click();
 await chip.waitFor({state:'detached'});
 assert.deepEqual(await tabCounts(),counts);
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
 await page.locator('#page-search').fill('khong co binh luan qa');
 const clearSearch=page.getByRole('button',{name:'Xóa tìm kiếm'});
 await clearSearch.waitFor();
 assert.equal(await customer.count(),0,'clear button and new results paint together '+name);
 await page.locator('#page-search').fill('huyen muop qa');
 await customer.waitFor();
 await clearSearch.click();
 assert.ok(await search.evaluate(input=>input===document.querySelector('#page-search')),'search field replaced '+name);
 await search.dispose();
 if(layout.tabOverflow)await tabs.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
 await page.getByRole('button',{name:'Của kênh 1',exact:true}).click();
 await own.waitFor();
 assert.deepEqual(await tabCounts(),counts);
 if(layout.tabOverflow)assert.ok(await tabs.evaluate(el=>el.scrollLeft>0),'tab scroll survives filtering '+name);
 await page.getByRole('button',{name:'Tất cả 2',exact:true}).click();
 await own.waitFor();
 await page.getByRole('button',{name:'Chưa trả lời 1',exact:true}).click();
 await customer.click();
 await form.waitFor();
 if(!compact)assert.equal(await customer.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(217, 234, 223)');
 await page.getByRole('button',{name:'Gợi ý AI',exact:true}).waitFor();
 await page.getByRole('button',{name:'Hoàn tất',exact:true}).waitFor();
 await page.locator('.comment-chat-head').getByText('Facebook Page · Kênh Bình Luận QA').waitFor();
 await page.getByText('Bình luận cần trả lời',{exact:true}).last().waitFor();
 const deleteButton=page.locator('[data-message=fold-comment-msg] [data-action=delete-comment]');
 assert.ok(await deleteButton.evaluate(button=>button.closest('.comment-message-meta')&&!button.closest('.comment-message-bubble')),'delete action placement '+name);
 assert.equal(await list.isVisible(),!compact,'comment list visibility '+name);
 assert.ok(await form.locator('[type=submit]').isDisabled(),'blank comment draft '+name);
 assert.ok(await form.locator('.comment-send-locked').isVisible(),'blank send lock '+name);
 await form.locator('textarea').fill('Bản nháp QA');
 assert.ok(await form.locator('[type=submit]').isEnabled(),'typed comment draft '+name);
 const box=await form.boundingBox(),boundary=compact?((await page.locator('.mobile-bottom').boundingBox())?.y??height):height;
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
  await page.mouse.move(5,5);
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.comment-person-card[data-id=fold-comment]')).backgroundColor==='rgb(255, 255, 255)');
 }
}

async function checkCommentPrivateDraft(page){
 await page.goto(base+'/#comments');
 await page.reload();
 await page.locator('.comment-person-card[data-id=fold-comment]').click();
 await page.getByRole('button',{name:'Nhắn riêng',exact:true}).click();
 const id='comment-private-fold-comment';
 await page.locator(`#reply-form[data-id="${id}"]`).waitFor();
 assert.equal(all('messages').filter(m=>m.conversationId===id).length,0,'opening private Chat sends nothing');
}

async function checkChatImages(touch,desktop){
 const id='fold-chat-images',createdAt='2026-12-11T03:59:00.000Z';
 const broken=base+'/qa-broken-chat-image?expires=1&sig=fixture',good=base+'/qa-good-chat-image';
 put('customers',{id,name:'Ảnh Chat QA'});
 put('conversations',{id,customerId:id,connectionId:'fold-demo',kind:'message',mode:'demo',status:'open',lastAt:createdAt,lastMessage:'Ảnh'});
 for(const [suffix,url] of [['broken',broken],['good',good]]){
  put('messages',{id:id+'-'+suffix,conversationId:id,direction:'incoming',status:'received',text:'[image]',createdAt,attachments:[{type:'image',url,name:'Ảnh QA'}]});
 }
 for(const [page,width,height,name] of [[touch,390,844,'phone'],[touch,840,700,'fold-open'],[touch,1100,600,'fold-landscape'],[desktop,1440,900,'desktop']]){
  await page.setViewportSize({width,height});
  let release;
  const imageReady=new Promise(resolve=>{release=resolve;});
  await page.route(broken,async route=>{await imageReady;await route.fulfill({status:404,body:''});},{times:1});
  await page.route(good,route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="160" height="96"><rect width="160" height="96" fill="#27634b"/></svg>'}));
  try{
   await page.goto(base+'/#inbox');await page.reload();
   const conversation=page.locator(`.conversation-item[data-id="${id}"]`),back=page.locator('[data-action=back-inbox]');
   await conversation.or(back).first().waitFor({state:'attached'});
   if(!await conversation.isVisible()&&await back.isVisible())await back.click();
   await conversation.click();
   const compose=page.locator(`#reply-form[data-id="${id}"]`),brokenMessage=page.locator(`[data-message="${id}-broken"]`);
   await compose.waitFor();
   const loading=brokenMessage.locator('.chat-image-loading > img');
   await loading.scrollIntoViewIfNeeded();
   assert.ok((await loading.boundingBox()).height>=96,'reserved image height '+name);
   release();
   const fallback=brokenMessage.getByRole('link',{name:'Ảnh không tải được — mở liên kết gốc'});
   await fallback.waitFor();
   assert.equal(await fallback.getAttribute('href'),broken);
   assert.equal(await brokenMessage.locator('img').count(),0);
   const img=page.locator(`[data-message="${id}-good"] img`);
   await img.scrollIntoViewIfNeeded();
   await page.waitForFunction(url=>Array.from(document.querySelectorAll('.chat-messages img')).some(img=>img.src===url&&img.complete&&img.naturalWidth===160),good);
   assert.equal(await img.getAttribute('referrerpolicy'),'no-referrer');
   await img.click();
   await page.locator('.chat-image-viewer[open] img').waitFor();
   await page.getByRole('button',{name:'Đóng ảnh',exact:true}).click();
   const popupReady=page.waitForEvent('popup');
   await fallback.click();
   const popup=await popupReady;
   await popup.waitForURL(broken);
   await popup.close();
   assert.equal(await page.locator('.chat-image-viewer').count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'chat image overflow '+name);
   await page.screenshot({path:output+'/'+name+'-chat-images.png'});
  }finally{
   release();
   await page.unroute(good);
  }
 }
}
