import {invalidatePlanDataReads} from './management-model.js';

const pageTtl=15000;
const pages=new Map();
const pending=new Map();
let generation=0;
let ready=false;

export function planFrameReady(){
 if(ready)return;
 ready=true;
 if(window.parent!==window)window.parent.postMessage({type:'qld:plan-ready'},location.origin);
}

export function invalidatePlanPages(){
 generation++;
 pages.clear();
 pending.clear();
 invalidatePlanDataReads();
 window.dispatchEvent(new Event('qld:plan-pages-changed'));
 if(window.parent!==window)window.parent.postMessage({type:'qld:plan-roster-changed'},location.origin);
}

async function readPage(key,retry){
 if(pending.has(key))return pending.get(key);
 const version=generation;
 const request=(async()=>{
  const response=await fetch('/api/plans/learners?'+key+(retry?'&retry=1':''),{
   cache:'no-store',signal:AbortSignal.timeout(30000)
  });
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Chưa tải được danh sách học viên.');
  if(version===generation){
   pages.delete(key);
   pages.set(key,{data,at:Date.now()});
   if(pages.size>48)pages.delete(pages.keys().next().value);
  }
  return data;
 })().finally(()=>{if(pending.get(key)===request)pending.delete(key);});
 pending.set(key,request);
 return request;
}

export function usePlanPage(React,params,{enabled=true,notifyFrame=false}={}){
 const [attempt,setAttempt]=React.useState(0);
 const [revision,setRevision]=React.useState(generation);
 const [state,setState]=React.useState({});
 const previous=React.useRef();
 const requestedRetry=React.useRef(0);
 const key=new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([,value])=>value!=null&&value!==''))).toString();
 const cached=pages.get(key);
 const current=state.key===key&&state.revision===revision&&state.attempt===attempt;
 const data=revision===generation&&(current?state.data||cached?.data:cached?.data)||undefined;
 const error=current?state.error:undefined;
 React.useEffect(()=>{
  if(data)previous.current={key,data,revision};
 },[key,data,revision]);
 React.useEffect(()=>{
  const change=()=>setRevision(generation);
  window.addEventListener('qld:plan-pages-changed',change);
  return ()=>window.removeEventListener('qld:plan-pages-changed',change);
 },[]);
 React.useEffect(()=>{
  if(!enabled)return;
  const retry=requestedRetry.current!==attempt;
  requestedRetry.current=attempt;
  if(!retry&&cached&&Date.now()-cached.at<pageTtl)return;
  let current=true;
  const timer=setTimeout(()=>{
   readPage(key,retry).then(data=>{
    if(current)setState({key,attempt,revision,data});
   }).catch(error=>{
    if(current)setState({key,attempt,revision,error:error.message});
   });
  },params.search?180:0);
  return ()=>{current=false;clearTimeout(timer);};
 },[key,revision,attempt,enabled]);
 React.useEffect(()=>{if(notifyFrame&&(data||error))planFrameReady();},[data,error,notifyFrame]);
 return {data,error,pending:enabled&&!data&&!error,
  previous:previous.current?.revision===revision?previous.current:undefined,
  retry:()=>setAttempt(n=>n+1)};
}

export function planRosterStatus(jsx,source,initial=false){
 if(source.error)return jsx.jsxs('div',{className:'plan-source-status',role:'alert',children:[
  jsx.jsx('span',{children:source.error}),
  jsx.jsx('button',{type:'button',className:'btn',onClick:source.retry,children:'Thử lại'})
 ]});
 if(!source.pending)return null;
 if(initial&&!ready&&window.parent!==window)return null;
 if(!initial)return jsx.jsx('progress',{className:'plan-page-progress','aria-label':'Đang tải kết quả'});
 return jsx.jsx('div',{className:'plan-roster-skeleton',role:'status','aria-label':'Đang tải học viên',
  children:Array.from({length:6},(_,index)=>jsx.jsxs('div',{children:[jsx.jsx('span',{}),jsx.jsx('span',{})]},index))
 });
}

export function createRemotePlanCards(React,jsx,Pager){
 return function RemotePlanCards({initial,query,group,render,label}){
  const [page,change]=React.useState(0);
  const source=usePlanPage(React,{...query,group,page},{enabled:page>0||!initial.rows.length&&initial.count>0});
  const data=(page===0&&initial.rows.length?initial:source.data)||initial;
  return jsx.jsxs(jsx.Fragment,{children:[
   planRosterStatus(jsx,source),
   data.rows.map(render),
   jsx.jsx(Pager,{count:data.count,page:data.page,size:24,change,label:'Phân trang '+label})
  ]});
 };
}
