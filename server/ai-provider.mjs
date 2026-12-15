import {fail,required} from './domain.mjs';
import {secret} from './store.mjs';
export function normalizeModel(provider,value){let model=required(value,'Model',150);if(provider==='gemini'){model=model.replace(/^models\//,'');if(!/^[a-z0-9][a-z0-9._-]*$/.test(model))fail('Model Gemini phải là mã API (ví dụ dạng gemini-...-flash), không phải tên hiển thị như “Gemini 3.6”. Bấm Tải danh sách model và chọn mã được trả về.');}return model;}
function safeMessage(value,key){let message=String(value||'').replaceAll(key,'[API key đã ẩn]').replace(/AIza[\w-]+/g,'[API key đã ẩn]');return message.slice(0,1200);}
async function responseJSON(r,key,provider){
 let data;
 try{
  data=await r.json();
 }catch(err){
  // Intermediaries can send an HTML or empty response with a rate-limit status.
  const status=[408,429,504].includes(r.status)?r.status
   :err.name==='TimeoutError'||err.name==='AbortError'?504:502;
  fail('Dịch vụ AI trả kết quả không phải JSON (HTTP '+r.status+').',status);
 }
 if(r.ok)return data;
 const error=data?.error;
 const message=safeMessage(error?.message||error?.status||'Không có thông tin chi tiết',key);
 const quota=[error?.code,error?.type,error?.status].some(code=>
  /^(insufficient_quota|quota_exceeded|resource_exhausted|rate_limit_exceeded)$/i.test(code));
 let help='';
 if(r.status===404)help='Kiểm tra model có trong danh sách và hỗ trợ generateContent.';
 if(r.status===401||r.status===403)help='Kiểm tra API key và quyền của project.';
 if(r.status===429&&provider==='gemini'){
  const details=Array.isArray(error?.details)?error.details:[];
  const violations=details.flatMap(d=>d?.violations||[]);
  const zeroLimit=/\blimit\s*:\s*0\b/i.test(message)||violations.some(v=>String(v?.quotaValue)==='0');
  help=zeroLimit?'Google trả hạn mức bằng 0 cho model/project đang gọi; chưa thể kết luận bạn đã dùng hết quota. Kiểm tra đúng project của API key và đúng model trong AI Studio → Rate Limit → All models; hạn mức Antigravity không phải hạn mức của model Gemini này. Tạo key khác trong cùng project không tăng hạn mức.':'Google đang giới hạn yêu cầu của model/project (RPM, TPM hoặc RPD). Kiểm tra đúng model và project của API key trong AI Studio, rồi thử lại theo thời gian Google thông báo.';
 }
 const status=quota?429:r.status>=500&&r.status!==504?502:r.status;
 fail('Dịch vụ AI lỗi HTTP '+r.status+': '+message+(help?' '+help:''),status);
}
export async function listModels(provider,key,fetcher=fetch){if(!key)fail('Nhập API key hoặc chọn kết nối đã lưu.');if(!['gemini','openai'].includes(provider))fail('Nhà cung cấp không hợp lệ');const base=provider==='gemini'?'https://generativelanguage.googleapis.com/v1beta/models':'https://api.openai.com/v1/models';const headers=provider==='gemini'?{'x-goog-api-key':key}:{Authorization:'Bearer '+key};const models=[];let token='';for(let page=0;page<20;page++){const url=new URL(base);if(provider==='gemini'){url.searchParams.set('pageSize','1000');if(token)url.searchParams.set('pageToken',token);}const data=await responseJSON(await fetcher(url,{headers,signal:AbortSignal.timeout(30000)}),key,provider);if(provider==='gemini'){models.push(...(data.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>({id:m.name.replace(/^models\//,''),name:m.displayName||m.name})));token=data.nextPageToken||'';if(!token)break;}else{models.push(...(data.data||[]).map(m=>({id:m.id,name:m.id})));break;}}return [...new Map(models.map(m=>[m.id,m])).values()].sort((a,b)=>a.id.localeCompare(b.id));}
export async function requestProvider(connection,prompt,fetcher=fetch){
 return generate(connection,secret('bot-ai:'+connection.id).token,prompt,fetcher);
}

export function requestLegacyOpenAI({token,model},input,instructions,fetcher=fetch){
 return generate({provider:'openai',model},token,input,fetcher,instructions);
}

async function generate(connection,key,prompt,fetcher,instructions){
 if(!key)fail('Chưa có API key');
 const model=normalizeModel(connection.provider,connection.model),headers={'Content-Type':'application/json'};
 let url,body;
 if(connection.provider==='openai'){
  url='https://api.openai.com/v1/responses';
  headers.Authorization='Bearer '+key;
  if(connection.organizationId)headers['OpenAI-Organization']=connection.organizationId;
  if(connection.projectId)headers['OpenAI-Project']=connection.projectId;
  body={model,input:prompt,...(instructions?{instructions}:{})};
 }else{
  url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent';
  headers['x-goog-api-key']=key;
  body={contents:[{parts:[{text:prompt}]}]};
 }
 let response;
 try{
  response=await fetcher(url,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});
 }catch(err){
  if(err.name==='TimeoutError'||err.name==='AbortError')fail('Dịch vụ AI phản hồi quá thời gian chờ.',504);
  fail('Không kết nối được dịch vụ AI. Kiểm tra mạng của máy chủ.',502);
 }
 const data=await responseJSON(response,key,connection.provider);
 const text=connection.provider==='openai'
  ?(data.output||[]).flatMap(o=>o.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join(instructions?'\n':'')
  :(data.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');
 if(!text.trim()){
  const reason=data.promptFeedback?.blockReason||data.candidates?.[0]?.finishReason||'EMPTY_RESPONSE';
  fail('AI không trả nội dung văn bản: '+safeMessage(reason,key),502);
 }
 return text;
}
