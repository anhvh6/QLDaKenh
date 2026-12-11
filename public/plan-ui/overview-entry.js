// Reuse the management dashboard's own click handlers, rather than a second filter implementation.
const key=new URLSearchParams(location.search).get('overview');
const labels={new:/^\d[\d.,]*\s+Mới$/i,noPlan:/^\d[\d.,]*\s+Chưa có PĐ$/i,consultation:/^\d[\d.,]*\s+Chưa TV$/i,deposit:/^\d[\d.,]*\s+Đặt cọc$/i,active:/^\d[\d.,]*\s+Hoạt động$/i,expiring:/^\d[\d.,]*\s+Sắp hết hạn$/i,opened:/^HV VÀO HỌC\s*:\s*\d+/i};
if(labels[key]){
 let done=false;const apply=()=>{if(done)return;const candidates=[...document.querySelectorAll(key==='opened'?'button':'div')];const el=candidates.find(el=>labels[key].test(el.textContent.replace(/\s+/g,' ').trim())&&(key==='opened'||el.querySelector('svg')));if(!el)return;done=true;observer.disconnect();setTimeout(()=>{el.click();el.scrollIntoView({block:'nearest'});},300);};
 const observer=new MutationObserver(apply);observer.observe(document.documentElement,{childList:true,subtree:true});apply();setTimeout(()=>observer.disconnect(),60000);
}

const source=document.createElement('div');
source.className='notice plan-source-status';
source.setAttribute('role','status');
const root=document.getElementById('root');
root.before(source);
const label=document.createElement('span');
const retry=document.createElement('button');
retry.type='button';
retry.className='btn small';
retry.textContent='Thử lại';
retry.hidden=true;
source.append(label,retry);

async function checkSource(reload=false){
 label.textContent='Đang kiểm tra nguồn học viên…';
 retry.hidden=true;
 try{
  const response=await fetch('/api/proxy/supabase/rest/v1/customers?select=customer_id&status=neq.DELETED&limit=1',
   {cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error(response.status===401||response.status===403?
   'Phiên đăng nhập hoặc quyền xem học viên cần được kiểm tra.':'Không đọc được nguồn học viên Supabase.');
  const rows=await response.json();
  if(!Array.isArray(rows))throw Error('Nguồn học viên trả dữ liệu không hợp lệ.');
  root.hidden=false;
  if(reload){location.reload();return;}
  if(!rows.length){label.textContent='Nguồn học viên chưa có hồ sơ.';return;}
  label.textContent='Nguồn học viên Supabase đã phản hồi.';
  const overview=await fetch('/api/overview/learners',{cache:'no-store',signal:AbortSignal.timeout(8000)})
   .then(response=>response.ok?response.json():null).catch(()=>null);
  if(overview?.updatedAt&&overview.stats){
   const timestamp=new Date(overview.updatedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
   label.textContent='Tổng hồ sơ học viên · '+
    Number(overview.stats.total||0).toLocaleString('vi-VN')+' · Cập nhật '+timestamp+' (giờ VN).';
   if(overview.stale)label.textContent+=' Đang hiển thị lần đồng bộ trước.';
  }else source.hidden=true;
 }catch(error){
  root.hidden=true;
  label.textContent=error.name==='TimeoutError'?'Nguồn học viên phản hồi quá lâu.':error.message;
  retry.hidden=false;
 }
}
retry.addEventListener('click',()=>void checkSource(true));
void checkSource();
