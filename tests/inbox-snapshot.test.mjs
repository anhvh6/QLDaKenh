import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
mkdirSync('test-data',{recursive:true});process.env.DATA_DIR=mkdtempSync(join(resolve('test-data'),'inbox-snapshot-'));process.env.PLAN_REMOTE_CATALOG='0';
const {put,get,db,chatMessageRevision}=await import('../server/store.mjs');
const {inboxSnapshot,inboxRevision}=await import('../server/inbox-snapshot.mjs');
const {conversationPage}=await import('../server/conversation-page.mjs');
const {chatRoute}=await import('../server/chat.mjs');
const {unreadNavigation}=await import('../server/unread-navigation.mjs');
const owner={id:'owner',role:'owner'},staff={id:'staff',role:'support'};
for(const id of ['a','b']){
 put('connections',{id,provider:'zalo_personal',mode:'demo',status:'connected'});
 put('customers',{id:'p'+id,name:id});
 put('conversations',{id:'c'+id,kind:'message',customerId:'p'+id,connectionId:id,lastAt:id==='a'?'2026-10-24T00:00:00Z':'2026-10-23T00:00:00Z',postMedia:[{url:'POST-MEDIA-ONLY'}]});
}
put('conversations',{id:'cc',kind:'comment',customerId:'pa',connectionId:'a',unread:true,lastAt:'2026-10-24T00:00:00Z',postTitle:'POST-TITLE-ONLY',lastMessage:'COMMENT-PREVIEW-ONLY'});put('conversation_care',{id:'cc',stage:'NEW'});
put('team_members',{id:'tm',teamId:'t',userId:staff.id});put('channel_teams',{id:'ct',teamId:'t',connectionId:'a'});
test('inbox is independent of publishing; bounded initial messages obey channel scope',()=>{
 for(let i=0;i<100;i++)put('messages',{id:'a'+i,conversationId:'ca',text:'Hello',createdAt:new Date(1700000000000+i*1000).toISOString()});
 put('messages',{id:'private',conversationId:'cb',text:'PRIVATE-MESSAGE'});
 const rev=inboxRevision();for(let i=0;i<1000;i++)put('contents',{id:'post'+i,caption:'PUBLISH-ONLY'.repeat(100)});assert.equal(inboxRevision(),rev);
 const state=inboxSnapshot(staff,{revision:'r',users:[]});assert.equal(state.inboxCompact,true);assert.deepEqual(state.conversations.map(c=>c.id).sort(),['ca','cc']);assert.equal(state.initialChatWindow.messages.length,60);assert.equal(state.initialChatWindow.hasMore,true);assert.equal(state.messages.length,0);assert.equal(state.contents.length,0);assert.equal(state.publications.length,0);
 const targeted=inboxSnapshot(owner,{revision:'r',users:[],conversationId:'cb'});assert.equal(targeted.initialChatWindow.conversationId,'cb');assert.deepEqual(targeted.initialChatWindow.messages.map(m=>m.id),['private']);
 assert.equal(inboxSnapshot(staff,{revision:'r',users:[],conversationId:'cb'}).initialChatWindow.conversationId,'ca');
 assert.ok(!JSON.stringify(state).includes('PRIVATE-MESSAGE'));assert.ok(!JSON.stringify(state).includes('POST-MEDIA-ONLY'));assert.ok(!JSON.stringify(state).includes('PUBLISH-ONLY'));const comment=state.conversations.find(c=>c.id==='cc');assert.equal(comment?.kind,'comment');assert.equal(comment.unread,true);assert.ok(!JSON.stringify(state).includes('POST-TITLE-ONLY'));assert.ok(!JSON.stringify(state).includes('COMMENT-PREVIEW-ONLY'));assert.ok(!(state.conversationCare||[]).some(r=>r.id==='cc'));
 put('channel_teams',{...get('channel_teams','ct'),connectionId:'b'});assert.notEqual(inboxRevision(),rev);assert.deepEqual(inboxSnapshot(staff,{users:[]}).initialChatWindow.messages.map(m=>m.id),['private']);
});
test('revision counters track raw edits, moves and deletes, including rollback',()=>{
 put('messages',{id:'move',conversationId:'ca',text:'Before'});const a=chatMessageRevision('ca'),b=chatMessageRevision('cb');
 db.prepare("UPDATE records SET data=json_set(data,'$.conversationId','cb','$.text','After') WHERE id='move' AND kind='messages'").run();assert.equal(chatMessageRevision('ca'),a+1);assert.equal(chatMessageRevision('cb'),b+1);
 db.exec('BEGIN');put('messages',{id:'temporary',conversationId:'cb'});db.exec('ROLLBACK');assert.equal(chatMessageRevision('cb'),b+1);
 db.prepare("DELETE FROM records WHERE id='move' AND kind='messages'").run();assert.equal(chatMessageRevision('cb'),b+2);
});
test('unchanged live poll does not parse historical message payloads',async()=>{
 const route=since=>chatRoute('/api/chat/conversations/ca/live','GET',{},owner,new URL('https://test/?limit=60'+(since?'&since='+since:'')));
 const first=await route();const parse=JSON.parse;let reads=0;JSON.parse=(s,...args)=>{if(String(s).includes('"conversationId":"ca"'))reads++;return parse(s,...args);};
 try{assert.equal((await route(first.revision)).unchanged,true);assert.equal(reads,0);}finally{JSON.parse=parse;}
 put('messages',{...get('messages','a0'),text:'Edited'});assert.notEqual((await route(first.revision)).revision,first.revision);
});

test('Chat defaults to active channels and restores opted-in histories, queues and search',async()=>{
 const epoch='1970-01-01T00:00:00.000Z',recent='2026-12-13T12:00:00Z',older='2026-12-12T12:00:00Z';
 put('connections',{id:'offline',name:'Kênh fixture ngoại tuyến',provider:'zalo_personal',status:'disconnected'});
 put('connections',{id:'failed',provider:'facebook',status:'error'});
 put('connections',{id:'stopped',provider:'zalo_personal',status:'connected',listenerState:'stopped'});
 for(const c of [
  {id:'unsynced-copy',connectionId:'a',externalUserId:'same-thread',lastAt:epoch},
  {id:'older-unread',connectionId:'a',lastAt:older,lastMessage:'Tin cũ',pinned:true,unread:true,waitingSince:older},
  {id:'latest-read',connectionId:'a',externalUserId:'same-thread',lastAt:recent,lastMessage:'Tin mới'},
  {id:'unsynced-online',connectionId:'a'},
  {id:'offline-history',connectionId:'offline',lastAt:'2026-12-13T11:00:00Z',lastMessage:'Lịch sử cũ',unread:true,waitingSince:older},
  {id:'unsynced-offline',connectionId:'offline',lastAt:epoch,pinned:true,unread:true,waitingSince:older},
  {id:'error-history',connectionId:'failed',lastAt:recent,lastMessage:'Kênh lỗi',unread:true},
  {id:'stopped-history',connectionId:'stopped',lastAt:recent,lastMessage:'Listener đã dừng',unread:true},
 ])put('conversations',{kind:'message',customerId:'pa',...c});
 put('messages',{id:'latest-test-message',conversationId:'latest-read',text:'Tin mới',createdAt:recent});
 put('messages',{id:'offline-message',conversationId:'offline-history',text:'Nội dung chỉ có trong lịch sử',createdAt:older});
 put('staff_handoffs',{id:'offline-task',source:'mention',conversationId:'offline-history',assignedStaffId:owner.id,status:'open'});
 put('chat_reminders',{id:'offline-reminder',conversationId:'offline-history',status:'pending',dueAt:new Date(Date.now()+3600000).toISOString()});
 const options={users:[],revision:'empty-fixture'};
 assert.equal(inboxSnapshot(owner,options).initialChatWindow.conversationId,'latest-read');
 const page=(params={},user=owner)=>conversationPage(inboxSnapshot(user,{...options,listBase:true}),new URLSearchParams(params));
 const save=connectionIds=>chatRoute('/api/chat/filter-preferences','POST',{filters:{connectionIds}},owner);
 const checkPage=(ids,counts)=>{
  const {conversationPage:result}=page();
  assert.deepEqual(result.ids,ids);
  assert.equal(result.total,ids.length);
  assert.deepEqual(result.counts,{all:ids.length,...counts});
  assert.equal(unreadNavigation(owner,'fixture').inbox,counts.unread);
  assert.equal(unreadNavigation(owner,'fixture').comments,1);
  for(const [tab,count] of Object.entries(counts))assert.equal(page({tab}).conversationPage.total,count,tab);
 };
 const activeIds=['latest-read','older-unread','ca','cb','unsynced-online'];
 const defaultCounts={unread:1,'action-needed':0,scheduled:0,'waiting-reply':1};
 checkPage(activeIds,defaultCounts);
 assert.deepEqual(page().initialChatWindow.messages.map(m=>m.id),['latest-test-message']);
 const q='noi dung chi co trong lich su';
 assert.equal(page({q}).conversationPage.total,0);
 const direct=page({conversation:'offline-history'});
 assert.deepEqual(direct.conversationPage.ids,activeIds);
 assert.equal(direct.initialChatWindow.conversationId,'offline-history');
 assert.deepEqual(direct.initialChatWindow.messages.map(m=>m.id),['offline-message']);
 assert.equal(inboxSnapshot(owner,{...options,conversationId:'offline-history'}).initialChatWindow.conversationId,'offline-history');
 assert.ok(!page({conversation:'offline-history'},staff).conversations.some(c=>c.id==='offline-history'));
 const window=page({conversation:'unsynced-offline'}).initialChatWindow;
 assert.equal(window.conversationId,'unsynced-offline');
 assert.deepEqual(window.messages,[]);
 const live=await chatRoute('/api/chat/conversations/unsynced-offline/live','GET',{},owner,new URL('https://test/?limit=60'));
 assert.deepEqual(live.messages,[]);
 await save(['a','b','offline']);
 checkPage(['latest-read','offline-history','older-unread','ca','cb','unsynced-offline','unsynced-online'],
  {unread:3,'action-needed':1,scheduled:1,'waiting-reply':3});
 assert.deepEqual(page({q}).conversationPage.ids,['offline-history']);
 assert.deepEqual((await chatRoute('/api/chat/filter-preferences','GET',{},owner)).filters.connectionIds,['a','b','offline']);
 await save(['failed','stopped']);
 assert.deepEqual(page().conversationPage.ids.sort(),['error-history','stopped-history']);
 await save([]);
 assert.equal(page().conversationPage.total,0);
 await save(null);
 checkPage(activeIds,defaultCounts);
 assert.equal(page({q}).conversationPage.total,0);
 assert.ok(get('conversations','unsynced-copy'));
 assert.ok(get('conversations','offline-history'));
 assert.equal(get('connections','offline').status,'disconnected');
});
