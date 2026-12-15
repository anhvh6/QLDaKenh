import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'ai-draft-fallback-'));
const {all,db,put,remove,saveSecret}=await import('../server/store.mjs');
const {draftWithConnections}=await import('../server/ai-pool.mjs');
after(()=>{
 db.close();
 rmSync(process.env.DATA_DIR,{recursive:true,force:true});
});

function connection(id,name,createdAt,{enabled=true,token='fixture-'+id}={}){
 put('ai_connections',{id,name,createdAt,enabled,provider:'openai',model:id});
 if(token)saveSecret('bot-ai:'+id,{token});
}

function openAIText(text){
 return Response.json({output:[{content:[{type:'output_text',text}]}]});
}

test('manual drafts use creation priority and skip quota failures for ten minutes',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-14T00:00:00Z')});
 connection('backup','Kết nối dự phòng','2026-01-01T00:00:00Z');
 connection('primary','Kết nối chính','2026-02-01T00:00:00Z');
 connection('disabled','Kết nối đã tắt','2026-03-01T00:00:00Z',{enabled:false});
 connection('missing','Kết nối thiếu khóa','2026-04-01T00:00:00Z',{token:''});
 saveSecret('ai',{token:'fixture-legacy',model:'legacy'});
 const calls=[];
 let available=false;
 const fetcher=async (url,{body})=>{
  const {model}=JSON.parse(body);
  calls.push(model);
  // Gateways may return a non-JSON rate-limit page.
  if(model==='primary'&&!available)return new Response('Too many requests',{status:429});
  return openAIText(model);
 };

 assert.deepEqual(await draftWithConnections('Bản nháp',{fetcher}),{
  text:'backup',connectionId:'backup',connectionName:'Kết nối dự phòng'
 });
 assert.deepEqual(calls,['primary','backup']);
 calls.length=0;
 t.mock.timers.tick(10*60*1000-1);
 assert.equal((await draftWithConnections('Lượt tiếp theo',{fetcher})).text,'backup');
 assert.deepEqual(calls,['backup']);
 calls.length=0;
 t.mock.timers.tick(1);
 available=true;
 assert.equal((await draftWithConnections('Sau khi hết tạm nghỉ',{fetcher})).text,'primary');
 assert.deepEqual(calls,['primary']);
});

test('manual drafts try eligible priority IDs in order before the newest remaining connection',async()=>{
 for(const c of all('ai_connections'))remove('ai_connections',c.id);
 connection('pool-first','Ưu tiên 1','2026-01-01T00:00:00Z');
 connection('pool-second','Ưu tiên 2','2026-02-01T00:00:00Z');
 connection('outside-older','Dự phòng cũ','2026-03-01T00:00:00Z');
 connection('outside-newer','Dự phòng mới','2026-04-01T00:00:00Z');
 connection('pool-disabled','Ưu tiên đã tắt','2026-05-01T00:00:00Z',{enabled:false});
 connection('pool-keyless','Ưu tiên thiếu khóa','2026-06-01T00:00:00Z',{token:''});
 const priorityIds=['pool-disabled','pool-first','pool-keyless','pool-second','pool-first'];
 const calls=[];
 const fetcher=async (url,{body})=>{
  const {model}=JSON.parse(body);
  calls.push(model);
  if(model.startsWith('pool-'))return new Response('Unavailable',{status:503});
  return openAIText(model);
 };

 assert.deepEqual(await draftWithConnections('Bản nháp',{priorityIds,fetcher}),{
  text:'outside-newer',connectionId:'outside-newer',connectionName:'Dự phòng mới'
 });
 assert.deepEqual(calls,['pool-first','pool-second','outside-newer']);
});

test('quota, server errors and timeouts exhaust the chain with a Vietnamese message naming each connection',async()=>{
 for(const c of all('ai_connections'))remove('ai_connections',c.id);
 connection('quota','Hạn mức A','2026-03-01T00:00:00Z');
 connection('unstable','Máy chủ B','2026-02-01T00:00:00Z');
 connection('slow','Chờ C','2026-01-01T00:00:00Z');
 saveSecret('ai',{token:'fixture-legacy',model:'legacy'});
 const calls=[];
 let legacyAvailable=false;
 const fetcher=async (url,{body})=>{
  const {model,instructions,input}=JSON.parse(body);
  calls.push(model);
  if(model==='quota')return Response.json({error:{code:'insufficient_quota',message:'fixture-secret'}},{status:403});
  if(model==='unstable')return Response.json({error:{message:'Unavailable'}},{status:503});
  if(model==='slow')throw new DOMException('Timed out','TimeoutError');
  assert.equal(instructions,'Chỉ soạn bản nháp.');
  assert.equal(input,'Bản nháp');
  if(legacyAvailable)return openAIText('Bản nháp từ cấu hình cũ');
  return Response.json({error:{message:'Unauthorized'}},{status:401});
 };
 const draft=()=>draftWithConnections('Bản nháp',{instructions:'Chỉ soạn bản nháp.',fetcher});

 await assert.rejects(draft(),error=>{
  assert.equal(error.status,503);
  assert.match(error.message,/Không thể tạo bản nháp AI/);
  assert.match(error.message,/Hạn mức A.*Máy chủ B.*Chờ C.*OpenAI \(cấu hình cũ\)/);
  assert.doesNotMatch(error.message,/fixture-secret/);
  return true;
 });
 assert.deepEqual(calls,['quota','unstable','slow','legacy']);

 calls.length=0;
 legacyAvailable=true;
 assert.deepEqual(await draft(),{
  text:'Bản nháp từ cấu hình cũ',connectionId:null,connectionName:'OpenAI (cấu hình cũ)'
 });
 assert.deepEqual(calls,['unstable','slow','legacy']);
});

test('quota on an imported OpenAI connection cannot be retried through the same legacy credentials',async()=>{
 for(const c of all('ai_connections'))remove('ai_connections',c.id);
 connection('legacy','OpenAI đã nhập','2026-01-01T00:00:00Z',{token:'fixture-legacy'});
 saveSecret('ai',{token:'fixture-legacy',model:'legacy'});
 let attempts=0;
 const fetcher=async()=>{
  attempts++;
  return Response.json({error:{code:'insufficient_quota'}},{status:429});
 };
 const draft=()=>draftWithConnections('Bản nháp',{fetcher});
 await assert.rejects(draft(),/OpenAI đã nhập \(giới hạn yêu cầu hoặc hạn mức\)/);
 await assert.rejects(draft(),/OpenAI đã nhập \(đang tạm nghỉ do giới hạn yêu cầu\)/);
 assert.equal(attempts,1);
});
