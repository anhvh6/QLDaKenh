import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
mkdirSync('test-data',{recursive:true});process.env.DATA_DIR=mkdtempSync(join(resolve('test-data'),'social-operations-'));
const {saveSecret,put,get,all,stateRevision}=await import('../server/store.mjs');
const {replySocial,blueskyInteraction,removeBlueskyLike,mastodonReaction}=await import('../server/social-replies.mjs');
const {syncSocialComments}=await import('../server/social-comment-sync.mjs');
const {syncComments,commentPollInterval,commentRetryDelay}=await import('../server/comments.mjs');
const {sendMessage,publish}=await import('../server/connectors.mjs');
const {checkSocialHealth,socialHealthRoute}=await import('../server/social-health.mjs');
const {socialCan}=await import('../public/social-capabilities.js');
const {socialHealthHTML,connectionHealthBadge}=await import('../public/social-health.js');
const {commentChannels}=await import('../public/comment-channel-filter.js');
const {editRecord}=await import('../server/domain.mjs');
const bsky={id:'bsky',provider:'bluesky',accountId:'did:plc:self',expectedAccount:'self.bsky.social',mode:'api',status:'connected'};
const parent={uri:'at://did:plc:peer/app.bsky.feed.post/child',cid:'child-cid',record:{reply:{root:{uri:'at://did:plc:root/app.bsky.feed.post/root',cid:'root-cid'}}}};
saveSecret(bsky.id,{token:'access',refreshToken:'refresh',expiresAt:Date.now()+999999});

test('connection forms cannot create simulated channels through the server',()=>{
 assert.throws(()=>editRecord({id:'owner',role:'owner'},'connections',null,{provider:'facebook',name:'No simulation',mode:'demo'}),/mô phỏng đã được tắt/);
 const c=editRecord({id:'owner',role:'owner'},'connections',null,{provider:'facebook',name:'Real connection',mode:'api'});assert.equal(c.mode,'api');assert.equal(c.status,'configured');
});

test('connection badges expose failed authentication, partial API access, and stopped Zalo sessions',()=>{
 assert.match(connectionHealthBadge({status:'connected',connectionCheck:{status:'auth_required'},health:{checks:[{key:'profile',status:'error'}]}}),/Cần kết nối lại/);
 const checkedAt=new Date().toISOString();
 assert.match(connectionHealthBadge({mode:'api',status:'connected',health:{checkedAt,checks:[{key:'profile',status:'error'}]}}),/Kiểm tra API thất bại/);
 assert.match(connectionHealthBadge({mode:'api',status:'connected',health:{checkedAt,checks:[{key:'comments',status:'error'}]}}),/Một số chức năng bị lỗi/);
 assert.match(connectionHealthBadge({status:'configured',mode:'api'}),/Chưa xác thực/);
 assert.match(connectionHealthBadge({provider:'zalo_personal',mode:'api',status:'error',listenerState:'stopped'}),/Phiên chưa hoạt động/);
 assert.match(connectionHealthBadge({provider:'zalo_personal',status:'connected',listenerState:'listening'}),/Đang nhận tin/);
 assert.match(connectionHealthBadge({provider:'zalo_personal',status:'disconnected',health:{checks:[{key:'chat',status:'error'}]}}),/Đã ngắt/);
 const healthy={status:'connected',health:{checks:[{key:'profile',status:'ok'},{key:'comments',status:'ok'}]}};
 assert.match(connectionHealthBadge(healthy),/Chưa kiểm tra gần đây/);
 assert.match(connectionHealthBadge({...healthy,connectionCheck:{status:'ok',checkedAt:new Date().toISOString()}}),/API hoạt động/);
});

test('stopped Zalo sessions are diagnosed as chat errors, not as an unauthenticated waiting channel',async()=>{
 let calls=0;const report=await checkSocialHealth({id:'stopped-zalo',provider:'zalo_personal',mode:'api',status:'error',listenerState:'stopped',listenerError:'Session expired'},async()=>{calls++;});
 assert.deepEqual(report.checks,[{key:'chat',status:'error',message:'Session expired'}]);assert.equal(calls,0);
 const disconnected=await checkSocialHealth({id:'disconnected-zalo',provider:'zalo_personal',mode:'api',status:'disconnected'});assert.equal(disconnected.checks[0].status,'waiting');
});

test('Mastodon Like and unlike use POST, validate status acknowledgement, and reject invalid IDs before writing',async()=>{
 const c={id:'masto-like',provider:'mastodon'};saveSecret(c.id,{token:'token'});
 for(const like of [true,false])await mastodonReaction(c,'123',like,async(url,o)=>{assert.equal(url,`https://mastodon.social/api/v1/statuses/123/${like?'favourite':'unfavourite'}`);assert.equal(o.method,'POST');assert.equal(o.headers.Authorization,'Bearer token');return {id:'123',favourited:like,favourites_count:Number(like)};});
 await assert.rejects(mastodonReaction(c,'123',true,async()=>({id:'123',favourited:false})),e=>e.unknown===true);
 await assert.rejects(mastodonReaction(c,'123',true,async()=>({id:'456',favourited:true})),e=>e.unknown===true);
 let calls=0;await assert.rejects(mastodonReaction(c,'123/context',true,async()=>{calls++;}),/không hợp lệ/);assert.equal(calls,0);
});
test('YouTube reply resolves child to top-level comment and requires provider acknowledgement',async()=>{
 const calls=[];const req=async(url,o)=>{calls.push({url,o});return o?.method==='POST'?{id:'reply'}:{items:[{id:'child',snippet:{parentId:'top'}}]};};
 const result=await replySocial({provider:'youtube'},{externalCommentId:'child'},'Reply',{},req,async()=> 'fresh');
 assert.equal(result.id,'reply');assert.deepEqual(JSON.parse(calls[1].o.body),{snippet:{parentId:'top',textOriginal:'Reply'}});assert.equal(calls[1].o.headers.Authorization,'Bearer fresh');
 await assert.rejects(replySocial({provider:'youtube'},{externalCommentId:'missing'},'Reply',{},async()=>({items:[]}),async()=> 'fresh'),/không còn tồn tại/);
});
test('X comment reply is sent as a reply, never as a standalone post',async()=>{
 const result=await replySocial({provider:'x'},{externalCommentId:'tweet'},'Reply',{},async(url,o)=>{assert.equal(url,'https://api.x.com/2/tweets');assert.deepEqual(JSON.parse(o.body),{text:'Reply',reply:{in_reply_to_tweet_id:'tweet'}});return {data:{id:'reply'}};},async()=> 'fresh');assert.equal(result.id,'reply');
});
test('Bluesky reply preserves original root and immediate parent',async()=>{
 const result=await replySocial(bsky,{externalCommentId:parent.uri},'Reply',{},async(url,o)=>{if(!o?.method)return {thread:{post:parent}};const body=JSON.parse(o.body);assert.deepEqual(body.record.reply,{root:parent.record.reply.root,parent:{uri:parent.uri,cid:parent.cid}});assert.equal(body.repo,bsky.accountId);return {uri:'at://did:plc:self/app.bsky.feed.post/reply'};});assert.ok(result.id.endsWith('/reply'));
});
test('Bluesky unliking validates ownership and uses recorded like URI',async()=>{
 let calls=0;await assert.rejects(removeBlueskyLike(bsky,'at://did:plc:other/app.bsky.feed.like/key',()=>{calls++;}),/thuộc tài khoản/);assert.equal(calls,0);
 await removeBlueskyLike(bsky,'at://did:plc:self/app.bsky.feed.like/key',async(url,o)=>{assert.ok(url.endsWith('deleteRecord'));assert.deepEqual(JSON.parse(o.body),{repo:'did:plc:self',collection:'app.bsky.feed.like',rkey:'key'});return {};});
});
test('Bluesky interactions require a strong reference and remote confirmation',async()=>{
 await assert.rejects(blueskyInteraction(bsky,parent.uri,'app.bsky.feed.repost',async(url,o)=>o?.method?{}:{thread:{post:parent}}),/chưa xác nhận/);
});
test('Mastodon reply preserves non-public visibility and refuses direct/private content',async()=>{
 const c={id:'masto',provider:'mastodon'};saveSecret(c.id,{token:'token'});
 await replySocial(c,{externalCommentId:'post'},'Hello',{},async(url,o)=>{if(!o?.method)return {id:'post',visibility:'unlisted',account:{acct:'peer@elsewhere.example'}};const body=JSON.parse(o.body);assert.equal(body.visibility,'unlisted');assert.equal(body.in_reply_to_id,'post');assert.equal(body.status,'@peer@elsewhere.example Hello');return {id:'reply'};});
 await assert.rejects(replySocial(c,{externalCommentId:'post'},'Hello',{},async()=>({id:'post',visibility:'direct'})),/công khai/);
});
test('comment ingestion handles Bluesky replies and repeated sync without duplicates',async()=>{
 const c=put('connections',bsky);let phase=0;
 const request=async url=>String(url).includes('getAuthorFeed')?{feed:[{post:{uri:'at://did:plc:self/app.bsky.feed.post/root',author:{did:c.accountId,handle:'self.bsky.social'},record:{text:'Original',createdAt:'2026-10-20T00:00:00Z'}}}]}:{thread:{post:{uri:'root'},replies:[{post:{uri:parent.uri,author:{did:'did:plc:peer',handle:'peer.bsky.social'},record:{text:'Hello',createdAt:'2026-10-20T01:00:00Z'},likeCount:1}}]}};
 await syncComments(c,request);const count=all('messages').length;await syncComments(c,request);assert.equal(all('messages').length,count);const m=all('messages').find(m=>m.externalId===parent.uri);assert.equal(m.text,'Hello');assert.equal(get('conversations',m.conversationId).postId,'at://did:plc:self/app.bsky.feed.post/root');
});
test('Mastodon public sync never ingests private/direct statuses',async()=>{
 const items=[];await syncSocialComments({provider:'mastodon',accountId:'self'},{startedAt:'2020-01-01'},async url=>url.includes('/context')?{descendants:[{id:'public-reply',visibility:'public',content:'<p>Hello &amp; goodbye</p>',created_at:'2026-10-20',account:{id:'peer'},in_reply_to_id:'post'},{id:'secret',visibility:'direct'}]}:[{id:'post',visibility:'public',content:'Original',created_at:'2026-10-20'}],(c,item)=>items.push(item));assert.equal(items.length,1);assert.equal(items[0].text,'Hello & goodbye');
});
test('unknown comment provider fails instead of reporting a successful no-op sync',async()=>{
 await assert.rejects(syncComments({id:'unsupported',provider:'unsupported'},()=>assert.fail()),/Chưa triển khai/);
});
test('Bluesky refuses private publication before any network request',async()=>{
 await assert.rejects(publish(bsky,{type:'text',caption:'Private',visibility:'private'}),/không hỗ trợ bài riêng tư/);
});
test('capability report distinguishes implemented features from live delivery proof',async()=>{
 assert.equal(socialCan('bluesky','chat'),true);assert.equal(socialCan('bluesky','reply'),true);assert.equal(socialCan('blogger','reply'),false);
 saveSecret('health',{token:'fixture-app-password'});
 const report=await checkSocialHealth({...bsky,id:'health'},async (url,options)=>{
  if(url.includes('createSession')){assert.equal(JSON.parse(options.body).password,'fixture-app-password');return {did:'did:plc:self',handle:'self.bsky.social',accessJwt:'access',refreshJwt:'refresh'};}
  if(url.includes('getSession'))return {did:'did:plc:self',handle:'self.bsky.social'};
  if(url.includes('listConvos')){assert.equal(options.headers.Authorization,'Bearer access');return {convos:[]};}
  assert.match(url,/getAuthorFeed/);return {feed:[]};
 });
 assert.equal(report.operations.publish.verification,'not_tested');assert.equal(report.operations.chat.verification,'ok');
 assert.ok(!socialHealthHTML({provider:'bluesky',health:{...report,checks:[{key:'comments',status:'error',message:'<script>alert(1)</script>'}]}}).includes('<script>'));
});
test('public sendMessage dispatch reaches new X/YouTube reply implementation',async()=>{
 const original=global.fetch;saveSecret('x-reply',{token:'token'});
 try{global.fetch=async(url,o)=>{assert.ok(String(url).endsWith('/2/tweets'));assert.equal(JSON.parse(o.body).reply.in_reply_to_tweet_id,'post');return Response.json({data:{id:'ack'}});};assert.equal((await sendMessage({id:'x-reply',provider:'x'},{kind:'comment',externalCommentId:'post'},'Reply')).id,'ack');}finally{global.fetch=original;}
});
test('comment sync backfills promptly then reconciles according to provider capability',()=>{
 for(const provider of ['facebook','instagram','threads','youtube','x','mastodon','bluesky','blogger','devto','reddit','tumblr'])assert.equal(commentPollInterval(provider),10000);
 const complete={completedAt:'2026-10-30T00:00:00.000Z'};
 for(const provider of ['facebook','instagram','threads'])assert.equal(commentPollInterval(provider,complete),15*60000);
 assert.equal(commentPollInterval('youtube',complete),2*60000);
 for(const provider of ['mastodon','bluesky'])assert.equal(commentPollInterval(provider,complete),60000);
 for(const provider of ['x','blogger','devto','reddit','tumblr'])assert.equal(commentPollInterval(provider,complete),5*60000);
 assert.equal(commentPollInterval('facebook',{...complete,queue:[{id:'older-post'}]}),10000);
 assert.equal(commentRetryDelay({message:'Connection reset',retryable:true}),30000);assert.equal(commentRetryDelay(new Error('Credits depleted')),6*3600000);assert.equal(commentRetryDelay({message:'Too many requests',providerStatus:429}),15*60000);
});
test('read-only health catches valid X identity but exhausted timeline credits',async()=>{
 const c={id:'health-x',provider:'x',accountId:'id',status:'connected',mode:'api'};saveSecret(c.id,{token:'not-exposed'});
 const report=await checkSocialHealth(c,async(url,options)=>{assert.ok(!options?.method||options.method==='GET');if(String(url).includes('/tweets'))throw new Error('Credits depleted');return {data:{id:'id'}};});
 assert.equal(report.checks.find(c=>c.key==='profile').status,'ok');assert.equal(report.checks.find(c=>c.key==='comments').status,'error');assert.equal(report.operations.publish.verification,'not_tested');assert.ok(!JSON.stringify(report).includes('not-exposed'));
});
test('share rejects insufficient permissions and never retries an unknown result',async()=>{
 await assert.rejects(socialHealthRoute('/api/messages/no-id/share','POST',{}, {id:'viewer',role:'viewer'}),/không có quyền/);
 const c=put('connections',{...bsky,id:'share-channel'});saveSecret(c.id,{token:'access',refreshToken:'refresh',expiresAt:Date.now()+999999});const conv=put('conversations',{connectionId:c.id,kind:'comment'}),m=put('messages',{conversationId:conv.id,externalId:parent.uri,shareStatus:'unknown'});
 await assert.rejects(socialHealthRoute('/api/messages/'+m.id+'/share','POST',{}, {id:'owner',role:'owner'}),/kiểm tra bài gốc/);
});
test('comment channel picker includes newly implemented providers and excludes deleted or read-only publishing gateways',()=>{
 const channels=['mastodon','bluesky','tumblr'].map(provider=>({provider,status:'connected'}));channels.push({provider:'facebook',status:'connected',deletedAt:'2026-10-21'});assert.deepEqual(commentChannels(channels).map(c=>c.provider),['mastodon','bluesky','tumblr']);
});
test('user-requested diagnostics invalidate cached workspace data immediately',async()=>{
 const c=put('connections',{id:'health-cached',provider:'zalo_personal',mode:'api',status:'connected',listenerState:'listening'}),revision=stateRevision();
 const report=await socialHealthRoute('/api/connections/'+c.id+'/health','POST',{}, {id:'owner',role:'owner'});assert.ok(stateRevision()>revision);assert.equal(get('connections',c.id).health.checkedAt,report.checkedAt);
});

test('an empty Instagram inbox is not proof that incoming chat works',async()=>{
 const c={id:'empty-ig-inbox',provider:'instagram',accountId:'ig-id',mode:'api',status:'connected'};saveSecret(c.id,{token:'page-token'});
 const report=await checkSocialHealth(c,async url=>url.includes('subscribed_apps')?{data:[{subscribed_fields:['comments','messages']}]}:url.includes('?fields=id,username')?{id:'ig-id',username:'brand'}:{data:[]});
 assert.equal(report.operations.chat.verification,'waiting');assert.match(report.checks.find(x=>x.key==='chat').message,/hội thoại trống/);
});

test('temporary Meta webhook failures remain warnings with successful data reads',async()=>{
 const c={id:'facebook-webhook-warning',provider:'facebook',mode:'api',status:'connected',accountId:'123'};
 saveSecret(c.id,{token:'fixture'});
 const report=await checkSocialHealth(c,async(url,options)=>{
  assert.ok(!options.method||options.method==='GET');
  if(url.includes('subscribed_apps'))throw Object.assign(Error('Temporary failure'),{providerStatus:503});
  if(url.includes('?fields=id,name'))return {id:'123',name:'QA'};
  return {data:[{id:'456'}]};
 });
 assert.equal(report.checks.find(item=>item.key==='webhook').severity,'warning');
 assert.equal(report.operations.comments.verification,'ok');
 assert.match(connectionHealthBadge({...c,connectionCheck:{status:'ok',checkedAt:report.checkedAt},health:report}),/API hoạt động/);
});

test('Zalo profile read uses the active account and separately reports listener health',async()=>{
 const c={id:'zalo-profile-fixture',provider:'zalo_personal',mode:'api',status:'connected',listenerState:'listening'};
 const report=await checkSocialHealth(c,()=>assert.fail('no HTTP gateway'),{zaloProfile:async id=>{
  assert.equal(id,c.id);return {accountId:'123',name:'QA'};
 }});
 assert.deepEqual(report.checks.map(({key,status})=>[key,status]),[['profile','ok'],['chat','ok']]);
});

test('new remote delete and repost operations use provider endpoints and validate acknowledgements',async()=>{
 const {deletePublication}=await import('../server/connectors.mjs');
 const {shareSocialPost}=await import('../server/social-publication-actions.mjs');
 const channel=(provider,accountId='123')=>{
  const c={id:'actions-'+provider,provider,accountId,mode:'api',status:'connected'};
  saveSecret(c.id,{token:'fixture',...(provider==='bluesky'?{refreshToken:'refresh',expiresAt:Date.now()+3600000}:{}),...(provider==='reddit'?{scope:'identity read edit'}:{})});
  return c;
 };
 const mastodon=channel('mastodon');
 await deletePublication(mastodon,{externalId:'42'},async(url,options)=>{
  assert.match(url,/statuses\/42$/);assert.equal(options.method,'DELETE');return {id:'42'};
 });
 await assert.rejects(shareSocialPost(mastodon,'42',async()=>({id:'99'})),{unknown:true});
 assert.deepEqual(await shareSocialPost(mastodon,'42',async(url,options)=>{
  assert.match(url,/statuses\/42\/reblog$/);assert.equal(options.method,'POST');return {id:'99',reblog:{id:'42'}};
 }),{uri:'99'});
 assert.deepEqual(await shareSocialPost(channel('x'),'42',async(url,options)=>{
  assert.match(url,/users\/123\/retweets$/);assert.deepEqual(JSON.parse(options.body),{tweet_id:'42'});return {data:{retweeted:true}};
 }),{uri:'42'});
 await deletePublication(channel('bluesky','did:plc:self'),{externalId:'at://did:plc:self/app.bsky.feed.post/key'},async(url,options)=>{
  assert.match(url,/repo.deleteRecord$/);assert.deepEqual(JSON.parse(options.body),{repo:'did:plc:self',collection:'app.bsky.feed.post',rkey:'key'});return {};
 });
 await deletePublication(channel('tumblr','sample'),{externalId:'42'},async(url,options)=>{
  assert.match(url,/blog\/sample\/post\/delete$/);assert.equal(options.body.get('id'),'42');return {};
 });
 let deleted=false;
 await deletePublication(channel('reddit'),{externalId:'t3_test'},async(url,options)=>{
  if(url.endsWith('/me'))return {id:'123',name:'qa'};
  if(url.includes('/api/info'))return {data:{children:deleted?[]:[{data:{name:'t3_test',author:'qa'}}]}};
  assert.match(url,/api\/del$/);assert.equal(options.body.get('id'),'t3_test');deleted=true;return {};
 });
 assert.equal(deleted,true);
});

test('publication metrics preserve actual zero counts and omit unavailable metrics',async()=>{
 const {publicationMetrics}=await import('../server/social-metrics.mjs');
 for(const [provider,id,payload,expected] of [
  ['facebook','123_456',{likes:{summary:{total_count:2}},comments:{summary:{total_count:0}}},{likes:2,replies:0}],
  ['instagram','456',{like_count:5,comments_count:1},{likes:5,replies:1}],
  ['youtube','abcdefghijk',{items:[{id:'abcdefghijk',statistics:{viewCount:'0',commentCount:'3'}}]},{views:0,replies:3}],
  ['x','456',{data:{id:'456',public_metrics:{like_count:2,retweet_count:3}}},{likes:2,reposts:3}]
 ]){
  const c={id:'metrics-'+provider,provider};saveSecret(c.id,{token:'fixture'});
  assert.deepEqual(await publicationMetrics(c,{externalId:id},async(url,options)=>{
   assert.ok(url.includes(id));assert.equal(options.headers.Authorization,'Bearer fixture');assert.equal(options.method,undefined);return payload;
  }),expected);
 }
});

test('Drive read check uses the token refresh binding and reads only account and folder metadata',async()=>{
 const {checkDriveAccess,driveState}=await import('../server/social-copy.mjs');
 const user={id:'drive-health',role:'owner'};
 saveSecret('drive-'+user.id,{refreshToken:'fixture-refresh',googleClientId:'fixture-id',googleClientSecret:'fixture-client',folderId:'qa-folder'});
 const original=global.fetch;
 try{
  global.fetch=async(url,options)=>{
   if(String(url).startsWith('https://oauth2.googleapis.com/')){
    assert.equal(options.body.get('client_id'),'fixture-id');return Response.json({access_token:'fixture-access'});
   }
   assert.equal(new Headers(options.headers).get('Authorization'),'Bearer fixture-access');
   assert.equal(options.method,undefined);
   return Response.json(String(url).includes('/about?')?{user:{permissionId:'qa'}}:{id:'qa-folder',mimeType:'application/vnd.google-apps.folder'});
  };
  const result=await checkDriveAccess(user);
  assert.equal(result.status,'ok');assert.deepEqual(driveState(user).health,result);
 }finally{global.fetch=original;}
});

test('an older capability report remains dated and no longer controls the channel badge',()=>{
 const checkedAt=new Date().toISOString(),old=new Date(Date.now()-2*86400000).toISOString();
 const c={id:'historical-health',provider:'x',mode:'api',status:'connected',authSessionAt:checkedAt,connectionCheck:{status:'ok',checkedAt},health:{checkedAt:old,checks:[{key:'comments',status:'error',failure:'quota_exhausted'}]}};
 assert.match(socialHealthHTML(c),/Kết quả cũ/);
 assert.match(connectionHealthBadge(c),/API hoạt động/);
 assert.match(socialHealthHTML({...c,mode:'assisted'}),/Kết quả cũ/);
 assert.match(socialHealthHTML({...c,status:'disconnected'}),/Kết quả cũ/);
});

test('simultaneous comment syncs across reconnect use the renewed session and ignore late old data',async()=>{
 const first=put('connections',{id:'sync-reconnect',provider:'blogger',mode:'api',status:'connected',accountId:'blog',authSessionAt:'2026-12-10T07:00:00Z'});
 saveSecret(first.id,{token:'old-fixture'});
 const started=Promise.withResolvers(),response=Promise.withResolvers();
 const waiting=syncComments(first,()=>{started.resolve();return response.promise;});
 await started.promise;
 const next=put('connections',{...first,authSessionAt:'2026-12-11T07:00:00Z'});
 saveSecret(first.id,{token:'new-fixture'});
 let requests=0;
 const latest=syncComments(next,async(url,options)=>{
  requests++;assert.equal(options.headers.Authorization,'Bearer new-fixture');return {items:[]};
 });
 response.resolve({items:[{id:'obsolete'}]});
 assert.equal((await waiting).status,'superseded');
 assert.equal((await latest).status,'ready');
 assert.equal(get('comment_sync',first.id).authSessionAt,next.authSessionAt);
 assert.equal(requests,1);
});
