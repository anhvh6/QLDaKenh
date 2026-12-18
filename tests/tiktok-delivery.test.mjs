import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,truncateSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir=mkdtempSync(join(tmpdir(),'qld-tiktok-'));
process.env.DATA_DIR=dir;
process.env.PLAN_REMOTE_CATALOG='0';
process.env.TIKTOK_CLIENT_KEY='fixture-app';
const {get,put,saveSecret}=await import('../server/store.mjs');
const {publicationPreflight}=await import('../server/publish-preflight.mjs');
const {prepareTikTokReview}=await import('../server/tiktok-review.mjs');
const {publishTikTok,tiktokUploadChunks,tiktokReviewDetails,continuePublish,remote}=await import('../server/connectors.mjs');
const {schedule,tick}=await import('../server/domain.mjs');
const owner={id:'qa',role:'owner'};
const channel=put('connections',{id:'fixture-tiktok',accountId:'fixture-creator',authSessionAt:'fixture-session',provider:'tiktok',name:'TikTok QA',mode:'api',status:'connected'});
saveSecret(channel.id,{token:'fixture-only',scope:'video.publish,video.upload'});
const mib=1024**2,file=join(dir,'uploads','asset_fixture.mp4'),size=64*mib+1,directSize=11_450_305;
mkdirSync(join(dir,'uploads'),{recursive:true});
writeFileSync(file,'');
truncateSync(file,size);
const asset=put('assets',{type:'video',active:true,mime:'video/mp4',url:'/uploads/asset_fixture.mp4'});
const rawCreator={creator_nickname:'Creator QA',creator_avatar_url:'https://example.test/avatar',creator_username:'qa',
 privacy_level_options:['SELF_ONLY','MUTUAL_FOLLOW_FRIENDS'],comment_disabled:false,duet_disabled:true,stitch_disabled:false,max_video_post_duration_sec:60};
const createContent=(video=asset)=>put('contents',{title:'Video QA',caption:'Video nguyên gốc',type:'video',assets:[video.id],channels:[channel.id]});
const direct={mode:'direct',privacy:'MUTUAL_FOLLOW_FRIENDS',comment:true,duet:false,stitch:false,brandContent:true,brandOrganic:false,aigc:true,confirmed:true};
const inbox={mode:'inbox',confirmed:true};
const input=(content,settings)=>({version:content.version,immediate:true,tiktok:{[channel.id]:settings}});
const configure=(content,request,probe=async()=>25)=>prepareTikTokReview(owner,content,channel,content.version,
 (c,p)=>tiktokReviewDetails(c,p,{request,probe}));

test('TikTok uses a single chunk for videos up to 64 MiB',()=>{
 for(const size of [3*mib,directSize,64*mib]){
  assert.deepEqual(tiktokUploadChunks(size),{chunkSize:size,total:1});
 }
});

test('TikTok uses 10 MiB chunks above 64 MiB and carries the remainder in the final chunk',()=>{
 const {chunkSize,total}=tiktokUploadChunks(size);
 assert.equal(chunkSize,10*mib);
 assert.ok(total>=2);
 assert.equal(total,Math.floor(size/chunkSize));
 assert.ok(size-(total-1)*chunkSize<=128*mib);
 assert.deepEqual(tiktokUploadChunks(500*mib),{chunkSize:10*mib,total:50});
});

test('review and scheduler upload a multi-chunk inbox draft and a single-chunk direct post',async()=>{
 const content=createContent(),chunks=[];
 let status='SEND_TO_USER_INBOX',mode='',postInfo;
 const request=async(url,options)=>{
  const path=new URL(url).pathname;
  if(path.endsWith('/creator_info/query/'))return {data:rawCreator};
  if(path.endsWith('/status/fetch/')){
   assert.equal(options.readOnly,true);
   return {data:{status,publicaly_available_post_id:status==='PUBLISH_COMPLETE'?['987654321']:[]}};
  }
  const body=JSON.parse(options.body);
  postInfo=body.post_info;
  mode=path.endsWith('/inbox/video/init/')?'inbox':'direct';
  const expectedSource=mode==='inbox'
   ? {video_size:size,chunk_size:10*mib,total_chunk_count:6}
   : {video_size:directSize,chunk_size:directSize,total_chunk_count:1};
  assert.deepEqual(body.source_info,{source:'FILE_UPLOAD',...expectedSource});
  return {data:{publish_id:'fixture-publish-id',upload_url:'https://example.test/upload'}};
 };
 const review=await configure(content,request);
 assert.equal(review.creator.nickname,'Creator QA');
 assert.equal(review.creator.duetDisabled,true);
 assert.deepEqual(review.creator.privacy,['SELF_ONLY','MUTUAL_FOLLOW_FRIENDS']);
 assert.equal(review.inbox,true);
 assert.equal(publicationPreflight(owner,content,input(content,{...direct,privacy:''})).ok,false);
 assert.equal(publicationPreflight(owner,content,input(content,{...direct,privacy:'SELF_ONLY'})).ok,false);
 assert.equal(publicationPreflight(owner,content,input(content,{...direct,duet:true})).ok,false);
 assert.equal(publicationPreflight(owner,content,input(content,{...inbox,confirmed:false})).ok,false);
 const [draft]=schedule(owner,content.id,input(content,inbox));
 const dispatch={
  send:(c,p)=>publishTikTok(c,p,{request,probe:async()=>25,upload:async(url,options)=>{
   let length=0;
   for await(const chunk of options.body)length+=chunk.length;
   chunks.push([options.headers['Content-Range'],length]);
   return new Response(null,{status:201});
  }}),
  check:(c,p)=>continuePublish(c,p,undefined,request)
 };
 await tick(dispatch);
 assert.equal(mode,'inbox');
 assert.equal(postInfo,undefined);
 const regularChunks=Array.from({length:5},(_,index)=>[`bytes ${index*10*mib}-${(index+1)*10*mib-1}/${size}`,10*mib]);
 assert.deepEqual(chunks,[...regularChunks,[`bytes ${50*mib}-${size-1}/${size}`,14*mib+1]]);
 const waiting=get('publications',draft.id);
 assert.equal(waiting.status,'awaiting_tiktok');
 assert.equal(waiting.publishedAt,null);
 assert.equal(waiting.externalId,undefined);
 assert.throws(()=>schedule(owner,content.id,input(get('contents',content.id),inbox)),/chưa thể đăng lại/);
 status='PUBLISH_COMPLETE';
 put('publications',{...waiting,nextCheckAt:''});
 await tick(dispatch);
 assert.equal(get('publications',draft.id).externalId,'987654321');
 assert.equal(get('publications',draft.id).status,'published');
 chunks.length=0;
 const directFile=join(dir,'uploads','asset_direct.mp4');
 writeFileSync(directFile,'');
 truncateSync(directFile,directSize);
 const directAsset=put('assets',{type:'video',active:true,mime:'video/mp4',url:'/uploads/asset_direct.mp4'});
 const second=createContent(directAsset);
 await configure(second,request);
 const [post]=schedule(owner,second.id,input(second,direct));
 await tick(dispatch);
 assert.equal(get('publications',post.id).status,'published');
 assert.equal(mode,'direct');
 assert.deepEqual(chunks,[[`bytes 0-${directSize-1}/${directSize}`,directSize]]);
 assert.deepEqual(postInfo,{title:second.caption,privacy_level:'MUTUAL_FOLLOW_FRIENDS',
  disable_comment:false,disable_duet:true,disable_stitch:true,brand_content_toggle:true,brand_organic_toggle:false,is_aigc:true});
});

test('TikTok revalidates the creator at dispatch, binds consent to asset revision and shows the pending share cap',async t=>{
 const content=createContent();
 const creator=async()=>({data:rawCreator});
 await configure(content,creator,async()=>90);
 assert.match(publicationPreflight(owner,content,input(content,direct)).issues[0].message,/giới hạn 60 giây/);
 await configure(content,creator);
 const [post]=schedule(owner,content.id,input(content,direct));
 await assert.rejects(publishTikTok(channel,post,{request:async url=>{
  assert.ok(url.endsWith('/creator_info/query/'));
  return {data:{...rawCreator,comment_disabled:true}};
 },probe:async()=>25}),/Tùy chọn tương tác/);
 const draftContent=createContent();
 await configure(draftContent,creator);
 const [draft]=schedule(owner,draftContent.id,input(draftContent,inbox));
 const fetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=fetch;});
 globalThis.fetch=async url=>{
  assert.ok(url.endsWith('/inbox/video/init/'));
  return Response.json({error:{code:'spam_risk_too_many_pending_share'}},{status:403});
 };
 await assert.rejects(publishTikTok(channel,draft,{request:remote,probe:async()=>25}),/5 nháp đang chờ trong 24 giờ/);
 put('assets',{...asset,description:'changed'});
 await assert.rejects(publishTikTok(channel,post,{request:async()=>assert.fail('Unreviewed asset must not upload')}),/xác nhận video/);
});

test('direct post can use a verified origin with an expiring link bound to the asset revision',async t=>{
 const content=put('contents',{...createContent(),assets:[get('assets',asset.id).id]});
 await configure(content,async()=>({data:rawCreator}));
 const [post]=schedule(owner,content.id,input(content,direct));
 process.env.TIKTOK_VERIFIED_MEDIA_ORIGIN='https://example.test';
 t.after(()=>{delete process.env.TIKTOK_VERIFIED_MEDIA_ORIGIN;});
 const {publicMediaFile}=await import('../server/public-media.mjs');
 let mediaPath;
 await publishTikTok(channel,post,{probe:async()=>25,upload:async()=>assert.fail('Expected URL transfer'),request:async(url,options)=>{
  if(url.endsWith('/creator_info/query/'))return {data:rawCreator};
  const {source_info}=JSON.parse(options.body);
  assert.equal(source_info.source,'PULL_FROM_URL');
  const media=new URL(source_info.video_url);
  assert.equal(media.origin,'https://example.test');
  mediaPath=media.pathname;
  assert.equal(publicMediaFile(mediaPath),file);
  return {data:{publish_id:'fixture-pull-post'}};
 }});
 put('assets',{...get('assets',asset.id),active:false});
 assert.equal(publicMediaFile(mediaPath),null);
});
