import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {brotliDecompressSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const dir=mkdtempSync(join(tmpdir(),'chat-comments-fixture-'));
process.env.DATA_DIR=dir;
process.env.PLAN_REMOTE_CATALOG='0';
delete process.env.SUPABASE_URL;
const {db,put,get,all,saveSecret,transaction}=await import('../server/store.mjs');
const {server}=await import('../server/index.mjs');
const serve=server.listeners('request')[0];
let cookie,csrf;
after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});

function transport(url,{method='GET',payload,token,session=true,loginCookie=cookie}={}){
 const req=Readable.from(payload===undefined?[]:[Buffer.from(JSON.stringify(payload))]);
 Object.assign(req,{url,method,headers:{'accept-encoding':'br',...(session&&loginCookie?{cookie:loginCookie,'x-csrf-token':csrf}:{}),
  ...(token?{authorization:'Bearer '+token}:{})}});
 const res=Object.assign(new EventEmitter(),{
  req,headers:new Headers(),statusCode:200,
  setHeader(name,value){this.headers.set(name,value);},
  getHeader(name){return this.headers.get(name);},
  writeHead(status,headers){this.statusCode=status;for(const [name,value] of Object.entries(headers))this.setHeader(name,value);}
 });
 return {req,res};
}
async function request(url,options,status=200){
 const {req,res}=transport(url,options),start=performance.now();
 const done=new Promise(resolve=>{
  res.end=bytes=>{
   const ms=performance.now()-start;
   res.emit('finish');
   const text=(res.getHeader('Content-Encoding')==='br'?brotliDecompressSync(bytes):bytes).toString();
   resolve({data:JSON.parse(text),ms:+ms.toFixed(1),bytes:Buffer.byteLength(text),wireBytes:bytes.length});
  };
 });
 await serve(req,res);
 const result=await done;
 assert.equal(res.statusCode,status,result.data.error);
 return {...result,headers:res.headers};
}
const state=(view,params={})=>request('/api/state?'+new URLSearchParams({view,list:'1',...params}));
const live=id=>request('/api/chat/conversations/'+id+'/live?limit=60').then(result=>result.data);
const write=(path,payload={},method='POST')=>request(path,{method,payload}).then(result=>result.data);
const summary=({ms,bytes,wireBytes})=>({ms,bytes,wireBytes});

const fixtureSize=650;
function row(kind,i,extra={}){
 const id=kind+'-'+i,customerId='person-'+i,stamp=new Date(Date.UTC(2025,0,1)+i*1000).toISOString();
 if(!get('customers',customerId))put('customers',{id:customerId,name:i===0?'Đặng Mướp':'Khách '+i,notes:'Hồ sơ giả lập '.repeat(80)});
 const comment=kind==='comment';
 put('conversations',{id,kind,connectionId:'fixture',customerId,externalUserId:'person-'+i,
  ...(comment?{externalCommentId:'ext-'+i,postTitle:'Bài viết '+i}:{}),status:'open',lastAt:stamp,lastMessage:'Lượt tương tác '+i,...extra});
 put('messages',{id:id+'-root',conversationId:id,direction:extra.ownComment?'outgoing':'incoming',createdAt:stamp,
  status:'received',text:extra.historyText||'Lượt tương tác '+i,...(comment?{externalId:'ext-'+i}:{})});
 return id;
}

test('paged chat and comments preserve counters, filters, SSE, demo replies and Gemini drafts',async t=>{
 const setup=await request('/api/setup',{method:'POST',payload:{name:'Fixture QA',email:'qa@example.test',password:'fixture-login-qa',demo:false}});
 cookie=setup.headers.get('set-cookie').split(';')[0];csrf=setup.data.csrf;
 transaction(()=>{
  put('connections',{id:'fixture',provider:'facebook',mode:'demo',status:'connected',name:'Fixture'});
  for(let i=0;i<fixtureSize;i++){
   row('message',i,i===0?{historyText:'Câu hỏi học phí cũ'}:{});
   row('comment',i);
  }
  row('comment',fixtureSize,{ownComment:true});
  put('connections',{id:'offline',provider:'facebook',mode:'demo',status:'disconnected'});
  row('comment',fixtureSize+1,{connectionId:'offline',unread:true});
  put('ai_connections',{id:'fixture-ai',name:'Gemini dự phòng',enabled:true,provider:'gemini',model:'gemini-3.5-flash-lite'});
  saveSecret('bot-ai:fixture-ai',{token:'fixture-placeholder'});
 });

 for(const view of ['inbox','comments']){
  const before=await request('/api/state?view='+view),after=await state(view);
  assert.equal(after.data.conversationPage.ids.length,150);
  assert.equal(after.data.conversationPage.total,fixtureSize);
  assert.ok(after.bytes<before.bytes/2);
  assert.ok(after.wireBytes<before.wireBytes);
  const warmBefore=[],warmAfter=[];
  for(let i=0;i<5;i++){
   warmBefore.push((await request('/api/state?view='+view)).ms);
   warmAfter.push((await state(view)).ms);
  }
  const median=values=>values.sort((a,b)=>a-b)[2];
  const same=await state(view,{since:after.data.snapshotRevision});
  assert.equal(same.data.unchanged,true);
  assert.ok(same.bytes<150);
  t.diagnostic(JSON.stringify({view,before:summary(before),after:summary(after),
   warmMedianMs:{before:median(warmBefore),after:median(warmAfter)},unchanged:summary(same)}));
  const {ids,next}=after.data.conversationPage,second=await state(view,{cursor:next});
  assert.equal(second.data.conversationPage.start,150);
  assert.equal(second.data.conversationPage.ids.some(id=>ids.includes(id)),false);
  assert.deepEqual((await state(view,{cursor:second.data.conversationPage.previous})).data.conversationPage.ids,ids);
  const search=await state(view,{q:'dang muop',since:after.data.snapshotRevision});
  assert.deepEqual(search.data.conversationPage.ids,[view==='comments'?'comment-0':'message-0']);
 }
 assert.deepEqual((await state('inbox',{q:'cau hoi hoc phi cu'})).data.conversationPage.ids,['message-0']);
 assert.equal((await state('inbox',{preview:'0'})).data.initialChatWindow,undefined);
 assert.deepEqual((await state('comments',{channels:'1'})).data.conversationPage.ids,[]);
 assert.equal((await state('comments',{tab:'own'})).data.conversationPage.total,1);
 const directory=(await state('inbox',{list:'directory'})).data;
 assert.ok(directory.conversations.some(row=>row.id==='message-0'));

 const {req,res}=transport('/api/events?view=inbox');
 const changed=new Promise(resolve=>{res.write=chunk=>{if(chunk.startsWith('event: changed'))resolve(true);};});
 await serve(req,res);
 t.after(()=>req.emit('close'));
 const index=fixtureSize+2,chatId=row('message',index,{unread:true}),commentId=row('comment',index,{unread:true});
 let timeout;
 try{assert.equal(await Promise.race([changed,new Promise(resolve=>{timeout=setTimeout(()=>resolve(false),3000);})]),true);}
 finally{clearTimeout(timeout);req.emit('close');}
 const sessionCounts=(await state('comments')).data;
 assert.deepEqual(sessionCounts.unreadNavigation,{inbox:1,comments:1});
 const commentCounts={pending:fixtureSize+1,unread:1,all:fixtureSize+2,resolved:0,own:1,open:0};
 assert.deepEqual(sessionCounts.conversationPage.counts,commentCounts);
 assert.deepEqual((await state('comments',{tab:'own'})).data.conversationPage.counts,commentCounts);
 const unread=(await state('inbox',{tab:'unread'})).data;
 assert.equal(unread.conversationPage.counts.unread,unread.unreadNavigation.inbox);
 assert.deepEqual(unread.conversationPage.ids,[chatId]);
 const key=await write('/api/settings/muse/keys',{name:'Fixture count QA',scopes:['system:read','comments:read']});
 const operator=(await request('/api/operator/v1/overview',{token:key.secret,session:false})).data;
 assert.equal(operator.metrics.pendingComments,sessionCounts.conversationPage.counts.pending);
 assert.equal(operator.metrics.unreadComments,sessionCounts.unreadNavigation.comments);
 assert.ok(operator.metricDefinitions.pendingComments.includes('Chưa trả lời'));
 assert.equal(sessionCounts.conversations.find(c=>c.id===commentId).privateConversationId,chatId);

 await write('/api/chat/conversations/'+commentId+'/read');
 assert.equal((await state('comments')).data.unreadNavigation.comments,0);
 const originalFetch=globalThis.fetch;
 const primary=put('ai_connections',{id:'fixture-quota',name:'Gemini chính',enabled:true,provider:'gemini',model:'gemini-quota',createdAt:'2099-01-01T00:00:00Z'});
 saveSecret('bot-ai:'+primary.id,{token:'fixture-quota-key'});
 const aiRequests=[];
 globalThis.fetch=async (url,options)=>{
  aiRequests.push(String(url));
  if(String(url).endsWith('/gemini-quota:generateContent'))return Response.json({error:{status:'RESOURCE_EXHAUSTED'}},{status:429});
  assert.match(String(url),/generativelanguage\.googleapis\.com.*gemini-3\.5-flash-lite:generateContent$/);
  assert.match(options.body,/Lượt tương tác/);
  return Response.json({candidates:[{content:{parts:[{text:'Bản nháp Gemini giả lập'}]}}]});
 };
 try{
  const draft=await write('/api/comments/conversations/'+commentId+'/suggest');
  assert.equal(draft.text,'Bản nháp Gemini giả lập');
  assert.equal(draft.connectionName,'Gemini dự phòng');
  assert.equal(aiRequests.length,2);
  const nextDraft=await write('/api/comments/conversations/'+commentId+'/suggest');
  assert.equal(nextDraft.text,draft.text);
  assert.equal(aiRequests.length,3);
  assert.equal(aiRequests.filter(url=>url.endsWith('/gemini-quota:generateContent')).length,1);
  assert.equal(all('messages').filter(row=>row.conversationId===commentId&&row.direction==='outgoing').length,0);
 }finally{globalThis.fetch=originalFetch;put('ai_connections',{...primary,enabled:false});}
 const reply=await write('/api/conversations/'+commentId+'/messages',{text:'Trả lời fixture',version:get('conversations',commentId).version});
 assert.equal(reply.status,'demo');
 assert.equal((await state('comments')).data.conversationPage.counts.pending,fixtureSize);
 const resolved=await write('/api/conversations/'+commentId,{status:'resolved',version:reply.conversationVersion},'PATCH');
 assert.deepEqual((await state('comments',{tab:'resolved'})).data.conversationPage.ids,[commentId]);
 await write('/api/conversations/'+commentId,{status:'open',version:resolved.version},'PATCH');
 assert.equal((await state('comments',{tab:'resolved'})).data.conversationPage.total,0);

 const targeted=(await state('inbox',{conversation:chatId,q:'khong khop'})).data;
 assert.equal(targeted.conversationPage.ids.length,0);
 assert.equal(targeted.initialChatWindow.conversationId,chatId);
 assert.equal((await live(chatId)).conversation.unread,true);
 await write('/api/chat/conversations/'+chatId+'/read');
 assert.equal((await state('inbox')).data.unreadNavigation.inbox,0);
 const sent=await write('/api/conversations/'+chatId+'/messages',{text:'Tin nhắn fixture',version:get('conversations',chatId).version});
 assert.equal(sent.status,'demo');
 const final=await live(chatId);
 assert.equal(final.conversation.unread,false);
 assert.ok(final.messages.some(message=>message.id===sent.id));
 assert.ok((await request('/api/health')).data.ok);
});

test('paged lists, directory and comment suggestions enforce menu and channel scope',async()=>{
 const limitedCookie='hub_session=fixture-limited';
 const userId='fixture-limited-user';
 db.prepare('INSERT INTO users(id,email,name,role,password) VALUES(?,?,?,?,?)').run(userId,'limited@example.test','QA quyền','support','unused');
 db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(createHash('sha256').update('fixture-limited').digest('hex'),userId,csrf,Date.now()+60000);
 const {defaultAccess}=await import('../server/access-control.mjs');
 const access=defaultAccess();
 access.users[userId]={overrides:{'menu.comments':false,'menu.inbox':false}};
 put('settings',access);
 const ownerRevision=(await state('comments')).data.snapshotRevision;
 for(const query of ['view=comments&list=1&since='+ownerRevision,'view=inbox&list=1','view=inbox&list=directory']){
  const result=await request('/api/state?'+query,{loginCookie:limitedCookie},403);
  assert.equal(result.data.conversations,undefined);
 }
 access.users[userId].overrides={'menu.comments':true,'menu.inbox':true};
 put('settings',access,get('settings',access.id).version);
 const unassigned=await request('/api/state?view=inbox&list=1&conversation=message-0',{loginCookie:limitedCookie});
 assert.deepEqual(unassigned.data.conversations,[]);
 assert.equal(unassigned.data.initialChatWindow,undefined);
 await request('/api/chat/conversations/message-0/live?limit=60',{loginCookie:limitedCookie},403);
 await request('/api/comments/conversations/comment-0/suggest',{loginCookie:limitedCookie,method:'POST',payload:{}},403);
});

test('paged Chat applies saved inactive channels to list totals, search and navigation badges',async()=>{
 const history=row('message',fixtureSize+10,{connectionId:'offline',unread:true,historyText:'Lịch sử ngoại tuyến kiểm thử'});
 const q='lich su ngoai tuyen kiem thu';
 const baseline=(await state('inbox')).data;
 assert.equal(baseline.conversationPage.total,fixtureSize+1);
 assert.equal(baseline.unreadNavigation.inbox,0);
 const direct=(await state('inbox',{conversation:history})).data;
 assert.equal(direct.initialChatWindow.conversationId,history);
 assert.equal(direct.initialChatWindow.messages[0].id,history+'-root');
 assert.equal(direct.conversationPage.total,baseline.conversationPage.total);
 assert.ok(!direct.conversationPage.ids.includes(history));
 assert.equal((await state('inbox',{q})).data.conversationPage.total,0);

 await write('/api/chat/filter-preferences',{filters:{connectionIds:['fixture','offline']}});
 const optedIn=(await state('inbox',{since:baseline.snapshotRevision})).data;
 assert.notEqual(optedIn.snapshotRevision,baseline.snapshotRevision);
 assert.equal(optedIn.conversationPage.total,baseline.conversationPage.total+1);
 const unread=(await state('inbox',{tab:'unread'})).data;
 assert.deepEqual(unread.conversationPage.ids,[history]);
 assert.equal(unread.unreadNavigation.inbox,unread.conversationPage.counts.unread);
 assert.deepEqual((await state('inbox',{q})).data.conversationPage.ids,[history]);
 assert.equal((await state('inbox',{q:'khong khop'})).data.unreadNavigation.inbox,0);
 const comments=(await state('comments')).data;
 assert.deepEqual(comments.unreadNavigation,{inbox:1,comments:0});
 assert.ok(!comments.conversations.some(c=>c.connectionId==='offline'));
 assert.ok(!(await state('inbox',{list:'directory'})).data.conversations.some(c=>c.id===history));

 await write('/api/chat/filter-preferences',{filters:{connectionIds:null}});
 assert.equal((await state('inbox',{q})).data.conversationPage.total,0);
 assert.equal((await state('comments')).data.unreadNavigation.inbox,0);
 assert.equal(get('connections','offline').status,'disconnected');
});
