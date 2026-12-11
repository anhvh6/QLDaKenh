import {createHash} from 'node:crypto';
import {assertAccess} from './access-control.mjs';
import {guardAccessRequest} from './access-guard.mjs';
import {fail,permission} from './domain.mjs';
import {planRoute} from './plan-bridge.mjs';
import {learnerRoute} from './learner-profile.mjs';
import {readPlanCatalog,readPlanProfile,readLearner,readLearnerActivity} from './supabase.mjs';
import {planFor} from './taophacdo.mjs';

const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const allowedVideoHosts=new Set(['iframe.mediadelivery.net','player.mediadelivery.net','video.phacdo.com']);
function isVideo(link,id){
 const text=String(link||'').trim();
 if(uuid.test(text))return text.toLowerCase()===id;
 try{
  const url=new URL(text);
  return url.protocol==='https:'&&!url.username&&!url.password&&
   (allowedVideoHosts.has(url.hostname)||url.hostname.endsWith('.b-cdn.net'))&&
   url.pathname.toLowerCase().split('/').includes(id);
 }catch{return false;}
}
export function signPlanVideo(data,value,{key=process.env.BUNNY_STREAM_TOKEN_AUTH_KEY,library=process.env.BUNNY_LIBRARY_ID,time=Date.now()}={}){
 const video=String(value||'').toLowerCase();
 if(!uuid.test(video))fail('Mã Bunny video không hợp lệ.');
 const links=[...(data.tasks||[]).filter(row=>!row.is_deleted).map(row=>row.link),
  ...(Array.isArray(data.customer?.sidebar_blocks_json)?data.customer.sidebar_blocks_json.map(row=>row.video_link):[])];
 if(!links.some(link=>isVideo(link,video)))fail('Video này không thuộc phác đồ đang xem.',403);
 if(!key||!/^\d{1,12}$/.test(library||''))fail('Chưa cấu hình Bunny Stream cho bản xem phác đồ.',503);
 const expires=Math.floor(time/1000)+300;
 const token=createHash('sha256').update(key+video+expires).digest('hex');
 const embed=new URL('https://iframe.mediadelivery.net/embed/'+library+'/'+video);
 embed.search=new URLSearchParams({token,expires,autoplay:'false',responsive:'true'});
 return {signed_embed_url:embed.href};
}
export async function planVideoRoute(user,url){
 permission(user,'customers');
 const selectors=['customer','handoff','canonical'].filter(key=>url.searchParams.has(key));
 if(selectors.length!==1)fail('Chọn phác đồ xem video.');
 const [selector]=selectors;
 const id=url.searchParams.get(selector);
 if(!/^[\w.:-]{1,200}$/.test(id))fail('Mã hồ sơ không hợp lệ.');
 let data;
 if(selector==='canonical'){
  // Full Plan management can list learners outside a chat-team scope.
  assertAccess(user,'menu.phacdo');
  assertAccess(user,'plan.view_plan');
  assertAccess(user,'plan.view_students');
  const learner=await readLearner(id);
  if(!learner)fail('Không tìm thấy phác đồ.',404);
  const customer={...learner,...await readPlanProfile(id)};
  const tasks=customer.is_customized?(await readLearnerActivity(id,true)).tasks:planFor(customer,(await readPlanCatalog()).tasks,[]);
  data={customer,tasks};
 }else{
  const path=selector==='handoff'?'/api/plans/'+encodeURIComponent(id)+'/preview':
   '/api/care/customers/'+encodeURIComponent(id)+'/learner/preview';
  guardAccessRequest(user,path,'GET',url);
  data=selector==='handoff'?await planRoute(path,'GET',{},user,url):await learnerRoute(path,'GET',{},user);
 }
 return signPlanVideo(data,url.searchParams.get('video'));
}
