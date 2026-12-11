import {secret} from './store.mjs';
import {refreshedToken} from './connectors.mjs';
import {extraProfile,extraToken} from './social-extra.mjs';
import {redditRequest} from './reddit-interactions.mjs';
import {blueskyInteraction} from './social-replies.mjs';
import {threadsRepost} from './social-metrics.mjs';

function numericId(value,platform){
 const id=String(value||'');
 if(!/^\d+$/.test(id))throw Error(`ID ${platform} không hợp lệ.`);
 return id;
}
const auth=token=>({Authorization:'Bearer '+token});
const json=(token,value)=>({method:'POST',headers:{...auth(token),'Content-Type':'application/json'},body:JSON.stringify(value)});
const unconfirmed=action=>Object.assign(Error(`Nền tảng chưa xác nhận ${action}. Hãy kiểm tra bài trên nền tảng trước khi thử lại.`),{unknown:true});

export async function deleteExtraPublication(c,p,request){
 const id=String(p.externalId);
 if(c.provider==='bluesky'){
  const record=id.match(/^at:\/\/(did:[\w:%.-]+)\/app\.bsky\.feed\.post\/(?!\.{1,2}$)([\w.~:-]+)$/);
  if(!record||record[1]!==c.accountId)throw Error('Bài Bluesky không thuộc kho của kênh này.');
  await request('https://bsky.social/xrpc/com.atproto.repo.deleteRecord',json(await extraToken(c,request),{repo:record[1],collection:'app.bsky.feed.post',rkey:record[2]}));
 }else if(c.provider==='mastodon'){
  const statusId=numericId(id,'Mastodon');
  const result=await request(`https://mastodon.social/api/v1/statuses/${statusId}`,{method:'DELETE',headers:auth(await extraToken(c,request))});
  if(String(result?.id)!==statusId)throw unconfirmed('xóa bài Mastodon');
 }else if(c.provider==='tumblr'){
  const postId=numericId(id,'Tumblr');
  if(!c.accountId)throw Error('Thiếu ID blog Tumblr.');
  await request(`https://api.tumblr.com/v2/blog/${encodeURIComponent(c.accountId)}/post/delete`,{
   method:'POST',headers:{...auth(await extraToken(c,request)),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({id:postId})
  });
 }else if(c.provider==='reddit'){
  if(!/^t3_[a-z0-9]+$/i.test(id))throw Error('ID bài Reddit không hợp lệ.');
  const scope=secret(c.id).scope;
  const missingScope=()=>Error('Xóa bài Reddit cần quyền edit. Hãy kết nối lại và cấp quyền này.');
  if(scope&&!scope.split(/[ ,]+/).includes('edit'))throw missingScope();
  const lookup=async()=>{
   const {data}=await redditRequest(c,'api/info?'+new URLSearchParams({id}),request);
   if(!Array.isArray(data?.children))throw Error('Reddit chưa trả kết quả tra cứu bài.');
   return data.children.find(row=>row.data?.name===id)?.data;
  };
  const me=await extraProfile(c,request),post=await lookup();
  if(post?.author==='[deleted]')return {ok:true};
  if(!post||post.author?.toLowerCase()!==me.handle.toLowerCase())throw Error('Không xác minh được bài thuộc tài khoản Reddit này.');
  try{await redditRequest(c,'api/del',request,{id});}catch(error){
   if(error.providerStatus===403)throw missingScope();
   throw error;
  }
  const remaining=await lookup().catch(()=>{throw unconfirmed('xóa bài Reddit');});
  if(remaining&&remaining.author!=='[deleted]')throw unconfirmed('xóa bài Reddit');
 }else throw Error('Kênh này chưa hỗ trợ xóa bài qua API.');
 return {ok:true};
}

export async function shareSocialPost(c,externalId,request){
 if(c.provider==='threads')return threadsRepost(c,externalId,request);
 if(c.provider==='bluesky')return blueskyInteraction(c,externalId,'app.bsky.feed.repost',request);
 if(c.provider==='mastodon'){
  const id=numericId(externalId,'Mastodon');
  const result=await request(`https://mastodon.social/api/v1/statuses/${id}/reblog`,{method:'POST',headers:auth(await extraToken(c,request))});
  if(!result?.id||String(result.reblog?.id)!==id)throw unconfirmed('chia sẻ bài Mastodon');
  return {uri:String(result.id)};
 }
 if(c.provider==='x'){
  const id=numericId(externalId,'bài X'),accountId=numericId(c.accountId,'tài khoản X');
  const result=await request(`https://api.x.com/2/users/${accountId}/retweets`,json(await refreshedToken(c,request),{tweet_id:id}));
  if(result?.data?.retweeted!==true)throw unconfirmed('chia sẻ bài X');
  return {uri:id};
 }
 throw Error('Kênh này chưa hỗ trợ chia sẻ qua API.');
}
