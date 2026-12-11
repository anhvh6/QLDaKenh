import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
mkdirSync('test-data',{recursive:true});process.env.DATA_DIR=mkdtempSync(join(resolve('test-data'),'connection-health-'));
const {connectionFailure,recordConnectionCheck}=await import('../server/connection-health.mjs');
const {get,put,saveSecret}=await import('../server/store.mjs');
const {connectionState}=await import('../public/connection-health-model.js');
const {connectionHealthBadge,connectionHealthSummary,connectionNeedsReconnect,socialHealthHTML}=await import('../public/social-health.js');
const {remote,testConnection}=await import('../server/connectors.mjs');
const {connectionIdentity}=await import('../public/connection-profile.js');
const {startOAuth,finishOAuth}=await import('../server/oauth.mjs');

test('auth, permissions, quota and transport failures are distinct',()=>{
 assert.equal(connectionFailure({providerCode:'invalid_grant',providerStatus:400}),'auth_required');
 assert.equal(connectionFailure({providerStatus:403}),'permission_required');
 assert.equal(connectionFailure({providerStatus:403,responseFormat:'html'}),'temporary_error');
 assert.equal(connectionFailure({providerStatus:429}),'rate_limited');
 assert.equal(connectionFailure({networkCode:'ETIMEDOUT'}),'temporary_error');
 assert.equal(connectionFailure({providerStatus:400}),'error');
});
test('failed checks persist even while configured status stays connected; sensitive values are redacted',()=>{
 const c=put('connections',{id:'health-google',provider:'youtube',status:'connected',mode:'api'});saveSecret(c.id,{token:'secret-qa-token'});
 recordConnectionCheck(c);recordConnectionCheck(c,{providerCode:'invalid_grant',message:'expired secret-qa-token',providerStatus:400});
 const saved=get('connections',c.id);assert.equal(saved.status,'connected');assert.equal(saved.connectionCheck.status,'auth_required');assert.ok(saved.connectionCheck.lastSuccessAt);assert.doesNotMatch(saved.connectionCheck.message,/secret-qa-token/);
 assert.match(connectionHealthBadge(saved),/Cần kết nối lại/);assert.match(connectionHealthSummary(saved),/Thành công gần nhất/);
});
test('a later successful check clears auth error but does not prove publishing permissions',()=>{
 const c=get('connections','health-google');put('connections',{...c,health:{checkedAt:new Date().toISOString(),checks:[{key:'profile',status:'error'},{key:'comments',status:'error'}]}});recordConnectionCheck(c);
 assert.equal(get('connections',c.id).health.checks.length,1);assert.equal(connectionState(get('connections',c.id)).label,'Một số chức năng bị lỗi');
 const fresh={...get('connections',c.id),health:null};assert.equal(connectionState(fresh).label,'API hoạt động');
 assert.equal(connectionState(fresh,Date.now()+86400001).label,'Chưa kiểm tra gần đây');
 assert.match(connectionHealthBadge({provider:'blogger',status:'connected',mode:'api'}),/Chưa kiểm tra gần đây/);
});
test('a successful profile check keeps older publishing outcomes as dated history',()=>{
 const c=get('connections','health-google');recordConnectionCheck(c,{providerStatus:400,message:'bad video'},'publish');
 const saved={...get('connections',c.id),health:null,connectionCheck:{status:'ok',checkedAt:new Date(Date.now()+1000).toISOString()}};
 assert.equal(connectionState(saved).label,'API hoạt động');
 assert.match(connectionHealthSummary(saved),/Lần đăng qua API gần nhất · .* · Chưa thành công/);
 assert.equal(connectionNeedsReconnect(saved),false);
});

test('wrapped or legacy invalid_grant wins over transit errors and keeps the reconnect action',()=>{
 const c=put('connections',{id:'health-expired-wrap',provider:'youtube',status:'connected',mode:'api'});
 for(const error of [
   new Error('Request failed: code INVALID_GRANT'),
   new Error('Kết quả chưa xác định.',{cause:{response:{data:{error:{details:[{reason:'invalid_grant'}]}}}}}),
   Object.assign(new Error('Temporarily unavailable'),{providerStatus:503,retryable:true,providerData:{error_description:'invalid_grant'}})
 ]){
  recordConnectionCheck(c,error);
  const saved=get('connections',c.id);
  assert.equal(saved.connectionCheck.status,'auth_required');
  assert.equal(connectionNeedsReconnect(saved),true);
  assert.match(connectionHealthSummary(saved),/kết nối lại/);
  assert.doesNotMatch(connectionHealthSummary(saved),/invalid_grant|Cài đặt/);
 }
 const legacy={...c,connectionCheck:{status:'temporary_error',message:'API · code invalid_grant'}};
 assert.match(connectionHealthBadge(legacy),/Cần kết nối lại/);
 assert.equal(connectionNeedsReconnect(legacy),true);
});

test('provider response parsing recognizes invalid_grant even on HTML, nested JSON and HTTP 200',async t=>{
 const replies=[
   new Response('<html>'+(' '.repeat(720))+'invalid_grant</html>',{status:503}),
   Response.json({error:{details:[{reason:'INVALID_GRANT'}]}},{status:500}),
   Response.json({message:'OAuth refresh failed: invalid_grant'})
 ];
 t.mock.method(globalThis,'fetch',async()=>replies.shift());
 for(let i=0;i<3;i++)await assert.rejects(remote('https://oauth2.googleapis.com/token',{method:'POST'}),error=>{
  assert.equal(connectionFailure(error),'auth_required');
  assert.equal(error.providerCode,'invalid_grant');
  assert.equal(error.unknown,false);
  assert.equal(error.retryable,false);
  assert.doesNotMatch(error.message,/invalid_grant|Cài đặt/);
  return true;
 });
});

test('successful TikTok and X profile checks preserve names, handles and IDs',async t=>{
 const tiktok=put('connections',{id:'health-tiktok',provider:'tiktok',mode:'api',status:'connected',name:'Quỳnh Nga',remoteName:'Quỳnh Nga',expectedAccount:'@quynh',accountId:'saved-tiktok-id'});
 const x=put('connections',{id:'health-x',provider:'x',mode:'api',status:'connected',name:'@HoangAnh121755',handle:'@HoangAnh121755',accountId:'saved-x-id'});
 for(const c of [tiktok,x])saveSecret(c.id,{token:'fixture-token'});
 t.mock.method(globalThis,'fetch',async url=>url.includes('tiktokapi')
  ?Response.json({data:{user:{open_id:'other-id',display_name:'TikTok'}}})
  :Response.json({data:{id:'other-id',name:'Mega Phuong',username:'another_handle'}}));
 for(const [c,platform] of [[tiktok,'TikTok'],[x,'X']]){
  recordConnectionCheck(c,null,'profile',await testConnection(c));
  const saved=get('connections',c.id);
  for(const field of ['name','remoteName','handle','expectedAccount','accountId'])assert.equal(saved[field],c[field],field);
  assert.equal(connectionIdentity(saved,platform).name,c.name);
  assert.match(connectionIdentity(saved,platform).label,new RegExp(platform));
 }
 const legacy={...tiktok,remoteName:'TikTok'};
 assert.equal(connectionIdentity(legacy,'TikTok').name,'Quỳnh Nga');
});

test('profile checks fill missing identity and cannot revive disconnected records',()=>{
 const c=put('connections',{id:'health-empty',provider:'x',mode:'api',status:'configured'});
 const result={data:{id:'x-id',name:'Tên trên X',username:'on_x'}};
 recordConnectionCheck(c,null,'profile',result);
 const saved=get('connections',c.id);
 assert.equal(saved.status,'connected');
 assert.equal(saved.remoteName,'Tên trên X');
 assert.equal(saved.handle,'on_x');
 assert.equal(saved.accountId,'x-id');
 put('connections',{...saved,status:'disconnected'});
 assert.equal(recordConnectionCheck(saved,null,'profile',result),undefined);
 assert.equal(get('connections',c.id).status,'disconnected');
});

test('Facebook Page permission errors give reconnect guidance without raw permissions',()=>{
 const c=put('connections',{id:'health-fb',provider:'facebook',mode:'api',status:'connected'});
 const message='(#200) Requires pages_read_engagement and pages_manage_metadata permissions';
 recordConnectionCheck(c,{providerCode:200,providerStatus:400,message});
 const saved=get('connections',c.id);
 assert.equal(saved.connectionCheck.status,'permission_required');
 assert.equal(connectionNeedsReconnect(saved),true);
 for(const html of [connectionHealthSummary(saved),socialHealthHTML({...saved,health:{checkedAt:new Date().toISOString(),checks:[{key:'webhook',status:'error',message}]}})]){
  assert.match(html,/quản lý Trang/);
  assert.doesNotMatch(html,/pages_|#200|Cài đặt/);
 }
});

test('Google authorization requests stay isolated from previously granted Drive scopes',()=>{
 process.env.GOOGLE_CLIENT_ID='qa-client';process.env.GOOGLE_CLIENT_SECRET='qa-secret';
 const url=new URL(startOAuth({id:'qa-owner'},{id:'health-google',provider:'youtube'},{headers:{host:'localhost:4317'}}).url);
 assert.equal(url.searchParams.get('include_granted_scopes'),'false');assert.doesNotMatch(url.searchParams.get('scope'),/drive/);assert.match(url.searchParams.get('scope'),/youtube.upload/);
});

test('consent remains valid after 15 minutes, expires after 30 and cannot be replayed',async()=>{
 const clock=Date.now,started=clock(),req={headers:{host:'localhost:4317'}},res=()=>{let location;return {writeHead:(status,headers)=>location=headers.Location,end(){},message:()=>decodeURIComponent(new URL(location,'https://qa.test').searchParams.get('message'))};};
 try{
  Date.now=()=>started;
  const make=()=>new URL(startOAuth({id:'qa-owner'},{id:'health-google',provider:'youtube'},req).url).searchParams.get('state');
  const first=make();assert.equal(get('oauth_states',first).expiresAt-started,30*60*1000);
  Date.now=()=>started+15*60*1000;const accepted=res();await finishOAuth(req,accepted,new URL('https://qa.test/api/oauth/youtube/callback?state='+first+'&error=access_denied'));assert.match(accepted.message(),/hủy cấp quyền/);
  const replay=res();await finishOAuth(req,replay,new URL('https://qa.test/api/oauth/youtube/callback?state='+first+'&error=access_denied'));assert.match(replay.message(),/đã được xử lý/);
  Date.now=()=>started;const second=make();Date.now=()=>started+30*60*1000;const expired=res();await finishOAuth(req,expired,new URL('https://qa.test/api/oauth/youtube/callback?state='+second+'&error=access_denied'));assert.match(expired.message(),/quá thời hạn/);assert.equal(get('oauth_states',second),null);
 }finally{Date.now=clock;}
});
