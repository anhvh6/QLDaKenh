import test from 'node:test';
import assert from 'node:assert/strict';
import {unreadCommentCount,visibleComment,commentMatchesTags,commentLikeState} from '../public/comment-presentation.js';
test('comment unread badge excludes private messages, removed comments and unavailable channels',()=>{
 const S={connections:[{id:'live',status:'connected'},{id:'off',status:'disconnected'}],conversations:[{id:'new'},{id:'dm',kind:'message'},{id:'read',unread:false},{id:'removed',remoteDeleted:true},{id:'deleted',deletedAt:'2026-10-20'},{id:'offline',connectionId:'off'}].map(c=>({kind:'comment',connectionId:'live',unread:true,...c}))};
 assert.equal(unreadCommentCount(S),1);assert.deepEqual(S.conversations.filter(c=>visibleComment(S,c)&&c.unread).map(c=>c.id),['new']);S.conversations[0].unread=false;assert.equal(unreadCommentCount(S),0);
});
test('comment tags accept all, a single tag, or any of multiple tags without mixing private-chat tags',()=>{
 const c={tags:['Nhận xét','Đợi lịch']};assert.equal(commentMatchesTags(c,[]),true);assert.equal(commentMatchesTags(c,['Nhận xét']),true);assert.equal(commentMatchesTags(c,['Khách mới']),false);assert.equal(commentMatchesTags(c,['Khách mới','Đợi lịch']),true);assert.equal(commentMatchesTags({},['Nhận xét']),false);
});
test('Like updates count immediately, stays idempotent, and never goes negative',()=>{
 const m={id:'a',liked:false,likeCount:2};const liked=commentLikeState(m,true);assert.equal(liked.likeCount,3);assert.equal(m.likeCount,2);assert.equal(commentLikeState(liked,true).likeCount,3);assert.equal(commentLikeState(liked,false).likeCount,2);assert.equal(commentLikeState({liked:true},false).likeCount,0);
});

import {commentMessageTime,commentGroups,matchesCommentGroup,normalizeCommentSearch,distinctCommentMessages,commentDraftReady,publicCommentTemplates} from '../public/comment-presentation.js';
import {commentPostMedia} from '../public/comment-post-media.js';
import {commentPostText,commentPostMediaHTML,initCommentVideo} from '../public/comment-detail.js';
test('comment message times use Vietnam today, include local time and add the year when it changes',()=>{
 const now='2026-10-20T01:00:00Z';assert.equal(commentMessageTime('2026-10-19T18:30:00Z',now),'01:30');assert.equal(commentMessageTime('2026-10-19T16:30:00Z',now),'23:30 · 19/10');assert.equal(commentMessageTime('2025-12-31T10:00:00Z',now),'17:00 · 31/12/2025');assert.equal(commentMessageTime('bad',now),'');
});
test('original post supports albums, direct videos, Instagram media and YouTube embeds',()=>{
 const media=commentPostMedia({full_picture:'https://cdn.test/cover.jpg',attachments:{data:[{subattachments:{data:[{type:'photo',media:{image:{src:'https://cdn.test/photo.jpg'}}},{type:'video_inline',media:{source:'https://cdn.test/clip.mp4',image:{src:'https://cdn.test/poster.jpg'}}}]}}]}});
 assert.deepEqual(media.map(x=>x.type),['image','video']);assert.equal(media[1].poster,'https://cdn.test/poster.jpg');assert.equal(commentPostMedia({media_type:'VIDEO',media_url:'https://cdn.test/reel.mp4'})[0].type,'video');assert.equal(commentPostMedia({url:'https://www.youtube.com/watch?v=abcdefghijk'})[0].type,'embed');
 assert.deepEqual(commentPostMedia({full_picture:'javascript:alert(1)'}),[]);
 const html=commentPostMediaHTML({media});assert.match(html,/<img /);assert.match(html,/data-comment-video=/);assert.doesNotMatch(html,/<video |<iframe /);assert.doesNotMatch(html,/autoplay/);
 assert.equal(commentPostMediaHTML({media:[{type:'embed',url:'https://evil.test/'}]}),'<div class="comment-post-media"></div>');
});
test('long original text is collapsed with native Show more and safely escaped',()=>{
 const html=commentPostText('a'.repeat(500)+'<script>bad</script>');assert.match(html,/<details class="comment-post-text">/);assert.match(html,/Xem thêm/);assert.match(html,/Thu gọn/);assert.doesNotMatch(html,/<script>/);assert.doesNotMatch(commentPostText('short'),/<details/);
});

test('comment triage groups duplicate IDs, keeps separate channels and searches Vietnamese without accents',()=>{
 const root={id:'root',kind:'comment',connectionId:'fb',externalCommentId:'42',customerId:'person',lastCommentDirection:'incoming',unread:true,lastAt:'2026-12-06',lastMessage:'Đừng quên'};
 const groups=commentGroups([
  root,{...root,id:'duplicate'}, {...root,id:'other-channel',connectionId:'second'},
  {...root,id:'own',externalCommentId:'43',ownComment:true},
  {...root,id:'resolved',externalCommentId:'44',status:'resolved'},
  {...root,id:'removed',externalCommentId:'deleted',remoteDeleted:true},{...root,id:'stale',externalCommentId:'deleted'},
  {...root,id:'fallback',externalCommentId:'45',customerId:null,externalUserId:'abc123',lastCommentDirection:'outgoing',unread:false}
 ],[{id:'person',name:'Huyền Mướp'}],[{id:'fb',status:'connected',name:'Page'},{id:'second',status:'connected'}]);
 const view=(tab,query='',channels=null)=>groups.filter(group=>matchesCommentGroup(group,tab,normalizeCommentSearch(query),[],channels));
 assert.equal(groups.length,5);
 assert.equal(view('pending','huyen muop').length,2);
 assert.equal(view('pending','dung quen',['fb']).length,1);
 assert.equal(view('all').length,5);
 assert.equal(view('all').length,['pending','own','resolved','open'].reduce((sum,tab)=>sum+view(tab).length,0));
 assert.deepEqual(view('open').map(g=>g.latest.id),['fallback']);
 assert.equal(view('unread').length,2);
 assert.equal(view('own')[0].name,'Page');
 assert.equal(view('resolved').length,1);
 assert.equal(view('all','abc123')[0].name,'Khách #abc123');
});

test('duplicate messages collapse by external ID and preserve distinct same-text comments and deletions',()=>{
 const a={id:'a',externalId:'42',text:'same',updatedAt:'2026-12-01'};
 const later={...a,id:'echo',updatedAt:'2026-12-02'};
 const b={...a,id:'b',externalId:'43'};
 assert.deepEqual(distinctCommentMessages([a,later,b]).map(m=>m.id),['echo','b']);
 const deleted={...a,deletedAt:'2026-12-01'};
 assert.deepEqual(distinctCommentMessages([deleted,later,b]).map(m=>m.id),['b']);
});

test('public reply drafts allow an attachment-only send and block blank or in-progress sends',()=>{
 assert.equal(commentDraftReady('  ',[],false),false);
 assert.equal(commentDraftReady('  ',['img'],false),true);
 assert.equal(commentDraftReady('Cảm ơn',[],true),false);
 assert.ok(publicCommentTemplates.every(t=>t.text&&!t.assetIds));
});

test('post media prefers an actual photo, and a broken thumbnail shows the original link',()=>{
 const post={url:'https://www.facebook.com/post',full_picture:'https://cdn.test/cover.jpg',attachments:{data:[{type:'photo',source:'https://www.facebook.com/media',media:{image:{src:'https://cdn.test/photo.jpg'}}}]}};
 assert.equal(commentPostMedia(post)[0].url,'https://cdn.test/photo.jpg');
 const html=commentPostMediaHTML(post);
 assert.match(html,/comment-media-fallback" hidden/);
 assert.match(html,/href="https:\/\/www.facebook.com\/post"/);
 assert.match(html,/data-comment-image-fallback="https:\/\/cdn.test\/cover.jpg"/);
 const listeners=new Map();
 const previous=globalThis.document;
 globalThis.document={addEventListener:(type,listener)=>listeners.set(type,listener)};
 try{
  initCommentVideo();
  const fallback={hidden:true};
  const image={tagName:'IMG',hidden:false,dataset:{commentImageFallback:post.full_picture},closest:selector=>selector==='.comment-post-media-item'?{dataset:{},querySelector:()=>fallback}:null};
  listeners.get('error')({target:image});
  assert.equal(image.src,post.full_picture);
  assert.equal(fallback.hidden,true);
  listeners.get('error')({target:image});
  assert.equal(image.hidden,true);
  assert.equal(fallback.hidden,false);
 }finally{globalThis.document=previous;}
});
