// Keep the signing endpoint same-origin. The preview sends the workspace ID,
// while Plan management sends the canonical learner ID.
export function planVideoTransform(code,preview=false){
 const endpoint=preview
  ? `{...Object.fromEntries([...new URLSearchParams(location.search)].filter(([key])=>key==='handoff'||key==='customer')),video:credentials.video_id}`
  : `{canonical:credentials.customer_id,video:credentials.video_id}`;
 const pattern=/supabase\.functions\.invoke\(['"]get-bunny-video-token['"],\s*\{\s*body:\s*credentials\s*\}\)/;
 if(!pattern.test(code))throw Error('ClientView Bunny token request anchor changed.');
 return code.replace(pattern,`fetch('/api/plan-video?'+new URLSearchParams(${endpoint}),{cache:'no-store'}).then(async response=>{const data=await response.json();return response.ok?{data,error:null}:{data:null,error:new Error(data.error||'Không thể mở video.')};})`)
  .replace(/selfApprovalCode\.length\s*<\s*[456]/g,'selfApprovalCode.length !== 4')
  .replace(/(setSelfApprovalCode\([^\n]+?\.slice\(0,\s*)[456](\)\))/g,(_,prefix,suffix)=>prefix+'4'+suffix);
}
