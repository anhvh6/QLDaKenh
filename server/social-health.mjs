import {socialOperations,socialOperationLabels} from '../public/social-capabilities.js';
import {get,put,secret,now,audit} from './store.mjs';
import {remote,testConnection} from './connectors.mjs';
import {socialChatRequest} from './social-chat.mjs';
import {shareSocialPost} from './social-publication-actions.mjs';
import {permission,fail} from './domain.mjs';
import {assertChannel} from './taophacdo.mjs';
import {publicationMetrics} from './social-metrics.mjs';
import {metaConversationAccount} from './meta-chat-identity.mjs';
import {connectionCheckMessage,connectionFailure,invalidateConnectionHealth,recordConnectionCheck} from './connection-health.mjs';
import {syncComments,commentProviders,commentSyncSummary} from './comments.mjs';
import {probeZaloAccount} from './zalo.mjs';
const locks=new Map();
export async function checkSocialHealth(c,send=remote,{profileOnly=false,zaloProfile=probeZaloAccount}={}){
 const lockKey=JSON.stringify([c.id,c.authSessionAt,profileOnly]);
 if(locks.has(lockKey))return locks.get(lockKey);
 const deadline=AbortSignal.timeout(45000);
 const request=(url,options={})=>send(url,{...options,signal:AbortSignal.any([deadline,options.signal||AbortSignal.timeout(8000)])});
 const job=(async()=>{
 const operations=socialOperations[c.provider]||{},checks=[],s=secret(c.id),headers={Authorization:`Bearer ${s.token}`};
 let identity;
 const probe=async(key,fn)=>{
  try{const result=await fn();checks.push({key,status:'ok'});return result;}
  catch(error){
   const failure=connectionFailure(error,c.provider);
   checks.push({key,status:'error',failure,checkedAt:now(),message:connectionCheckMessage(c,error),
    ...(key==='webhook'&&failure==='temporary_error'?{severity:'warning'}:{})});
   if(key==='profile')recordConnectionCheck(c,error);
  }
 };
 if(c.mode!=='api'||c.status==='disconnected'){
  checks.push({key:'profile',status:'waiting',message:'Kênh chưa được xác thực API.'});
 }else if(c.provider==='zalo_personal'){
  const listening=c.status==='connected'&&c.listenerState==='listening';
  if(!listening){
   checks.push({key:profileOnly?'profile':'chat',status:'error',message:connectionCheckMessage(c,c.listenerError||'Bộ nhận tin Zalo chưa hoạt động. Hãy kết nối lại bằng mã QR.')});
  }else{
   identity=await probe('profile',()=>zaloProfile(c.id));
   if(!profileOnly)checks.push({key:'chat',status:identity?'ok':'waiting',message:identity?'Đang nhận tin qua phiên Zalo.':'Chưa xác minh được phiên nhận tin Zalo.'});
  }
 }else if(!profileOnly&&c.status!=='connected'){
  checks.push({key:'profile',status:'waiting',message:'Kênh chưa được xác thực API.'});
 }else{
  identity=await probe('profile',()=>testConnection(c,request,{subscribe:profileOnly}));
  headers.Authorization=`Bearer ${secret(c.id).token}`;
  if(checks[0]?.status==='ok'&&!profileOnly){
  if(['mastodon','bluesky'].includes(c.provider))await probe('chat',async()=>{
   const result=await socialChatRequest(c,'GET',c.provider==='mastodon'?'conversations?limit=1':'chat.bsky.convo.listConvos?limit=1',null,request);
   if(!Array.isArray(c.provider==='bluesky'?result.convos:result))throw Error('Nền tảng chưa trả danh sách hội thoại hợp lệ.');
  });
  if(c.provider==='tiktok'){
   const limitation=await probe('publish_access',async()=>{
    const r=await request('https://open.tiktokapis.com/v2/post/publish/creator_info/query/',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}',readOnly:true});
    const info=r.data||{};if(!info.creator_username||!Array.isArray(info.privacy_level_options)||!info.privacy_level_options.length)throw Error('TikTok chưa trả thông tin quyền đăng video.');
    identity={...identity,handle:'@'+info.creator_username.replace(/^@/,''),name:info.creator_nickname||identity?.data?.user?.display_name};
    const sandbox=String(process.env.TIKTOK_CLIENT_KEY||'').startsWith('sb');
    return sandbox?'Đang dùng TikTok Sandbox. Chỉ kiểm thử riêng tư; chưa xác minh quyền đăng công khai của ứng dụng Production.'
     :!info.privacy_level_options.includes('PUBLIC_TO_EVERYONE')?'Tài khoản chưa cho phép đăng công khai. Quyền hiển thị hiện có: '+info.privacy_level_options.join(', '):'';
   });
   if(limitation)Object.assign(checks.at(-1),{status:'waiting',message:limitation});
   checks.push({key:'comments',status:'waiting',message:'Chưa kết nối Organic API cho đọc, trả lời và Like bình luận. Quyền video.publish không bao gồm bình luận.'},{key:'chat',status:'waiting',message:'Chưa kết nối Business Messaging API cho nhận và trả lời chat TikTok.'});
  }
  if(c.provider==='threads')await probe('metrics',async()=>{const posts=await request(`https://graph.threads.net/v1.0/${encodeURIComponent(c.accountId)}/threads?fields=id&limit=1`,{headers});if(!posts.data?.[0]?.id)throw Error('Chưa có bài để kiểm tra số liệu.');await publicationMetrics(c,{externalId:posts.data[0].id},request);});
  if(c.provider==='reddit')await probe('comments',async()=>{const {redditRequest}=await import('./reddit-interactions.mjs');await redditRequest(c,'user/'+encodeURIComponent(c.expectedAccount||c.remoteName||c.name.replace(/^u\//,''))+'/submitted?limit=1',request);});
  if(['facebook','instagram'].includes(c.provider)){
   const base=`https://graph.facebook.com/${c.apiVersion||process.env.META_GRAPH_VERSION||'v25.0'}`,root=base+'/'+encodeURIComponent(c.accountId);
   await probe('webhook',async()=>{const r=await request(root+'/subscribed_apps?fields=subscribed_fields',{headers});const fields=new Set((r.data||[]).flatMap(x=>x.subscribed_fields||[])),required=c.provider==='facebook'?['feed','messages']:['comments','messages'];if(!required.every(f=>fields.has(f)))throw new Error('Webhook chưa đăng ký đủ trường: '+required.filter(f=>!fields.has(f)).join(', '));});
   const found=await probe('comments',async()=>{
    const posts=await request(root+(c.provider==='facebook'?'/feed?fields=id&limit=1':'/media?fields=id&limit=1'),{headers});
    if(!posts.data?.[0]?.id)return false;
    await request(base+'/'+encodeURIComponent(posts.data[0].id)+'/comments?fields=id&limit=1',{headers});
    return true;
   });
   if(found===false)Object.assign(checks.at(-1),{status:'waiting',message:'Chưa có bài để kiểm tra quyền đọc bình luận.'});
   const chat=await probe('chat',()=>request(base+'/'+encodeURIComponent(metaConversationAccount(c))+'/conversations?fields=id&limit=1'+(c.provider==='instagram'?'&platform=instagram':''),{headers}));
   if(c.provider==='instagram'&&Array.isArray(chat?.data)&&!chat.data.length)Object.assign(checks.at(-1),{status:'waiting',message:'Meta trả danh sách hội thoại trống. Chưa xác minh chiều nhận chat; kiểm tra quyền truy cập tin nhắn của công cụ kết nối và tin nhắn đang chờ trên Instagram.'});
  }else if(c.provider==='x'){
   const post=await probe('comments',async()=>{
    const timeline=await request(`https://api.x.com/2/users/${encodeURIComponent(c.accountId)}/tweets?max_results=5&tweet.fields=conversation_id`,{headers});
    const id=timeline.data?.[0]?.conversation_id||timeline.data?.[0]?.id;
    if(!id)return false;
    await request('https://api.x.com/2/tweets/search/recent?'+new URLSearchParams({query:'conversation_id:'+id,max_results:'10'}),{headers});
    return true;
   });
   if(post===false)Object.assign(checks.at(-1),{status:'waiting',message:'Chưa có bài để kiểm tra quyền đọc phản hồi trên X.'});
  }
  else if(c.provider==='youtube')await probe('comments',()=>request(`https://www.googleapis.com/youtube/v3/commentThreads?part=id&allThreadsRelatedToChannelId=${encodeURIComponent(c.accountId)}&maxResults=1`,{headers}));
  else if(c.provider==='threads')await probe('comments',async()=>{const posts=await request(`https://graph.threads.net/v1.0/${encodeURIComponent(c.accountId)}/threads?fields=id&limit=1`,{headers});if(posts.data?.[0]?.id)await request(`https://graph.threads.net/v1.0/${encodeURIComponent(posts.data[0].id)}/replies?fields=id&limit=1`,{headers});else throw new Error('Chưa có bài Threads để kiểm tra quyền đọc phản hồi.');});
  else if(c.provider==='bluesky')await probe('comments',()=>request('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?'+new URLSearchParams({actor:c.accountId,limit:'1'})));
  else if(c.provider==='mastodon')await probe('comments',()=>request(`https://mastodon.social/api/v1/accounts/${encodeURIComponent(c.accountId)}/statuses?limit=1`));
  else if(c.provider==='tumblr')await probe('comments',async()=>{
   const data=await request(`https://api.tumblr.com/v2/blog/${encodeURIComponent(c.accountId)}/notifications?rollups=false&types%5B%5D=reply`,{headers});
   if(!Array.isArray(data.response?.notifications))throw Error('Tumblr chưa trả danh sách thông báo phản hồi.');
  });
  else if(c.provider==='blogger'){
   const found=await probe('comments',async()=>{
    const root=`https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(c.accountId)}/posts`;
    const posts=await request(root+'?maxResults=1&fetchBodies=false',{headers});
    if(!posts.items?.[0]?.id)return false;
    await request(root+'/'+encodeURIComponent(posts.items[0].id)+'/comments?maxResults=1',{headers});
    return true;
   });
   if(found===false)Object.assign(checks.at(-1),{status:'waiting',message:'Chưa có bài Blogger để kiểm tra quyền đọc bình luận.'});
  }
  else if(c.provider==='devto')await probe('comments',()=>request('https://dev.to/api/articles/me?per_page=1',{headers:{'api-key':s.token}}));
 }
 }
 if(checks[0]?.status==='ok'&&identity)recordConnectionCheck(c,null,'profile',identity);
 const report={checkedAt:now(),checks,operations:Object.fromEntries(Object.keys(socialOperationLabels).map(key=>[key,{implemented:!!operations[key],verification:checks.find(x=>x.key===key)?.status||(operations[key]?'not_tested':'unsupported')}]))};
 return report;
 })();locks.set(lockKey,job);try{return await job;}finally{locks.delete(lockKey);}
}
export async function socialHealthRoute(path,method,input,user){
 const metric=path.match(/^\/api\/publications\/([^/]+)\/metrics$/);
 if(metric&&method==='POST'){
  permission(user,'content');const p=get('publications',metric[1]),c=p&&get('connections',p.connectionId);if(!p||p.deletedAt||!c||c.deletedAt)fail('Không tìm thấy bài.',404);assertChannel(user,c.id);
  if(p.status!=='published'||c.status!=='connected')fail('Cần bài đã đăng và kênh đã kết nối.');
  const metrics={values:await publicationMetrics(c,p,remote),checkedAt:now()};put('publications',{...get('publications',p.id),metrics});return metrics;
 }
 const match=path.match(/^\/api\/connections\/([^/]+)\/(health|test|sync)$/);
 if(match&&method==='POST'){
  if(user.role!=='owner')fail('Cần quyền chủ hệ thống.',403);
  const c=get('connections',match[1]);if(!c||c.deletedAt)fail('Kênh không tồn tại.',404);
  if(c.mode!=='api'||c.status==='disconnected')fail('Hãy kết nối kênh trước khi kiểm tra API.');
  if(match[2]==='sync'){
   if(c.status!=='connected'||!commentProviders.has(c.provider))fail('Kênh này chưa có đường đồng bộ bình luận.');
   const sync=await syncComments(c);
   const syncStatus=commentSyncSummary(c,sync);
   return {status:syncStatus?.status||sync.status,syncStatus,message:syncStatus?.error||(sync.status==='superseded'?'Phiên kênh đã thay đổi. Hãy đồng bộ lại.':'Đã đồng bộ bình luận từ nền tảng.')};
  }
  const profileOnly=match[2]==='test';
  const result=await checkSocialHealth(c,remote,{profileOnly}),current=get('connections',c.id);
  if(!profileOnly&&current&&!current.deletedAt&&current.status===c.status&&current.provider===c.provider&&current.mode===c.mode&&current.authSessionAt===c.authSessionAt){
   put('connections',{...current,health:result});
   invalidateConnectionHealth();
  }
  audit(user.id,'connection_health_checked',c.id);
  if(profileOnly){
   const profile=result.checks[0];
   if(profile.status!=='ok')fail(profile.message,502);
   return {ok:true,connectionCheck:current?.connectionCheck,message:'Đã đọc thông tin tài khoản qua API.'};
  }
  return {...result,connectionCheck:current?.connectionCheck};
 }
 const share=path.match(/^\/api\/messages\/([^/]+)\/share$/);
 if(share&&method==='POST'){
  permission(user,'inbox');const m=get('messages',share[1]),conv=m&&get('conversations',m.conversationId),c=conv&&get('connections',conv.connectionId);
  if(!m||m.deletedAt||!conv||conv.kind!=='comment'||!c||c.deletedAt)fail('Không tìm thấy bình luận.',404);assertChannel(user,c.id);
  if(c.status!=='connected'||!socialOperations[c.provider]?.share)fail('Kênh chưa hỗ trợ chia sẻ bình luận qua API.');
  if(m.sharedExternalId)return {id:m.sharedExternalId,alreadyShared:true};
  if(['sending','unknown'].includes(m.shareStatus))fail('Đang chia sẻ hoặc cần kiểm tra bài gốc trước khi thử lại.',409);
  put('messages',{...m,shareStatus:'sending'});
  try{const result=await shareSocialPost(c,m.externalId,remote);
  put('messages',{...get('messages',m.id),sharedExternalId:result.uri,shareStatus:'accepted'});audit(user.id,'comment_shared',m.id);return {id:result.uri};}
  catch(error){put('messages',{...get('messages',m.id),shareStatus:error.unknown?'unknown':'failed'});throw error;}
 }
}
