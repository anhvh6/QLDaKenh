export function usePlanOverview(React){
 const [source,setSource]=React.useState({});
 const [attempt,retry]=React.useState(0);
 React.useEffect(()=>{
  const abort=new AbortController();
  const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(20000)]);
  fetch('/api/overview/learners?scope=management'+(attempt?'&retry=1':''),{cache:'no-store',signal})
   .then(async response=>{
    if(response.status===403)return null;
    const data=await response.json();
    if(!response.ok||!data.stats)throw Error(data.error||'Chưa tải được số liệu tổng hợp học viên.');
    return data;
   }).then(data=>{
    if(!abort.signal.aborted)setSource(data?{data}:{});
   }).catch(error=>{
    if(!abort.signal.aborted)setSource(previous=>({...previous,error:error.message||'Chưa tải được số liệu tổng hợp học viên.'}));
   });
  return ()=>abort.abort();
 },[attempt]);
 return [source,()=>retry(previous=>previous+1)];
}
