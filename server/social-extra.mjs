import {hashtagFacets,hashtags,tumblrCaption,hashtagMatches} from '../public/platform-text-rules.js';
import {uploadSocialMedia} from './social-media-upload.mjs';
import {secret,saveSecret} from './store.mjs';
import {createHash} from 'node:crypto';

export const blueskyRecordKey=id=>'qld-'+createHash('sha256').update(id).digest('hex');
const collection='app.bsky.feed.post';
const blueskyReceipt=(uri,handle)=>({externalId:uri,url:`https://bsky.app/profile/${encodeURIComponent(handle)}/post/${uri.split('/').pop()}`});
export async function reconcileBluesky(c,p,remote){
 const token=await extraToken(c,remote);
 const r=await remote('https://bsky.social/xrpc/com.atproto.repo.getRecord?'+new URLSearchParams({repo:c.accountId,collection,rkey:p.blueskyRecordKey}),{headers:bearer(token)});
 if(r.uri!==`at://${c.accountId}/${collection}/${p.blueskyRecordKey}`)return null;
 return blueskyReceipt(r.uri,c.accountId);
}
async function postMastodon(p,token,media,remote){
 const options=post({status:String(p.caption||p.title||''),...(media?{media_ids:media}:{}),visibility:p.visibility==='private'?'private':'public'},token);
 if(p.id)options.headers['Idempotency-Key']=String(p.id);
 const r=await remote('https://mastodon.social/api/v1/statuses',options);
 if(!r.id)throw Object.assign(Error('Mastodon chưa trả mã bài viết; cần đối soát trước khi thử lại.'),{unknown:true});
 return {externalId:String(r.id),url:r.url};
}
export async function continueMastodon(c,p,remote,beforePost=()=>{}){
 const token=await extraToken(c,remote),media=await remote('https://mastodon.social/api/v1/media/'+encodeURIComponent(p.containerId),{headers:bearer(token)});
 if(!media?.url)return null;
 beforePost();
 return postMastodon(p,token,[p.containerId],remote);
}

export const extraProviders={
 reddit:{label:'Reddit',publish:true,delete:true,oauth:true,formats:['text'],hint:'OAuth Reddit với quyền identity, submit, read, vote và edit để xóa bài. Cần ứng dụng API được Reddit cho phép; mặc định đăng lên hồ sơ của bạn.'},
 mastodon:{label:'Mastodon',publish:true,delete:true,oauth:true,formats:['text','image','video'],hint:'Kết nối mastodon.social bằng OAuth, đọc hồ sơ và đăng trạng thái văn bản.'},
 tumblr:{label:'Tumblr',publish:true,delete:true,oauth:true,formats:['text','image','video'],hint:'OAuth Tumblr để xác minh blog và đăng nội dung văn bản.'},
 bluesky:{label:'Bluesky',publish:true,delete:true,formats:['text','image','video'],hint:'Nhập handle và mật khẩu ứng dụng Bluesky tại đây; không dùng mật khẩu đăng nhập chính. Để đọc và gửi tin nhắn, bật quyền truy cập tin nhắn khi tạo mật khẩu ứng dụng.'},
 meta_business:{label:'Meta Business Suite',publish:false,formats:[],hint:'Quản trị doanh nghiệp. Xuất bản qua Facebook Page và Instagram đã cấp quyền.'},
 google_business:{label:'Google Doanh nghiệp',publish:false,formats:[],hint:'Hồ sơ chưa xác minh cần hoàn tất xác minh với Google trước khi tích hợp API.'}
};
export const isExtra=provider=>['reddit','mastodon','tumblr','bluesky'].includes(provider);
const agent='QLDaKenh/2.1 (social account integration)';
const bearer=token=>({Authorization:`Bearer ${token}`,'User-Agent':agent});
const post=(body,token)=>({method:'POST',headers:{...bearer(token),'Content-Type':'application/json'},body:JSON.stringify(body)});
export function assertIdentity(connection,profile){
 const expected=String(connection.expectedAccount||'').toLowerCase().replace(/^@/,'');
 if(expected&&![profile.accountId,profile.handle].some(value=>String(value||'').toLowerCase().replace(/^@/,'')===expected))throw new Error(`Bạn đã đăng nhập sai tài khoản. Kênh này cần ${connection.expectedAccount}.`);
 return profile;
}
const blueskySessions=new Map();
function jwtClaims(token){
 try{return JSON.parse(Buffer.from(String(token).split('.')[1],'base64url').toString());}
 catch{return {};}
}
function blueskySessionError(){
 return Object.assign(Error('Phiên Bluesky không hợp lệ. Kết nối lại bằng mật khẩu ứng dụng Bluesky.'),{reconnectRequired:true});
}
async function blueskyToken(c,request){
 const s=secret(c.id),snapshot=JSON.stringify(s),pending=blueskySessions.get(c.id);
 if(pending?.snapshot===snapshot)return pending.job;
 const access=jwtClaims(s.token),refresh=jwtClaims(s.refreshToken);
 const appPassword=!s.refreshToken&&!access.scope;
 const recoverRefresh=!s.refreshToken&&access.scope==='com.atproto.refresh';
 const refreshToken=recoverRefresh?s.token:s.refreshToken;
 if(!s.token&&!refreshToken)throw blueskySessionError();
 if(!appPassword&&!recoverRefresh&&refreshToken&&access.scope!=='com.atproto.refresh'&&Number(access.exp?access.exp*1000:s.expiresAt)>Date.now()+60000)return s.token;
 const job=(async()=>{
  let session;
  try{
   if(appPassword){
    const identifier=String(c.expectedAccount||c.handle||c.accountId||'').trim().replace(/^@/,'');
    if(!identifier)throw Error('Nhập handle Bluesky trước khi kiểm tra.');
    session=await request('https://bsky.social/xrpc/com.atproto.server.createSession',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier,password:s.token})});
   }else{
    if(!refreshToken||refresh.scope==='com.atproto.access')throw blueskySessionError();
    session=await request('https://bsky.social/xrpc/com.atproto.server.refreshSession',{method:'POST',headers:bearer(refreshToken),readOnly:true});
   }
  }catch(error){
   if(JSON.stringify(secret(c.id))!==snapshot)return blueskyToken(c,request);
   if(/Bad token (?:method|scope)|ExpiredToken|InvalidToken|AuthenticationRequired/i.test([error.providerCode,error.message].join(' '))||error.providerStatus===401)throw blueskySessionError();
   throw error;
  }
  if(JSON.stringify(secret(c.id))!==snapshot)return blueskyToken(c,request);
  if(!session.accessJwt||!session.refreshJwt||!session.did||!session.handle)throw blueskySessionError();
  assertIdentity(c,{accountId:session.did,handle:session.handle});
  if(String(c.accountId||'').startsWith('did:')&&c.accountId!==session.did)throw blueskySessionError();
  const exp=jwtClaims(session.accessJwt).exp;
  saveSecret(c.id,{...s,token:session.accessJwt,refreshToken:session.refreshJwt,expiresAt:Number.isFinite(exp)?exp*1000:Date.now()+90*60000});
  return session.accessJwt;
 })();
 blueskySessions.set(c.id,{snapshot,job});
 try{return await job;}finally{if(blueskySessions.get(c.id)?.job===job)blueskySessions.delete(c.id);}
}
export async function extraToken(c,remote){
 if(c.provider==='bluesky')return blueskyToken(c,remote);
 const s=secret(c.id);
 if(!s.token)throw new Error('Chưa cấp quyền hoặc chưa nhập token của kênh.');
 if(!s.refreshToken||!s.expiresAt||s.expiresAt>Date.now()+60000)return s.token;
 let r;
 if(c.provider==='reddit')r=await remote('https://www.reddit.com/api/v1/access_token',{method:'POST',headers:{'User-Agent':agent,Authorization:`Basic ${Buffer.from(`${process.env.REDDIT_CLIENT_ID||''}:${process.env.REDDIT_CLIENT_SECRET||''}`).toString('base64')}`,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:s.refreshToken})});
 else if(c.provider==='tumblr')r=await remote('https://api.tumblr.com/v2/oauth2/token',{method:'POST',headers:{'User-Agent':agent,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:s.refreshToken,client_id:process.env.TUMBLR_CLIENT_ID||'',client_secret:process.env.TUMBLR_CLIENT_SECRET||''})});
 else return s.token;
 const token=r.access_token||r.accessJwt;if(!token)throw new Error('Nền tảng không trả access token mới. Hãy kết nối lại.');
 saveSecret(c.id,{...s,token,refreshToken:r.refresh_token||r.refreshJwt||s.refreshToken,expiresAt:Date.now()+Number(r.expires_in||5400)*1000});return token;
}
export async function extraProfile(c,remote,token){
 token||=await extraToken(c,remote);let profile;
 if(c.provider==='mastodon'){
  const r=await remote('https://mastodon.social/api/v1/accounts/verify_credentials',{headers:bearer(token)});
  profile={accountId:String(r.id),handle:`${r.username}@mastodon.social`,name:r.display_name||r.username,avatar:r.avatar};
 }else if(c.provider==='reddit'){
  const r=await remote('https://oauth.reddit.com/api/v1/me',{headers:bearer(token)});profile={accountId:String(r.id),handle:r.name,name:r.name};
 }else if(c.provider==='tumblr'){
  const r=await remote('https://api.tumblr.com/v2/user/info',{headers:bearer(token)}),blogs=r.response?.user?.blogs||[];
  const wanted=String(c.expectedAccount||c.accountId||'').replace(/\.tumblr\.com$/,'');
  const blog=wanted?blogs.find(b=>[b.name,b.uuid].includes(wanted)):blogs.find(b=>b.primary)||blogs[0];
  if(!blog)throw new Error('Tài khoản Tumblr không quản lý blog đã chọn.');
  profile={accountId:blog.name,handle:blog.name,name:blog.title||blog.name};
 }else{
  const r=await remote('https://bsky.social/xrpc/com.atproto.server.getSession',{headers:bearer(token)});profile={accountId:r.did,handle:r.handle,name:r.handle};
 }
 if(!profile.accountId||!profile.handle)throw new Error('Nền tảng chưa trả hồ sơ hợp lệ.');
 return assertIdentity(c,profile);
}
export async function publishExtra(c,p,remote){
 if(c.provider==='bluesky'&&p.visibility==='private')throw new Error('Bluesky không hỗ trợ bài riêng tư. Chọn công khai trước khi đăng.');
 if(!['text','image','video'].includes(p.type)||c.provider==='reddit'&&p.type!=='text')throw new Error('Định dạng không được hỗ trợ.');
 const token=await extraToken(c,remote),text=String(p.caption||p.title||'');let r;
 if(c.provider==='mastodon'){
  if(Array.from(text).length>500)throw new Error('Mastodon: nội dung vượt 500 ký tự.');
  if(p.type==='text')return postMastodon(p,token,null,remote);
  const {mediaId}=await uploadSocialMedia(c,p,token,remote,{deferMastodon:true});
  return {containerId:mediaId,mastodonMedia:true,processing:true};
 }
 const media=p.type==='text'?null:await uploadSocialMedia(c,p,token,remote);
 if(c.provider==='bluesky'){
  if([...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)].length>300)throw new Error('Bluesky: nội dung vượt 300 ký tự.');
  const profile=await extraProfile(c,remote,token);
  if(p.blueskyRecordKey&&profile.accountId!==c.accountId)throw Error('Phiên Bluesky không thuộc kênh đã lên lịch. Hãy kết nối lại đúng tài khoản.');
  try{r=await remote('https://bsky.social/xrpc/com.atproto.repo.createRecord',post({repo:profile.accountId,collection,...(p.blueskyRecordKey?{rkey:p.blueskyRecordKey}:{}),record:{$type:collection,text,facets:hashtagFacets(text),...(media?{embed:media}:{}),createdAt:new Date().toISOString()}},token));}
  catch(error){if(error.providerStatus>=500||/RecordAlreadyExists|already exists/i.test(error.providerCode+' '+error.message))error.unknown=true;throw error;}
  if(!r.uri)throw Object.assign(Error('Bluesky chưa trả mã bài viết; cần đối soát.'),{unknown:true});
  return {...blueskyReceipt(r.uri,profile.handle),...(p.type==='video'?{processing:true,socialVerification:true,containerId:r.uri}:{})};
 }
 if(c.provider==='tumblr'){
  r=await remote(`https://api.tumblr.com/v2/blog/${encodeURIComponent(c.accountId)}/posts`,media?{method:'POST',headers:bearer(token),body:media,signal:AbortSignal.timeout(600000)}:post({tags:hashtags(text).join(','),content:[{type:'text',text:tumblrCaption(text)||text,...(!tumblrCaption(text)?{formatting:hashtagMatches(text).map(m=>({start:Array.from(text.slice(0,m.index)).length,end:Array.from(text.slice(0,m.index+m.text.length)).length,type:'link',url:'https://www.tumblr.com/tagged/'+encodeURIComponent(m.tag)}))}:{})}],state:p.visibility==='private'?'private':'published'},token));
  const id=r.response?.id_string||r.response?.id;if(!id)throw new Error('Tumblr chưa trả mã bài viết.');return {externalId:String(id),...(p.type==='video'?{processing:true,socialVerification:true,containerId:String(id)}:{}),url:`https://www.tumblr.com/${encodeURIComponent(c.accountId)}/${id}`};
 }
 if(p.visibility==='private')throw new Error('Reddit không hỗ trợ bài riêng tư qua cổng này.');
 const profile=await extraProfile(c,remote,token),title=String(p.title||text.split('\n')[0]);if(!title.trim()||Array.from(title).length>300)throw Error('Reddit: tiêu đề phải có từ 1 đến 300 ký tự.');
 r=await remote('https://oauth.reddit.com/api/submit',{method:'POST',headers:{...bearer(token),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({api_type:'json',kind:'self',sr:`u_${profile.handle}`,title,text,resubmit:'false'})});
 if(r.json?.errors?.length)throw new Error(r.json.errors.map(x=>x[1]).join(' · '));
 const result=r.json?.data;if(!result?.name)throw new Error('Reddit chưa xác nhận tạo bài.');return {externalId:result.name,url:result.url};
}
