import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync,brotliDecompressSync} from 'node:zlib';
import {sendJSON} from '../server/http-json.mjs';
import {mediaUsage} from '../server/media-usage.mjs';
import {nameStatuses} from '../public/chat-names.js';
const data={messages:Array.from({length:1000},(_,i)=>({id:i,text:'Nội dung kiểm thử chat '.repeat(8)}))};
const responseFor=encoding=>new Promise(resolve=>{
 let headers;
 sendJSON({
  req:{headers:{'accept-encoding':encoding}},
  writeHead(status,values){assert.equal(status,200);headers=values;},
  end(bytes){resolve({headers,bytes});}
 },data);
});
test('large JSON uses negotiated gzip and preserves the payload',async()=>{
 for(const encoding of ['gzip','gzip;q=0','identity']){
  const {headers,bytes}=await responseFor(encoding),compressed=encoding==='gzip';
  assert.equal(headers['Content-Encoding'],compressed?'gzip':undefined);
  assert.equal(headers['Cache-Control'],'no-store');
  assert.deepEqual(JSON.parse((compressed?gunzipSync(bytes):bytes).toString()),data);
  if(compressed)assert.ok(bytes.length<JSON.stringify(data).length/5);
 }
});
test('large JSON prefers brotli, falls back to gzip, and respects q=0',async()=>{
 const br=await responseFor('gzip, deflate, br');
 assert.equal(br.headers['Content-Encoding'],'br');
 assert.deepEqual(JSON.parse(brotliDecompressSync(br.bytes).toString()),data);
 assert.equal((await responseFor('gzip, br;q=0')).headers['Content-Encoding'],'gzip');
 assert.equal((await responseFor('br;q=0, gzip;q=0')).headers['Content-Encoding'],undefined);
});
test('media usage counts repeated and shared URLs once per event',()=>{
 const assets=[{id:'a',url:'/same'},{id:'b',url:'/same'},{id:'c',url:'/other'}],messages=[{direction:'outgoing',status:'sent',createdAt:'2026-01-01',attachments:[{assetId:'a',url:'/same'},{assetId:'a',url:'/same'}]},{direction:'incoming',status:'received',attachments:[{assetId:'c'}]},{direction:'outgoing',status:'failed',attachments:[{assetId:'c'}]}],publications=[{status:'published',publishedAt:'2026-02-01',assets:['a','a']}];
 assert.deepEqual([...mediaUsage(assets,messages,publications)], [['a',{count:2,lastAt:'2026-02-01',chatCount:1,chatLastAt:'2026-01-01'}],['b',{count:1,lastAt:'2026-01-01',chatCount:1,chatLastAt:'2026-01-01'}],['c',{count:0,lastAt:null,chatCount:0,chatLastAt:null}]]);
});
test('deleted learners do not show an active-plan nickname label',()=>{
 const S={customers:[{id:'p',learnerDeleted:true}],connections:[],chatPlanSummaries:[{customerId:'p',status:'ACTIVE',startDate:'2026-01-01',endDate:'2099-12-31'}]};
 assert.deepEqual(nameStatuses(S,{customerId:'p'}).map(r=>r.condition),['no_plan']);
});
