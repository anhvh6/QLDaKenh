import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('Chat and Comments payload on a production-sized synthetic fixture',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'chat-payload-'));
 process.env.DATA_DIR=dir;
 process.env.PLAN_REMOTE_CATALOG='0';
 const {db,get,transaction}=await import('../server/store.mjs');
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
 const {inboxSnapshot}=await import('../server/inbox-snapshot.mjs');
 const {commentsSnapshot}=await import('../server/comments-snapshot.mjs');
 const {chatRoute}=await import('../server/chat.mjs');
 const {localCommentContext}=await import('../server/comment-context.mjs');
 const insert=db.prepare('INSERT INTO records(kind,id,data,updated_at) VALUES(?,?,?,?)');
 const owner={id:'qa-owner',role:'owner'},stamp='2026-12-01T00:00:00.000Z';
 const add=(kind,row,at=stamp)=>insert.run(kind,row.id,JSON.stringify(row),at);
 transaction(()=>{
  add('connections',{id:'qa',provider:'facebook',status:'connected',mode:'demo'});
  for(let i=0;i<4350;i++){
   const comment=i<2800,group=i>=2800&&i%5===0;
   add('customers',{id:'person-'+i,name:'Người dùng QA '+i});
   add('conversations',{id:'thread-'+i,kind:comment?'comment':'message',connectionId:'qa',
    customerId:'person-'+i,externalUserId:'external-'+i,threadType:group?1:0,lastAt:stamp,
    unread:i%100===0,status:'open',lastMessage:'Nội dung mẫu '+i,tags:['QA'],
    ...(comment?{postTitle:'Bài đăng QA',postMedia:[{type:'image',url:'https://example.test/'+ 'a'.repeat(1650)}],
     externalCommentId:'comment-'+i,postUrl:'https://example.test/post/'+i}:{}),
    ...(group?{group:{name:'Nhóm QA',members:Array.from({length:12},(_,j)=>({id:'member-'+j,name:'Thành viên '+j,avatar:'https://example.test/'+ 'a'.repeat(200)}))}}:{}),
    platformPins:[{externalId:'pin-'+i,text:'Nội dung được ghim '.repeat(24)}]});
  }
  for(let i=0;i<14847;i++)add('notifications',{id:'notice-'+i,recipientId:owner.id,read:i%500!==0,
   route:'inbox',title:'Thông báo QA '+i,body:'Nội dung thông báo mẫu. '.repeat(7)},new Date(Date.parse(stamp)+1000*i).toISOString());
  for(let i=0;i<250;i++)add('assets',{id:'asset-'+i,name:'Ảnh QA '+i,url:'https://example.test/'+ 'a'.repeat(220)});
  for(let i=0;i<100;i++)add('templates',{id:'template-'+i,name:'Mẫu QA '+i,text:'Nội dung mẫu. '.repeat(25)});
  add('tags',{id:'tag-qa',name:'QA',color:'#abcdef',row:1});
 });
 const comments=commentsSnapshot(owner),inbox=inboxSnapshot(owner);
 const baselines=[[comments,8858145,2800],[inbox,6416025,4350]];
 for(const [state,before,count] of baselines){
  const bytes=Buffer.byteLength(JSON.stringify(state));
  t.diagnostic(state.snapshotView+' '+before+' → '+bytes+' bytes; '+state.notifications.length+' notifications');
  assert.ok(bytes<before*0.4);
  assert.equal(state.conversations.length,count);
  assert.equal(state.notifications.length,80);
  assert.equal(state.notifications.filter(n=>!n.read).length,30);
  assert.equal(state.assets.length,0);
  assert.equal(state.templates.length,0);
  assert.equal(state.tags[0].color,'#abcdef');
 }
 assert.equal(comments.conversations.find(c=>c.id==='thread-0').postMedia,undefined);
 assert.equal(localCommentContext(get('conversations','thread-0')).post.media.length,1);
 const group=inbox.conversations.find(c=>c.id==='thread-2800');
 assert.equal(group.group.members.length,2);
 assert.equal(group.group.memberCount,12);
 assert.equal(group.platformPins,undefined);
 const targeted=inboxSnapshot(owner,{conversationId:'thread-2800'});
 assert.equal(targeted.initialChatWindow.conversation.group.members.length,12);
 assert.equal(targeted.initialChatWindow.conversation.platformPins.length,1);
 const live=await chatRoute('/api/chat/conversations/thread-2805/live','GET',{},owner,new URL('http://example.test/?limit=60'));
 assert.equal(live.conversation.group.members.length,12);
 assert.equal(live.conversation.platformPins.length,1);
 const resources=(user,kind)=>chatRoute('/api/chat/resources','GET',{},user,new URL('http://example.test/?kind='+kind));
 assert.equal((await resources(owner,'media')).assets.length,250);
 assert.equal((await resources(owner,'replies')).templates.length,100);
 add('assets',{id:'channel-only',connectionId:'qa',name:'Ảnh của kênh QA'});
 assert.equal((await resources(owner,'media')).assets.length,251);
 assert.equal((await resources({id:'qa-support',role:'support'},'media')).assets.length,250);
 for(const [channel,index] of [['','idx_conversations_kind_last_at'],["AND json_extract(data,'$.connectionId')='qa'",'idx_conversations_channel_kind_last_at']]){
  const plan=db.prepare(`EXPLAIN QUERY PLAN SELECT id FROM records WHERE kind='conversations' AND json_extract(data,'$.kind')='comment' ${channel} ORDER BY json_extract(data,'$.lastAt') DESC,id LIMIT 50`).all();
  assert.ok(plan.some(row=>row.detail.includes(index)),JSON.stringify(plan));
 }
});
