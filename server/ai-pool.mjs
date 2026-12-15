import {all,get,put,secret} from './store.mjs';
import {requestLegacyOpenAI,requestProvider} from './ai-provider.mjs';
const inflight=new Map();
const draftCooldowns=new Map();
const draftQuotaCooldownMs=10*60*1000;
const legacyDraftKey=Symbol('legacy OpenAI');

export async function draftWithConnections(input,{instructions='',fetcher=fetch,priorityIds=[]}={}){
 const legacy=secret('ai');
 const priority=new Map([...new Set(priorityIds)].map((id,index)=>[id,index]));
 const connections=all('ai_connections')
  .filter(c=>c.enabled&&secret('bot-ai:'+c.id).token)
  .sort((a,b)=>(priority.get(a.id)??priority.size)-(priority.get(b.id)??priority.size)
   ||(b.createdAt||'').localeCompare(a.createdAt||'')||a.id.localeCompare(b.id));
 const prompt=instructions?instructions+'\n'+input:input;
 const candidates=connections.map(c=>({
  key:c.id,id:c.id,version:c.version,name:c.name||`${c.provider} · ${c.model}`,
  call:()=>trackedCall(c,prompt,(connection,text)=>requestProvider(connection,text,fetcher))
 }));
 // The old integration may already have been imported into Chatbot AI.
 if(legacy.token&&legacy.model&&!connections.some(c=>c.provider==='openai'&&c.model===legacy.model
  &&!c.organizationId&&!c.projectId&&secret('bot-ai:'+c.id).token===legacy.token)){
  candidates.push({key:legacyDraftKey,id:null,name:'OpenAI (cấu hình cũ)',
   call:()=>requestLegacyOpenAI(legacy,input,instructions,fetcher)});
 }
 if(!candidates.length)throw Object.assign(
  Error('Chưa cấu hình kết nối AI đang bật có API key. Bạn vẫn có thể dùng mẫu trả lời và tự biên tập.'),{status:400});

 const failures=[];
 const now=Date.now();
 for(const [key,until] of draftCooldowns)if(until<=now)draftCooldowns.delete(key);
 for(const {key,id,version,name,call} of candidates){
  if(draftCooldowns.get(key)>Date.now()){
   failures.push(name+' (đang tạm nghỉ do giới hạn yêu cầu)');
   continue;
  }
  if(id&&get('ai_connections',id)?.version!==version){
   failures.push(name+' (cấu hình đã thay đổi)');
   continue;
  }
  try{
   const text=await call();
   if(id&&get('ai_connections',id)?.version!==version){
    failures.push(name+' (cấu hình đã thay đổi)');
    continue;
   }
   return {text,connectionId:id,connectionName:name};
  }catch(err){
   if(err.status===429)draftCooldowns.set(key,Date.now()+draftQuotaCooldownMs);
   const reason=err.status===429?'giới hạn yêu cầu hoặc hạn mức'
    :[408,504].includes(err.status)?'quá thời gian chờ'
    :err.status?'lỗi dịch vụ '+err.status:'không phản hồi';
   failures.push(name+' ('+reason+')');
  }
 }
 throw Object.assign(Error('Không thể tạo bản nháp AI. Các kết nối không khả dụng gồm '+failures.join(', ')+'. Vui lòng thử lại sau hoặc kiểm tra cấu hình Chatbot AI.'),{status:503});
}

export const poolIds=bot=>[...new Set(bot?.aiConnectionIds?.length?bot.aiConnectionIds:[bot?.aiConnectionId].filter(Boolean))];
export const configuredConnections=bot=>poolIds(bot).map(id=>get('ai_connections',id)).filter(c=>c?.enabled&&secret('bot-ai:'+c.id).token);
export function connectionHealth(c){const h=get('settings','ai-health:'+c.id)||{};return {...h,id:c.id,inFlight:inflight.get(c.id)||0,state:!c.enabled?'disabled':!secret('bot-ai:'+c.id).token?'missing_key':h.configVersion!==c.version?'untested':h.cooldownUntil&&Date.parse(h.cooldownUntil)>Date.now()?'cooldown':h.lastError?'retry_ready':h.lastSuccessAt?'healthy':'untested',errorRate:h.attempts?Math.round(h.errors/h.attempts*1000)/10:0};}
export async function trackedCall(c,prompt,provider=requestProvider){const started=Date.now();inflight.set(c.id,(inflight.get(c.id)||0)+1);try{const result=await provider(c,prompt);record(c,null,started);return result;}catch(err){record(c,err,started);throw err;}finally{const n=(inflight.get(c.id)||1)-1;if(n)inflight.set(c.id,n);else inflight.delete(c.id);}}
function record(c,err,started){if(get('ai_connections',c.id)?.version!==c.version)return;const old=get('settings','ai-health:'+c.id)||{},status=err?.status||0;const duration=err?(status===429?60000:[401,403,404].includes(status)?300000:15000):0;put('settings',{...old,id:'ai-health:'+c.id,configVersion:c.version,attempts:(old.attempts||0)+1,errors:(old.errors||0)+(err?1:0),quotaErrors:(old.quotaErrors||0)+(status===429?1:0),consecutiveErrors:err?(old.consecutiveErrors||0)+1:0,lastAttemptAt:new Date().toISOString(),lastSuccessAt:err?old.lastSuccessAt:new Date().toISOString(),lastError:err?String(err.message).replaceAll(secret('bot-ai:'+c.id).token||'__no_key__','[API key đã ẩn]').slice(0,1200):'',lastStatus:status,lastLatencyMs:Date.now()-started,cooldownUntil:duration?new Date(Date.now()+duration).toISOString():null});}
export async function pooledCall(bot,prompt,provider=requestProvider){const candidates=configuredConnections(bot).filter(c=>{const h=connectionHealth(c);return h.state!=='cooldown';});if(!candidates.length){const configured=configuredConnections(bot),health=configured.map(connectionHealth),retryable=health.some(h=>[408,429,502,503,504].includes(h.lastStatus));throw Object.assign(Error(configured.length?'Các kết nối AI đang tạm nghỉ sau lỗi; hệ thống sẽ thử lại sau.':'Tất cả kết nối AI đang tắt hoặc thiếu khóa.'),{status:configured.length?503:400,retryable,retryAt:health.map(h=>h.cooldownUntil).filter(Boolean).sort()[0]});}const cursor=get('settings','ai-pool:'+bot.id)?.cursor||0,start=cursor%candidates.length;put('settings',{id:'ai-pool:'+bot.id,cursor:cursor+1});const attempts=[];for(let i=0;i<candidates.length;i++){const c=candidates[(start+i)%candidates.length];try{const text=await trackedCall(c,prompt,provider);if(get('ai_connections',c.id)?.version!==c.version)throw Error('Cấu hình kết nối đã thay đổi trong lúc gọi AI.');attempts.push({connectionId:c.id,status:'success'});return {text,connectionId:c.id,attempts};}catch(err){attempts.push({connectionId:c.id,status:'error',code:err.status||0});}}throw Object.assign(Error('Không có kết nối AI phản hồi thành công. Đã thử '+attempts.length+' kết nối; xem tình trạng từng kết nối.'),{attempts,status:503,retryable:attempts.some(a=>[408,429,502,503,504].includes(a.code)),retryAt:configuredConnections(bot).map(c=>connectionHealth(c).cooldownUntil).filter(Boolean).sort()[0]});}
