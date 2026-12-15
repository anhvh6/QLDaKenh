import {join} from 'node:path';
import {Worker} from 'node:worker_threads';
import {setImmediate as yieldIO} from 'node:timers/promises';
import {dataDir,db,kindsRevision} from './store.mjs';
// Only the last message of conversations active in the last week is needed for dashboard counts.
// Match the live chat ordering and avoid returning bodies, attachments or quote payloads.
const headsSQL=`SELECT m.id,m.version,json_extract(m.data,'$.conversationId') conversationId,json_extract(m.data,'$.direction') direction,json_extract(m.data,'$.createdAt') createdAt,json_extract(m.data,'$.status') status,json_extract(m.data,'$.deletedAt') deletedAt
 FROM records c CROSS JOIN records m ON m.kind='messages' AND m.id=(SELECT id FROM records INDEXED BY idx_messages_live_order WHERE kind='messages' AND json_extract(data,'$.conversationId')=+c.id ORDER BY json_extract(data,'$.createdAt') DESC,id DESC LIMIT 1)
 WHERE c.kind='conversations' AND json_extract(c.data,'$.lastAt')>=?`;
const cutoff=time=>new Date(time-7*86400000).toISOString();
export function dashboardMessages(time=Date.now()){
 return db.prepare(headsSQL).all(cutoff(time)).map(r=>({...r}));
}

const headKinds=['conversations','messages'];
export const dashboardMessageRevision=()=>kindsRevision(headKinds);
function readInWorker(time){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./dashboard-message-worker.mjs',import.meta.url),{
   workerData:{file:join(dataDir,'hub.sqlite'),sql:headsSQL,cutoff:cutoff(time),kinds:headKinds}
  });
  const timer=setTimeout(()=>{
   reject(Error('Dashboard message worker timed out.'));
   void worker.terminate();
  },15000).unref();
  worker.once('message',result=>{clearTimeout(timer);resolve(result);});
  worker.once('error',error=>{clearTimeout(timer);reject(error);});
  worker.once('exit',code=>{
   clearTimeout(timer);
   reject(Error('Dashboard message worker exited without a result (code '+code+').'));
  });
 });
}

let retryWorkerAt=0;
export async function backgroundDashboardMessages(time){
 if(Date.now()>=retryWorkerAt){
  try{return await readInWorker(time);}
  catch(error){
   retryWorkerAt=Date.now()+60000;
   console.warn('Dashboard message worker:',error.message);
  }
 }
 // Bound each synchronous read by the number of conversations being examined.
 const revision=dashboardMessageRevision(),messages=[],since=cutoff(time);
 const first=db.prepare("SELECT id FROM records WHERE kind='conversations' ORDER BY id LIMIT 128");
 const next=db.prepare("SELECT id FROM records WHERE kind='conversations' AND id>? ORDER BY id LIMIT 128");
 const firstHeads=db.prepare(headsSQL+' AND c.id<=?');
 const nextHeads=db.prepare(headsSQL+' AND c.id>? AND c.id<=?');
 let after;
 for(;;){
  const page=after===undefined?first.all():next.all(after);
  if(!page.length)break;
  const end=page.at(-1).id;
  const rows=after===undefined?firstHeads.all(since,end):nextHeads.all(since,after,end);
  for(const row of rows)messages.push({...row});
  if(page.length<128)break;
  after=end;
  await yieldIO();
  if(revision!==dashboardMessageRevision())break;
 }
 return {revision,messages};
}
