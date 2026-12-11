import {refreshedToken} from './connectors.mjs';
import {secret} from './store.mjs';
import {redditRequest} from './reddit-interactions.mjs';
function counts(values){
 const entries=Object.entries(values).map(([name,value])=>[name,typeof value==='string'&&/^\d+$/.test(value)?Number(value):value]);
 const result=Object.fromEntries(entries.filter(([,value])=>Number.isSafeInteger(value)&&value>=0));
 if(!Object.keys(result).length)throw Error('Nền tảng chưa trả số liệu cho bài này.');
 return result;
}
export async function publicationMetrics(c,p,request){
 if(!p.externalId)throw Error('Bài chưa có ID trên nền tảng.');
 const id=String(p.externalId);
 if(['facebook','instagram'].includes(c.provider)){
  if(!/^\d+(?:_\d+)?$/.test(id))throw Error('ID bài Meta không hợp lệ.');
  const facebook=c.provider==='facebook',fields=facebook?'likes.limit(0).summary(true),comments.limit(0).summary(true),shares':'like_count,comments_count';
  const data=await request(`https://graph.facebook.com/${c.apiVersion||process.env.META_GRAPH_VERSION||'v25.0'}/${id}?`+new URLSearchParams({fields}),{headers:{Authorization:'Bearer '+secret(c.id).token}});
  return counts(facebook?{likes:data.likes?.summary?.total_count,replies:data.comments?.summary?.total_count,shares:data.shares?.count}:{likes:data.like_count,replies:data.comments_count});
 }
 if(c.provider==='youtube'){
  if(!/^[\w-]{11}$/.test(id))throw Error('ID video YouTube không hợp lệ.');
  const data=await request('https://www.googleapis.com/youtube/v3/videos?'+new URLSearchParams({id,part:'statistics'}),{headers:{Authorization:'Bearer '+await refreshedToken(c,request)}});
  const stats=data.items?.find(item=>item.id===id)?.statistics;
  return counts({views:stats?.viewCount,likes:stats?.likeCount,replies:stats?.commentCount});
 }
 if(c.provider==='x'){
  if(!/^\d+$/.test(id))throw Error('ID bài X không hợp lệ.');
  const data=await request(`https://api.x.com/2/tweets/${id}?tweet.fields=public_metrics`,{headers:{Authorization:'Bearer '+await refreshedToken(c,request)}});
  const stats=data.data?.id===id?data.data.public_metrics:null;
  return counts({views:stats?.impression_count,likes:stats?.like_count,replies:stats?.reply_count,reposts:stats?.retweet_count,quotes:stats?.quote_count,bookmarks:stats?.bookmark_count});
 }
 if(c.provider==='threads'){
  if(!/^\d+$/.test(p.externalId))throw Error('ID Threads không hợp lệ.');
  const r=await request(`https://graph.threads.net/v1.0/${p.externalId}/insights?metric=views,likes,replies,reposts,quotes,shares`,{headers:{Authorization:'Bearer '+secret(c.id).token}});
  if(!Array.isArray(r.data)||!r.data.length)throw Error('Threads chưa trả số liệu cho bài này.');
  return Object.fromEntries(r.data.filter(m=>['views','likes','replies','reposts','quotes','shares'].includes(m.name)&&Number.isFinite(m.values?.[0]?.value)).map(m=>[m.name,m.values[0].value]));
 }
 if(c.provider==='reddit'){
  if(!/^t3_[a-z0-9]+$/i.test(p.externalId))throw Error('ID Reddit không hợp lệ.');
  const r=await redditRequest(c,'api/info?'+new URLSearchParams({id:p.externalId}),request),d=r?.data?.children?.find(t=>t.data?.name===p.externalId)?.data;
  if(!d)throw Error('Reddit không trả bài này.');
  return Object.fromEntries(Object.entries({score:d.score,upvoteRatio:d.upvote_ratio,replies:d.num_comments,crossposts:d.num_crossposts}).filter(([,v])=>Number.isFinite(v)));
 }
 throw Error('Chưa hỗ trợ số liệu cho nền tảng này.');
}
export async function threadsRepost(c,id,request){
 if(!/^\d+$/.test(id))throw Error('ID Threads không hợp lệ.');
 const r=await request(`https://graph.threads.net/v1.0/${id}/repost`,{method:'POST',headers:{Authorization:'Bearer '+secret(c.id).token}});
 if(!r?.id)throw Object.assign(Error('Threads chưa xác nhận Repost. Kiểm tra trên nền tảng trước khi thử lại.'),{unknown:true});
 return {uri:String(r.id)};
}
