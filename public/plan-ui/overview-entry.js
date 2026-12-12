export function usePlanOverview(React){
 const [source,setSource]=React.useState({pending:true});
 const [attempt,retry]=React.useState(0);
 React.useEffect(()=>{
  const abort=new AbortController();
  const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(20000)]);
  let timer;
  async function load(retrySource=false){
   try{
    const response=await fetch('/api/overview/learners?scope=management'+(retrySource?'&retry=1':''),{cache:'no-store',signal});
    if(abort.signal.aborted)return;
    if(response.status===403){setSource({});return;}
    const data=await response.json();
    if(abort.signal.aborted)return;
    if(!response.ok)throw Error(data.error||'Chưa tải được số liệu tổng hợp học viên.');
    if(data.pending){
     if(signal.aborted)throw signal.reason;
     setSource({pending:true});
     timer=setTimeout(load,2000);
     return;
    }
    if(!data.stats)throw Error('Nguồn số liệu tổng hợp học viên trả dữ liệu không hợp lệ.');
    if(!abort.signal.aborted)setSource({data});
   }catch(error){
    if(!abort.signal.aborted)setSource(previous=>({...previous,pending:false,
     error:signal.aborted?'Chưa tải kịp số lượt mở bài.':error.message||'Chưa tải được số lượt mở bài.'}));
   }
  }
  void load(attempt>0);
  return ()=>{abort.abort();clearTimeout(timer);};
 },[attempt]);
 return [source,()=>retry(previous=>previous+1)];
}
