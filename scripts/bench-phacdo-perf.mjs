import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Readable,Writable} from 'node:stream';

export const customersPath='/api/proxy/supabase/rest/v1/customers';
export const rosterPath='/api/plans/learners';
const catalogPath='/api/plans/catalog';
const overviewPath='/api/overview/learners?scope=management';
const day=(time,offset)=>new Date(time+offset*86400000).toISOString().slice(0,10);

export async function createPhacdoFixture(root=process.cwd(),delay=0,{
 setup={name:'Fixture',email:'owner@example.test',password:'PhacdoFixture2026!'},remote=true
}={}){
 const dataDir=mkdtempSync(join(tmpdir(),'qld-phacdo-fixture-'));
 const upstream='https://phacdo-fixture.example.test';
 const config={DATA_DIR:dataDir,PLAN_REMOTE_CATALOG:remote?'1':'0',SUPABASE_URL:upstream,
  SUPABASE_SERVICE_ROLE_KEY:'fixture',SUPABASE_ANON_KEY:'fixture',
  SUPABASE_SYSTEM_EMAIL:'fixture@example.test',SUPABASE_SYSTEM_PASSWORD:'fixture-only'};
 const environment=Object.fromEntries(Object.keys(config).map(key=>[key,process.env[key]]));
 Object.assign(process.env,config);
 const time=Date.now(),today=day(time+7*3600000,0),before=day(time,-100);
 const counts=[[199,{}],[665,{end_date:day(time,-30)}],[2,{end_date:day(time,3)}],
  [12,{end_date:'1970-01-01'}],[10,{start_date:day(time,10)}],[10,{video_date:null,end_date:null}]];
 const rows=counts.flatMap(([count,fields],group)=>Array.from({length:count},(_,i)=>{
  const customer_id=`fixture-${group}-${String(i).padStart(3,'0')}`;
  return {id:customer_id,customer_id,customer_name:i===0?'Đỗ Ngọc Ánh':'Học viên '+customer_id,
   sdt:'0900000000',email:'learner@example.test',dia_chi:'Địa chỉ fixture',status:'ACTIVE',created_at:before,
   updated_at:before+'T00:00:00Z',start_date:before,end_date:day(time,30),duration_days:131,video_date:'2026-01-01',
   trang_thai:1,ma_vd:i%2?'MVD-'+i:'',is_customized:false,gia_tien:200000,
   san_pham:[{id_sp:'course-fixture',ten_sp:'Khóa học QA',so_luong:1,don_gia:200000,gia_nhap:50000}],
   token:'fixture-token',link:'https://viewer.example.test/'+customer_id,note:'Nội dung hồ sơ fixture. '.repeat(12),
   raw_backup:{creator_email:'owner@example.test',legacy:'Dữ liệu cũ. '.repeat(30),video_open_dates:i===0?[today]:[]},
   ...fields};
 }));
 const tasks=Array.from({length:114},(_,i)=>({id:'master-'+i,video_date:day(Date.UTC(2026,0,1),i%13),
  nhom:'Nhóm '+(i%13+1),day:Math.floor(i/13)+1,type:'Bài bắt buộc',title:'Bài tập '+i,detail:'Mô tả fixture. '.repeat(18),sort_order:i}));
 const upstreamCalls=[];
 const originalFetch=globalThis.fetch;
 let offline=false;
 globalThis.fetch=async(value,init={})=>{
  const url=new URL(value),q=url.searchParams,method=init.method||'GET';
  assert.equal(url.origin,upstream,'fixture forbids requests outside its upstream');
  upstreamCalls.push({url,method});
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  if(url.pathname==='/auth/v1/token')return Response.json({access_token:'fixture',expires_in:1800});
  const table=url.pathname.split('/').at(-1);
  if(table==='attendance_logs')return Response.json([{customer_id:rows[0].customer_id}]);
  if(table==='customer_devices'||table==='customer_tasks')return Response.json([]);
  assert.ok(['customers','master_video_tasks'].includes(table),url.pathname);
  if(offline&&table==='customers')return Response.json({error:'Fixture offline'},{status:503});
  const data=table==='customers'?rows:tasks;
  const subset=data.filter(row=>[...q].every(([key,condition])=>{
   if(condition.startsWith('eq.'))return String(row[key])===condition.slice(3);
   if(condition==='not.is.null')return row[key]!=null;
   return true;
  }));
  if(method==='PATCH'){
   const patch=JSON.parse(init.body);
   subset.forEach(row=>Object.assign(row,patch));
   if(!String(init.headers?.Prefer||'').includes('return=representation'))return new Response(null,{status:204});
  }
  if(method==='POST'){
   const input=JSON.parse(init.body);
   const row={...input,id:input.customer_id};
   data.push(row);
   return Response.json([row]);
  }
  const order=q.get('order')?.split(',')||[];
  if(order.length)subset.sort((a,b)=>{
   for(const column of order){
    const [field,direction]=column.split('.');
    const result=String(a[field]??'').localeCompare(String(b[field]??''));
    if(result)return direction==='desc'?-result:result;
   }
   return 0;
  });
  const select=q.get('select');
  const offset=Number(q.get('offset')||0);
  const headers=new Headers(init.headers),range=headers.get('range')?.split('-').map(Number);
  const result=subset.slice(range?.[0]??offset,range?range[1]+1:offset+Number(q.get('limit')||1000)).map(row=>{
   if(!select||select==='*')return row;
   return Object.fromEntries(select.split(',').map(column=>{
    const [field,nested]=column.split('->');
    return nested?[nested,row[field]?.[nested]]:[field,row[field]];
   }));
  });
  const single=headers.get('accept')==='application/vnd.pgrst.object+json';
  return Response.json(single?result[0]||null:result,{headers:{'content-range':`0-${Math.max(0,result.length-1)}/*`}});
 };
 const load=file=>import(pathToFileURL(resolve(root,file)));
 const {server}=await load('server/index.mjs');
 const {db}=await load('server/store.mjs');
 const request=server.listeners('request')[0];
 let cookie,csrf;
 async function call(path,{method='GET',body,headers={}}={}){
  const req=Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))]);
  Object.assign(req,{url:path,method,headers:{host:'fixture.test',cookie,'x-csrf-token':csrf,...headers},socket:{remoteAddress:'127.0.0.1'}});
  const chunks=[],responseHeaders={};
  const res=new Writable({write(chunk,encoding,next){chunks.push(Buffer.from(chunk));next();}});
  Object.assign(res,{statusCode:200,setHeader(key,value){responseHeaders[key.toLowerCase()]=value;},
   getHeader(key){return responseHeaders[key.toLowerCase()];},writeHead(status,fields){
    if(this.headersSent)throw Error('Headers already sent');
    this.statusCode=status;
    for(const [key,value] of Object.entries(fields||{}))this.setHeader(key,value);
    this.headersSent=true;
   }});
  const finished=new Promise((resolve,reject)=>{res.once('finish',resolve);res.once('error',reject);});
  await request(req,res);
  await finished;
  const raw=Buffer.concat(chunks);
  if(responseHeaders['set-cookie']&&responseHeaders['content-type']?.includes('application/json')){
   cookie=responseHeaders['set-cookie'].split(';')[0];
   csrf=JSON.parse(raw).csrf;
  }
  return {status:res.statusCode,headers:responseHeaders,raw,json:()=>JSON.parse(raw)};
 }
 const auth=await call('/api/setup',{method:'POST',body:setup});
 assert.equal(auth.status,200,auth.raw.toString());
 return {call,dataDir,upstreamCalls,rows,tasks,load,setOffline:value=>{offline=value;},close(){
  db.close();
  globalThis.fetch=originalFetch;
  for(const [key,value] of Object.entries(environment)){
   if(value===undefined)delete process.env[key];
   else process.env[key]=value;
  }
  rmSync(dataDir,{recursive:true,force:true});
 }};
}

async function bench(root,mode){
 const fixture=await createPhacdoFixture(root,12);
 const {call,upstreamCalls,load}=fixture;
 const before=mode==='before';
 const {readPlanPages}=await load('public/plan-ui/management-model.js');
 const observed=[];
 const read=async(path)=>{
  const response=await call(path);
  assert.equal(response.status,200,path+' '+response.raw.toString());
  observed.push(response.raw.length);
  return response.json();
 };
 const allCustomers=()=>readPlanPages(()=>({range:async(from,to)=>({
  data:await read(customersPath+'?order=created_at.desc,id.asc&offset='+from+'&limit='+(to-from+1))
 })}));
 const overview=()=>read(overviewPath+'&retry=1');
 const dashboard=async()=>{
  if(!before){
   const [data]=await Promise.all([read(rosterPath+'?view=dashboard'),read('/api/product-catalog')]);
   assert.deepEqual([data.stats.total,data.stats.active,data.stats.expiring,data.groups.expired.count],[898,199,2,665]);
   return;
  }
  const [rows,data]=await Promise.all([allCustomers(),overview(),read('/api/product-catalog')]);
  assert.equal(rows.length,898);
  assert.equal(data.stats.active,199);
 };
 const measure=async(label,operation)=>{
  observed.length=0;
  const initial=upstreamCalls.length,t=performance.now();
  await operation();
  console.log(JSON.stringify({label,ms:+(performance.now()-t).toFixed(2),
   bytes:observed.reduce((a,b)=>a+b,0),requests:observed.length,upstream:upstreamCalls.length-initial}));
 };
 try{
  await measure('dashboard cold',dashboard);
  await measure('dashboard repeat',dashboard);
  await measure('management',async()=>{
   if(before)await allCustomers();
   else assert.equal((await read(rosterPath+'?view=management')).rows.length,50);
  });
  await measure('overview',()=>read(overviewPath));
  await measure('catalog',async()=>{
   if(before){
    const [catalog]=await Promise.all([read(catalogPath),allCustomers()]);
    assert.equal(catalog.tasks.length,114);
   }else{
    const {groups}=await read(catalogPath+'?view=groups');
    assert.equal(groups.length,13);
    assert.equal(groups.reduce((n,group)=>n+group.total_tasks,0),114);
    assert.ok((await read(catalogPath+'?date='+groups.at(-1).video_date)).tasks.length);
   }
  });
  await measure('reminders',async()=>assert.equal((await read('/api/care/learner-reminders')).eligibleCount,0));
  await measure('journey',async()=>assert.equal((await read('/api/care/learners/journey')).learners.length,898));
  await measure('journey repeat',()=>read('/api/care/learners/journey'));
 }finally{fixture.close();}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 await bench(process.argv[2]||process.cwd(),process.argv[3]||'after');
}
