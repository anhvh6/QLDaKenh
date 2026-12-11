import {SUPABASE_URL} from './store.mjs';

export function planServiceHeaders(){
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!SUPABASE_URL||!key)throw Object.assign(Error('Chưa cấu hình kết nối phác đồ Supabase.'),{status:503});
 return {apikey:key,...(!key.startsWith('sb_secret_')?{Authorization:'Bearer '+key}:{})};
}

export function planActionRequest(url,headers){
 return async (table,params,method='GET',data,prefer)=>{
  const target=new URL('/rest/v1/'+table,url);
  target.search=new URLSearchParams(params);
  const response=await fetch(target,{method,redirect:'error',signal:AbortSignal.timeout(10000),
   headers:{...headers,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},
   ...(data===undefined?{}:{body:JSON.stringify(data)})});
  if(!response.ok)throw Object.assign(Error('Không thể đọc hoặc cập nhật nguồn phác đồ. Vui lòng thử lại.'),{status:503});
  return response.status===204?null:response.json();
 };
}
export const planServiceRequest=()=>planActionRequest(SUPABASE_URL,planServiceHeaders());
