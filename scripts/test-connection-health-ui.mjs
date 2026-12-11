import {createRequire} from 'node:module';
import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const output=process.env.CONNECTION_TEST_OUTPUT||resolve('test-results/connection-health');
mkdirSync('test-data',{recursive:true});
mkdirSync(output,{recursive:true});
const dir=mkdtempSync(join(resolve('test-data'),'health-ui-'));
const port=process.env.CONNECTION_TEST_PORT||'4491',base='http://127.0.0.1:'+port;
const env={...process.env,HOST:'127.0.0.1',PORT:port,DATA_DIR:dir,PLAN_REMOTE_CATALOG:'0',
 GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:'fixture',
 X_CLIENT_ID:'fixture',X_CLIENT_SECRET:'fixture',
 META_APP_ID:'fixture',META_APP_SECRET:'fixture',
 TIKTOK_CLIENT_KEY:'sb_fixture',TIKTOK_CLIENT_SECRET:'fixture',
 REDDIT_CLIENT_ID:'',REDDIT_CLIENT_SECRET:''};
const server=spawn(process.execPath,['server/index.mjs'],{env,stdio:'pipe',windowsHide:true});
let browser,stderr='';
server.stderr.on('data',b=>stderr+=b);

try{
 let ready=false;
 for(let n=0;n<250;n++){
  if(server.exitCode!==null)break;
  try{ready=(await fetch(base+'/api/health')).ok;if(ready)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.ok(ready,stderr);
 browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const owner=await browser.newContext();
 const setup=await owner.request.post(base+'/api/setup',{data:{name:'Health QA',email:'health@example.test',password:'HealthQAPassword123!',demo:false}});
 assert.equal(setup.status(),200);
 execFileSync(process.execPath,['--input-type=module','-e',`
 const {put}=await import('./server/store.mjs');
 const check=(status,message)=>({status,message,checkedAt:new Date().toISOString()});
 const channel=(id,provider,name,fields)=>put('connections',{id:'health-'+id,provider,name,mode:'api',status:'connected',...fields});
 channel('working','bluesky','QA working',{expectedAccount:'qa.bsky.social',connectionCheck:check('ok'),publishingCheck:{status:'error',checkedAt:'2026-12-02T08:00:00Z'}});
 channel('expired','blogger','QA Trùng',{expectedAccount:'blog-qa',connectionCheck:check('temporary_error','API · code invalid_grant')});
 channel('network','blogger','QA network',{connectionCheck:check('temporary_error','QA connection timeout')});
 channel('permission','facebook','QA Trùng',{expectedAccount:'@qa-page',connectionCheck:check('permission_required','Requires pages_read_engagement')});
 channel('unchecked','youtube','QA unchecked',{});
 channel('youtube','youtube','YouTube',{status:'configured'});
 channel('reddit','reddit','Reddit',{status:'error'});
 channel('x','x','QA X',{status:'configured',expectedAccount:'@qa_x'});
 channel('zalo','zalo_personal','QA Zalo',{listenerState:'stopped'});
 channel('disconnected','youtube','QA disconnected',{status:'disconnected'});
 channel('tiktok','tiktok','TikTok',{remoteName:'QA TikTok',profileUrl:'https://www.tiktok.com/@qa.tiktok',accountId:'opaque-fixture-id'});
 `],{env,stdio:'pipe'});
 const errors=[];
 let lastPage;
 for(const [name,width,height]of [['phone',390,844],['fold',840,700],['landscape',1100,700],['desktop',1440,900]]){
  const touch=name!=='desktop';
  const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,storageState:await owner.storageState()});
  const page=lastPage=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/#settings');
  await page.locator('.channel-card').first().waitFor();
  const card=id=>page.locator(`.channel-card[data-id="health-${id}"]`);
  const pending=id=>page.locator(`[data-channel-group="pending"] article[data-id="health-${id}"]`);
  const banner=page.locator('.channel-reconnect-banner');
  assert.match(await card('working').innerText(),/API hoạt động.*Lần đăng qua API gần nhất.*Chưa thành công/s);
  assert.match(await card('expired').innerText(),/Cần kết nối lại/);
  assert.match(await card('network').innerText(),/Lỗi kết nối tạm thời/);
  assert.match(await card('unchecked').innerText(),/Chưa kiểm tra gần đây/);
  assert.match(await card('permission').innerText(),/quản lý Trang/);
  assert.doesNotMatch(await page.locator('.channel-groups').innerText(),/invalid_grant|pages_read_engagement/);
  assert.match(await banner.innerText(),/Blogger · QA Trùng · blog-qa/);
  assert.match(await banner.innerText(),/Facebook Page · QA Trùng · @qa-page/);
  assert.equal(await banner.locator('li').count(),3);
  assert.equal(await pending('x').getByRole('button',{name:'Kết nối',exact:true}).count(),1);
  assert.equal(await pending('youtube').getByRole('button',{name:'Kết nối',exact:true}).count(),1);
  assert.match(await pending('youtube').innerText(),/Chưa có tài khoản hoặc ID kênh/);
  assert.match(await pending('reddit').innerText(),/REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET/);
  assert.equal(await pending('reddit').getByRole('button',{name:'Xem cấu hình OAuth'}).count(),1);
  assert.equal(await card('zalo').getByRole('button',{name:'Quét lại mã QR'}).count(),1);
  assert.equal(await card('disconnected').getByRole('button',{name:'Xóa kết nối'}).count(),1);
  assert.match(await card('tiktok').innerText(),/QA TikTok.*@qa\.tiktok.*TikTok Sandbox/s);
  assert.match(await card('tiktok').innerText(),/Lần đồng bộ gần nhất · Chưa có.*chưa có chức năng đồng bộ/s);
  assert.equal(await card('tiktok').locator('[data-action=sync-channel]').count(),0);
  assert.match(await card('network').getByRole('button',{name:'Đồng bộ ngay'}).getAttribute('title'),/Chỉ đọc dữ liệu/);
  assert.doesNotMatch(await card('tiktok').innerText(),/opaque-fixture-id/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  await page.screenshot({path:join(output,name+'.png')});
  await banner.getByRole('button',{name:/Blogger/}).click();
  assert.equal(await card('expired').evaluate(el=>el===document.activeElement),true);
  await card('expired').press('Enter');
  const dialog=page.getByRole('dialog');
  await dialog.locator('summary').click();
  const release=Promise.withResolvers(),received=Promise.withResolvers();
  await page.route('**/api/connections/health-expired/health',async request=>{
   received.resolve();
   await release.promise;
   await request.fulfill({status:502,json:{error:'QA lỗi đọc hồ sơ'}});
  });
  const action=dialog.getByRole('button',{name:'Kiểm tra API từng chức năng'});
  await action.click();
  await received.promise;
  try{
   assert.equal(await dialog.getByRole('button',{name:'Đang kiểm tra…'}).isDisabled(),true);
  }finally{release.resolve();}
  await dialog.locator('.social-health [role=alert]').getByText(/QA lỗi đọc hồ sơ/).waitFor();
  assert.equal(await action.isEnabled(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  await page.screenshot({path:join(output,name+'-details.png')});
  await page.keyboard.press('Escape');
  console.log(`Settings viewport passed: ${name} (${width}px).`);
  if(touch)await context.close();
 }
 const page=lastPage;
 const card=id=>page.locator(`.channel-card[data-id="health-${id}"]`);
 const check=card('unchecked').getByRole('button',{name:'Kiểm tra kết nối',exact:true});
 let signalCheck;
 await page.route('**/api/connections/health-unchecked/test',async route=>{
  await new Promise(resolve=>signalCheck(resolve));
  await route.fallback();
 });
 for(let i=0;i<2;i++){
  const started=new Promise(resolve=>{signalCheck=resolve;});
  const request=page.waitForRequest(request=>request.url().endsWith('/health-unchecked/test'));
  await check.click();
  await request;
  const finish=await started;
  const running=card('unchecked').getByRole('button',{name:'Đang kiểm tra…'});
  await running.waitFor();
  assert.equal(await running.isDisabled(),true);
  assert.equal(await card('unchecked').getByRole('button',{name:'Kiểm tra API từng chức năng'}).isDisabled(),true);
  finish();
  await page.waitForFunction(()=>document.querySelector('[data-id="health-unchecked"] button[data-action="test-connection"]')?.disabled===false);
  assert.equal(await page.locator('.connection-check-toast').count(),1);
  assert.match(await page.locator('.connection-check-toast').innerText(),/YouTube · QA unchecked/);
 }
 console.log('Health-check loading state, persistence and single toast passed.');
 await page.route('**/api/connections/health-zalo/zalo-qr',route=>route.fulfill({json:{image:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='}}));
 await card('zalo').getByRole('button',{name:'Quét lại mã QR'}).click();
 await page.getByRole('heading',{name:'Quét mã QR Zalo'}).waitFor();
 await page.keyboard.press('Escape');
 console.log('Inactive Zalo QR action passed.');
 for(const id of ['x','youtube']){
  let request;
  await page.route(`**/api/connections/health-${id}/oauth/start`,route=>{
   request=route.request();
   return route.fulfill({json:{url:base+'/#settings'}});
  });
  const response=page.waitForResponse(response=>response.url().endsWith(`/health-${id}/oauth/start`));
  await card(id).getByRole('button',{name:'Kết nối',exact:true}).click();
  await response;
  assert.equal(request.method(),'POST');
 }
 const state=await (await owner.request.get(base+'/api/state?view=workspace&shell=settings')).json();
 assert.equal(state.connections.find(c=>c.id==='health-unchecked').connectionCheck.status,'error');
 assert.deepEqual(errors,[]);
 console.log('Connection Settings checks passed at phone, unfolded touch, landscape touch and desktop mouse widths.');
}finally{
 await browser?.close();
 server.kill();
}
