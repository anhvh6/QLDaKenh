// The checked-in T4 bundles are pinned upstream artifacts. Keep local behavior
// in management-model.js and fail the build if an upstream integration point moves.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {applyWorkspaceDesign} from './apply-workspace-design.mjs';

function replaceOnce(code,before,after){
 const first=code.indexOf(before);
 if(first<0||code.indexOf(before,first+before.length)>=0)throw Error('Review Plan bundle anchor: '+before.slice(0,120));
 return code.slice(0,first)+after+code.slice(first+before.length);
}
function replaceSection(code,start,end,after){
 const first=code.indexOf(start);
 const last=code.indexOf(end,first+start.length);
 if(first<0||last<0)throw Error('Review Plan bundle section: '+start);
 return code.slice(0,first)+after+code.slice(last);
}
const imports=`import {dashboardGroups,progressLabel,readPlanPages,createPlanPagination,planWorkspaceNav,planSourceError,overviewEntry,readMasterCatalog,openWorkspaceLearner} from '/plan-ui/management-model.js';
import {learnerCycleSummary,learnerDayKey} from '/learner-cycle-model.js';
import {usePlanOverview} from '/plan-ui/overview-entry.js';
`;

function patchManagement(code){
 const edit=(before,after)=>{code=replaceOnce(code,before,after);};
 const section=(start,end,after)=>{code=replaceSection(code,start,end,after);};
 // Keep page controls in the iframe. The parent can render its own chrome without
 // reconciling away React-owned portal nodes in the middle of an interaction.
 section('const Dc=({children:', '!a&&g.jsxs("header"', 'const Dc=({children:t,title:e,onBack:n,onIconClick:r,onTitleClick:i,actions:s})=>{return g.jsxs("div",{className:"min-h-screen bg-[#F8FAFC] flex flex-col",children:[');
 edit('!a&&g.jsxs("header"', 'g.jsxs("header"');
 edit('sticky top-0 z-50 bg-white border-b border-blue-100','relative bg-white border-b border-blue-100');
 section('actions:g.jsxs("div",{className:"row",children:[p("add_student")', ',children:[g.jsxs("div",{className:"flex flex-col gap-4 sm:gap-6 pb-20"', '');
 edit('onIconClick:p("add_student")?bi:void 0,,','onIconClick:p("add_student")?bi:void 0,');
 edit('children:[X&&j.length===0&&e!=="migrate"?', 'children:[s&&planWorkspaceNav(g,e,Ue,S),z&&["dashboard","management","analytics"].includes(e)&&planSourceError(g,z,()=>Re(!0)),z&&!j.length&&["dashboard","management","analytics"].includes(e)?null:X&&j.length===0&&["dashboard","management","analytics"].includes(e)?');


 return code;
}

function patchManagementData(code){
 const edit=(before,after)=>{code=replaceOnce(code,before,after);};
 const section=(start,end,after)=>{code=replaceSection(code,start,end,after);};
 edit('[V,q]=A.useState(null);A.useEffect(()=>{let ie=!0,J=""', '[V,q]=A.useState(null),sourceLoaded=A.useRef(null),activeSession=A.useRef(s);activeSession.current=s;A.useEffect(()=>{let ie=!0,J=""');
 edit('if(!["dashboard","management","analytics"].includes(e)&&!ie){Z(!1);return}ie||localStorage.getItem("mega_products_cache");try{Y(null);const Te=await Mt.getCustomers();', 'if(!["dashboard","management","analytics"].includes(e)&&!ie){Z(!1);return}if(!ie&&sourceLoaded.current===s)return;try{Y(null);if(!j.length)Z(!0);const Te=await Mt.getCustomers();if(activeSession.current!==s)return;sourceLoaded.current=s;');
 edit(',Y("Không thể tải dữ liệu.")}finally{Z(!1)}};A.useEffect', ';if(activeSession.current===s)Y("Không tải được danh sách học viên từ Supabase.")}finally{if(activeSession.current===s)Z(!1)}};A.useEffect');
 edit('sourceLoaded.current=s;if(Date.now()-he.current<1e4&&!ie)return;', 'sourceLoaded.current=s;');
 // Data source methods keep the existing Supabase client and projections.
 edit('async getCustomers(){const{data:e,error:n}=await Ct.from("customers").select(`','async getCustomers(){return readPlanPages(()=>Ct.from("customers").select(`');
 edit('.order("created_at",{ascending:!1});if(n)throw n;return e||[]}async getCustomerById(e){', '.order("created_at",{ascending:!1}).order("id",{ascending:!0}))}async getCustomerById(e){');
 section('async getAllMasterTasks(){','async getCustomPlan(', `async getAllMasterTasks(){
  return readMasterCatalog();
 }
 async getPlan(value){
  const rows=await readMasterCatalog();
  return rows.filter(row=>row.video_date===qt(value)).sort((a,b)=>a.day-b.day||a.sort_order-b.sort_order);
 }
 `);
 edit('const a=await n0.getProducts(),o=await yn.getAllMasterTasks(),u=new Map;', 'const [a,o]=await Promise.all([n0.getProducts().catch(()=>[]),yn.getAllMasterTasks()]),u=new Map;');
 edit('nhom:p||h','nhom:p||""');
 edit('const t=await yn.getAllMasterTasks(),n=(await yn.getCustomers()).filter(s=>s.status==="ACTIVE"&&s.video_date),r={};','const [t,learners]=await Promise.all([yn.getAllMasterTasks(),yn.getCustomers().catch(()=>null)]),n=(learners||[]).filter(s=>s.status==="ACTIVE"&&s.video_date),r={};');
 edit('active_students:r[a]||0','active_students:learners?(r[a]||0):null');
 edit('Ie=Q.reduce((De,Be)=>De+(Be.active_students||0),0);','Ie=Q.some(group=>group.active_students===null)?null:Q.reduce((De,Be)=>De+Be.active_students,0);');
 edit('children:Rt.studentCount','children:Rt.studentCount??"—"');
 edit('(Q.active_students||0)===0&&','Q.active_students===0&&');
 edit('onMouseEnter:()=>Ar.getPlanEditorData(void 0,B.customer_id),','');
 edit('const[e,n]=A.useState([]),[r,i]=A.useState([]),[s,a]=A.useState([]),[o,u]=A.useState(!0)', 'const[catalogError,setCatalogError]=A.useState(""),[e,n]=A.useState([]),[r,i]=A.useState([]),[s,a]=A.useState([]),[o,u]=A.useState(!0)');
 edit('zn=A.useCallback(async Q=>{u(!0);try{const Ie=await Ar.getVideoGroups()', 'zn=A.useCallback(async Q=>{u(!0);setCatalogError("");try{const Ie=await Ar.getVideoGroups()');
 edit('catch(Ie){console.error("Lỗi khởi tạo:",Ie)}finally{u(!1)}', 'catch(Ie){setCatalogError(Ie.message||"Chưa tải được nhóm video.")}finally{u(!1)}');
 edit('g.jsx("label",{className:"text-[11px] font-black text-blue-600 uppercase tracking-widest px-1",children:"Chọn Nhóm Video"})', 'catalogError&&planSourceError(g,catalogError,()=>zn(r[0])),g.jsx("label",{className:"text-[11px] font-black text-blue-600 uppercase tracking-widest px-1",children:"Chọn Nhóm Video"})');
 // Staff previews use authenticated plan reads. Learner-token routes stay separate.
 edit('token:r.token,onNavigate:o?Ue:void 0,isAdmin:o', 'token:o?void 0:r.token,onNavigate:o?Ue:void 0,isAdmin:o');


 return code;
}

function patchLearnerLists(code){
 const edit=(before,after)=>{code=replaceOnce(code,before,after);};
 const section=(start,end,after)=>{code=replaceSection(code,start,end,after);};
 edit('[N,P]=A.useState(!1),[D,O]', '[N,P]=A.useState(()=>overviewEntry()==="opened"),[D,O]');
 edit('[j,F]=A.useState(null),[$,K]=A.useState(null),[X,Z]=A.useState({expired:!0,deleted:!0})', '[j,F]=A.useState(()=>["new","active","expiring","consultation","deposit","noPlan"].includes(overviewEntry())?overviewEntry():null),[$,K]=A.useState(null),[X,Z]=A.useState({expired:!0,deleted:!0})');
 section('qs=()=>{const B=new Date,H=B.getDate()', 'const ln=A.useMemo(()=>Cv(i),[i])', `clearFilters=(next=null)=>{
  x("");_("");I("");F(typeof next==="string"?next:null);P(next==="opened");O(null);
  R(Object.fromEntries(["expiring","active","notStarted","expired","deleted"].map(key=>[key,{from:"",to:""}])));
 };
 A.useEffect(()=>{if(e==="add")bi();if(n)Z(previous=>({...previous,[n]:false}));},[e,n]);
 A.useEffect(()=>{window.addEventListener("qld:clear-plan-filters",clearFilters);return ()=>window.removeEventListener("qld:clear-plan-filters",clearFilters);},[]);
 `);
 // The bound functions and local state here are the existing dashboard's UI.
 section('Ks=qt(new Date),Pi=new Date;', ',ze=(B,H)=>', `today=learnerDayKey(Date.now()),
 [overview,retryOverview]=usePlanOverview(A),
 openedIds=A.useMemo(()=>new Set(overview.data?.today===today?overview.data.openedLearnerIds||[]:[]),[overview.data,today]),
 cycle=A.useMemo(()=>learnerCycleSummary(r,i,Date.now(),openedIds),[r,i,today,openedIds]),
 Ge=cycle.stats,ht=Ge.opened,
 listKey=JSON.stringify([v,D,j,N,S,T,k]),
 Se=A.useMemo(()=>dashboardGroups(r,{search:v,creator:D,filter:j,opened:N,openedIds,from:S,to:T,dates:k,today,cycle,
 sortCreated:row=>Date.parse(row.created_at)||0}),[r,listKey,today,cycle,openedIds]),
 tt=!!v.trim(),{Cards:PlanCards}=planPaging
 `);
 section('ge=A.useMemo(()=>r.filter(B=>B.status!==fn.DELETED)', ';return g.jsxs(Dc,{title:', 'ge=Ge.profit');
 edit('children:[T>0?T:0,"/",I<0?"HH":`${I}D`]', 'children:progressLabel(t,T)');
 edit('children:["HV VÀO HỌC ",g.jsxs("span",{className:"text-black ml-1",children:[":",ht]})]', 'children:["HV vào học hôm nay",g.jsx("span",{className:"text-black ml-1",children:ht})]');
 edit('ec(ge)]','ec(ge)," ₫ lợi nhuận"]');
 const openToggle='onClick:()=>P(!N),className:';
 edit(openToggle,'onClick:()=>clearFilters(N?null:"opened"), "aria-pressed":N,className:');
 for(const key of ['new','active','expiring','consultation','deposit','noPlan']){
  edit(`g.jsxs("div",{onClick:()=>F(j==="${key}"?null:"${key}"),className:`,
   `g.jsxs("button",{type:"button","aria-pressed":j==="${key}",onClick:()=>clearFilters(j==="${key}"?null:"${key}"),className:`);
 }
 section('onClick:()=>{x("");const B=qs();','className:"text-gray-400 hover:text-red-500 transition-all active:scale-90"', 'onClick:clearFilters,');
 edit('title:"Xóa tất cả bộ lọc",children:g.jsx(sF,{size:14})','title:"Xóa tất cả bộ lọc",children:"Xóa bộ lọc"');
 edit('children:[g.jsxs("div",{className:"flex flex-col gap-4",children:[g.jsxs("div",{className:"grid grid-cols-2 sm:flex sm:flex-wrap', 'children:[(overview.error||overview.data?.stale||overview.data?.refreshFailed||overview.data?.attendanceWarning)&&planSourceError(g,overview.error||overview.data?.attendanceWarning||"Đang dùng lần tổng hợp gần nhất.",retryOverview),g.jsxs("div",{className:"flex flex-col gap-4",children:[g.jsxs("div",{className:"grid grid-cols-2 sm:flex sm:flex-wrap');
 for(const [key,label] of Object.entries({newToday:'Mới tạo hôm nay',noPlan:'Chưa có phác đồ',deposit:'Đặt cọc',consultation:'Chưa tư vấn',expiring:'Sắp hết hạn',active:'Hoạt động',notStarted:'Chưa bắt đầu',expired:'Đã kết thúc',deleted:'Đã xóa'})){
  const rx=new RegExp('Se\\.'+key+'\\.map\\(B=>g\\.jsx\\(Va,\\{[^}]*?[\\s\\S]*?\\},B\\.customer_id\\)\\)');
  const current=code.match(rx)?.[0];
  if(!current)throw Error('Review Plan group: '+key);
  const render=current.slice(current.indexOf('B=>'),-1);
  edit(current,`g.jsx(PlanCards,{rows:Se.${key},render:${render},label:${JSON.stringify(label)}},listKey)`);
 }
 edit('Se.newToday.length===0&&Se.expiring.length===0&&Se.active.length===0&&Se.notStarted.length===0&&Se.expired.length===0&&Se.deleted.length===0', 'Object.values(Se).every(rows=>!rows.length)');
 const groupBoundary='g.jsxs("div",{id:"group-expired"';
 const spareGroups=`[["hold","Bảo lưu"],["other","Trạng thái khác"]].map(([name,label])=>Se[name].length>0&&g.jsxs("section",{children:[
  g.jsx(Ha,{icon:Ng,title:label,count:Se[name].length,colorClass:"text-blue-800",isCollapsed:!!X[name],onToggle:()=>$n(name)}),
  !X[name]&&g.jsx("div",{className:"grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6",children:g.jsx(PlanCards,{
   rows:Se[name],label,render:B=>g.jsx(Va,{customer:B,products:i,productMap:ln,onEdit:H=>t("plan-editor",{customerId:H,returnTo:"dashboard"}),onPreview:(H,ye)=>t("preview",{customerId:H,token:ye}),onDuplicate:H=>t("plan-editor",{templateId:H}),onCopyPlan:Wt,onDetail:H=>t("management",{customerId:H}),onCopyLink:ze,onCopyName:Gt,groupColor:"text-blue-600",groupIcon:Ng,checkPermission:h,onFilterCreator:U},B.customer_id)
  },listKey)})
 ]},name)),`;
 edit(groupBoundary,spareGroups+groupBoundary);
 edit('"Phiên bản hệ thống v2.5.0 • Cập nhật 2024"','"QL Phác đồ · MeGa Phương"');
 section('he=()=>{const se=new Date,Oe=se.getDate()', ',V=he(),[q,xe]', 'he=()=>({from:"",to:""})');
 edit('const be=se=>{F({...se}),D(se.customer_id),U(se.customer_id),K(!1)},et=', 'const be=se=>{F({...se}),D(se.customer_id),U(se.customer_id),K(!1)},openedTarget=A.useRef("");A.useEffect(()=>{if(!e){openedTarget.current="";return}const row=n.find(item=>item.customer_id===e);if(row&&openedTarget.current!==e){openedTarget.current=e;be(row)}},[e,n]);const et=');
 edit('id:`customer-row-${se.customer_id}`,onClick:()=>be(se)', 'id:`customer-row-${se.customer_id}`,tabIndex:0,onKeyDown:event=>{if(event.target===event.currentTarget&&["Enter"," "].includes(event.key)){event.preventDefault();be(se)}},onClick:()=>be(se)');
 edit('noPlan:Tt.filter(Je=>!Je.video_date).length','noPlan:Tt.filter(Je=>!Je.video_date&&!Je.is_customized).length');
 edit('Ue==="phac_do"?!se.video_date||String(se.video_date).trim()===""','Ue==="phac_do"?!se.is_customized&&(!se.video_date||String(se.video_date).trim()==="")');
 edit('An.map((se,Oe)=>{','An.slice(learnerPage*50,(learnerPage+1)*50).map((se,Oe)=>{Oe+=learnerPage*50;');
 const staffStart='),zn=()=>{if(!P)return null;';
 edit(staffStart,'),[requestedPage,setLearnerPage]=A.useState(0),learnerPage=Math.min(requestedPage,Math.max(0,Math.ceil(An.length/50)-1));A.useEffect(()=>setLearnerPage(0),[q,we,Pe,Ue]);const zn=()=>{if(!P)return null;');
 edit('},se.customer_id)})})]})})})]}),zn()', '},se.customer_id)})})]})})}),g.jsx(planPaging.Pager,{count:An.length,page:learnerPage,size:50,change:setLearnerPage,label:"Phân trang học viên"})]}),zn()');
 edit('ref:J,className:"w-full max-w-6xl','ref:J,className:"plan-learner-dialog w-full max-w-6xl');
 edit('className:"flex-1 overflow-y-auto p-6 sm:p-10 custom-scrollbar"','className:"min-h-0 flex-1 overflow-y-auto p-6 sm:p-10 custom-scrollbar"');
 edit('onClick:qe,disabled:R,children:R?', 'onClick:qe,disabled:R||!j.customer_name?.trim(),children:R?');
 edit('className:"flex flex-col sm:flex-row gap-3 sm:gap-4",children:[g.jsx("button",{onClick:()=>{t("dashboard"),D(null),K(!1)}', 'className:"flex flex-col sm:flex-row gap-3 sm:gap-4",children:[!se&&(!o||o("view_reports"))&&g.jsx("button",{type:"button",className:"btn",onClick:()=>openWorkspaceLearner(Oe.customer_id),children:"Hồ sơ 360°"}),g.jsx("button",{onClick:()=>{D(null),K(!1)}');
 edit('title:"Xóa bộ lọc",children:g.jsx(sF,{size:14})','title:"Xóa tất cả bộ lọc",children:"Xóa bộ lọc"');
 edit('if(!j.customer_name){alert("Vui lòng nhập tên học viên!")','if(!j.customer_name?.trim()){alert("Vui lòng nhập tên học viên!")');
 edit('title:"HỆ THỐNG QUẢN LÝ HỌC VIÊN",actions:g.jsxs("div",{className:"row",children:[g.jsxs("button",{className:"btn",onClick:()=>t("plan-editor")','title:"Hệ thống quản lý học viên",actions:g.jsxs("div",{className:"row",children:[(!o||o("add_student"))&&g.jsxs("button",{className:"btn",onClick:()=>t("plan-editor")');
 return code;
}

function patchEditor(code,embedded){
 const edit=(before,after)=>{code=replaceOnce(code,before,after);};
 if(embedded){
  edit('v(ge=>({...ge,video_date:ae}))','v(ge=>({...ge,video_date:ae,ma_vd:ge.ma_vd||Me.find(group=>group.video_date===ae)?.nhom||""}))');
  edit('p.video_date?se(p.video_date):D([])','p.video_date?se(p.video_date,p.ma_vd):D([])');
  edit('onClick:On,disabled:X||z,className:"flex items-center gap-1.5 text-blue','onClick:On,disabled:X||z||!x.trim(),className:"flex items-center gap-1.5 text-blue');
  edit('On=async()=>{if(!x){','On=async()=>{if(!x.trim()){');
  edit('customer_name:x,note:_','customer_name:x.trim(),note:_');
  edit('children:$n.map((re,Me)=>','children:!$n.length?g.jsx("tr",{children:g.jsx("td",{colSpan:5,className:"p-4",children:z?"Đang tải bài tập…":"Chưa có bài tập. Chọn nhóm video hoặc thêm bài tập."})}):$n.map((re,Me)=>');
 }else{
  edit('z.video_date?yl(z.video_date):tt([])','z.video_date?yl(z.video_date,z.ma_vd):tt([])');
  edit('onClick:Ui,disabled:Lt||N,className:"flex items-center gap-1.5 text-blue','onClick:Ui,disabled:Lt||N||!Zt.trim(),className:"flex items-center gap-1.5 text-blue');
  edit('Ui=async()=>{sn(!0);','Ui=async()=>{if(!Zt.trim())return;sn(!0);');
  edit('customer_name:Zt,note:Wt','customer_name:Zt.trim(),note:Wt');
  edit('children:Kl.map((g,M)=>','children:!Kl.length?c.jsx("tr",{children:c.jsx("td",{colSpan:5,className:"p-4",children:N?"Đang tải bài tập…":"Chưa có bài tập. Chọn nhóm video hoặc thêm bài tập."})}):Kl.map((g,M)=>');
 }
 return code;
}

function patchPlanMainFlow(code){
 const edit=(before,after)=>{code=replaceOnce(code,before,after);};
 edit('import {learnerCycleSummary,learnerDayKey}', 'import {learnerCycleSummary,learnerDayKey,learnerOverviewStatus}');
 edit('dates:k,today,cycle,','dates:k,today,');
 edit('(overview.error||overview.data?.stale||overview.data?.refreshFailed||overview.data?.attendanceWarning)&&planSourceError(g,overview.error||overview.data?.attendanceWarning||"Đang dùng lần tổng hợp gần nhất.",retryOverview),','');
 edit('children:ht})]})]})})]}),','children:overview.pending&&!ht?"…":ht})]})]})}), (overview.error||overview.data?.stale||overview.data?.refreshFailed||overview.data?.attendanceWarning)&&planSourceError(g,overview.error||overview.data?.attendanceWarning||"Số lượt mở bài đang dùng dữ liệu tổng hợp lần gần nhất.",retryOverview)]}),');
 edit('noPlan:Tt.filter(Je=>!Je.video_date&&!Je.is_customized).length','noPlan:Tt.filter(Je=>learnerOverviewStatus(Je,learnerDayKey(Date.now()))==="noPlan").length');
 edit('Ue==="phac_do"?!se.is_customized&&(!se.video_date||String(se.video_date).trim()==="")','Ue==="phac_do"?learnerOverviewStatus(se,learnerDayKey(Date.now()))==="noPlan"');
 edit('g.jsxs("div",{id:"group-expiring"','(!j||j==="expiring")&&g.jsxs("div",{id:"group-expiring"');
 edit('children:"Không có học viên nào"})]})]}),g.jsxs("div",{id:"group-active"', 'children:(v||D||S||T||k.expiring.from||k.expiring.to)?"Không có học viên sắp hết hạn khớp bộ lọc.":"Không có học viên sắp hết hạn."})]})]}),g.jsxs("div",{id:"group-active"');
 return code;
}

function patchPlanRoster(code){
 const edit=(before,after)=>{code=replaceOnce(code,before,after);};
 const section=(start,end,after)=>{code=replaceSection(code,start,end,after);};
 edit("import {usePlanOverview} from '/plan-ui/overview-entry.js';",`import {usePlanPage,planFrameReady,planRosterStatus,createRemotePlanCards,invalidatePlanPages} from '/plan-ui/roster-entry.js';
import {planProductsByKey,planLearnerFinance,planUnassigned,planLearnerColor} from '/plan-ui/roster-model.js';
import {readPlanCatalogGroups,readPlanAccess,readPlanToolLearners,invalidatePlanCatalogReads,readPlanDetail,readPlanProducts} from '/plan-ui/management-model.js';`);
 section('function r_(t){','function RE(t){','const r_=planUnassigned,Cv=planProductsByKey,wd=planLearnerFinance;');
 section('Nw=(t,e,n)=>','ope=(t,e,n)=>','Nw=(t,e,n)=>planLearnerColor(t,wd(t,e,n).cost),');
 section('getVideoGroups:async()=>{','getPlan:async(t,e,n)=>','getVideoGroups:readPlanCatalogGroups,');
 edit('const rows=await readMasterCatalog();','const rows=await readMasterCatalog(qt(value));');
 edit('return await yn.saveVideoGroupTasks(r,i),!0','return await yn.saveVideoGroupTasks(r,i),invalidatePlanCatalogReads(),!0');
 edit('return await yn.deleteVideoGroupTasks(e),!0','return await yn.deleteVideoGroupTasks(e),invalidatePlanCatalogReads(),!0');
 edit('deleteVideoTask:async t=>(await yn.deleteVideoTask(t),!0)','deleteVideoTask:async t=>(await yn.deleteVideoTask(t),invalidatePlanCatalogReads(),!0)');
 // Keep direct, scoped detail reads for editing, copying a private link and restoring.
 edit('const n=(await yn.getCustomers()).find(r=>r.customer_id===t);return n&&await yn.upsertCustomer', 'const n=await yn.getCustomerById(t);return n&&await yn.upsertCustomer');
 edit('(await yn.getCustomers()).find(a=>a.customer_id===t)','await yn.getCustomerById(t)');
 for(const action of ['DN={assignCourseVideos',',unassignCourseVideos']){
  const start=action+':async t=>{try{const n=';
  edit(start+'(await yn.getCustomers()).find(u=>u.customer_id===t)',start+'await yn.getCustomerById(t)');
 }
 section('return e?(console.warn("getPendingEmailRequests','},async verifySelfApprovalCode','if(e)throw e;return (t||[]).map(n=>({customer_id:n.customer_id,customer_name:n.customer_name,email:n.email,pending_email:n.pending_email,created_at:n.updated_at}))');
 edit('Mt.getPendingDeviceRequests(),Mt.getPendingEmailRequests()','readPlanDetail("approval-devices",Mt.getPendingDeviceRequests),readPlanDetail("approval-emails",Mt.getPendingEmailRequests)');

 edit('const Te=()=>fetch("/api/access/me",{credentials:"same-origin",cache:"no-store"}).then(async et=>{if(!et.ok)throw Error("Phiên đăng nhập không hợp lệ");return et.json()})','const Te=()=>readPlanAccess()');
 edit('J=He,F([]),K([]),a({user:et.user})','J=He,invalidatePlanPages(),F([]),K([]),a({user:et.user})');
 edit('ie&&(a(null),u(!1),x(!1))','ie&&(invalidatePlanPages(),a(null),u(!1),x(!1))');
 edit('if(!["dashboard","management","analytics"].includes(e)&&!ie){Z(!1);return}','if(e!=="analytics"){Z(!1);return}');
 edit('const Te=await Mt.getCustomers();if(activeSession.current!==s)return;','const Te=await readPlanToolLearners(Mt.getCustomers);if(activeSession.current!==s)return;');
 edit('if(!s)return;let ie=!0;const J=()=>n0.getProducts()', 'if(!s||!["dashboard","management","analytics","plan-editor"].includes(e))return;let ie=!0;const J=()=>readPlanProducts(n0.getProducts)');
 edit('window.removeEventListener("focus",J)}},[s,e]);const Pe=', 'window.removeEventListener("focus",J)}},[s,["dashboard","management","analytics","plan-editor"].includes(e)]);A.useEffect(()=>{if(!v&&(!s||!["dashboard","management","analytics","video-groups"].includes(e)))planFrameReady();},[s,v,e]);const Pe=');
 edit('const be=j.findIndex(He=>He.customer_id===ie.customer_id)===-1;', 'const be=!ie.customer_id;');
 edit('const $e=await Mt.upsertCustomer(He,J);return F','const $e=await Mt.upsertCustomer(He,J);invalidatePlanPages();sourceLoaded.current=null;return F');
 edit('try{await Mt.deleteCustomer(ie)}catch','try{await Mt.deleteCustomer(ie);invalidatePlanPages();sourceLoaded.current=null}catch');
 const shell='children:[s&&planWorkspaceNav(g,e,Ue,S),';
 edit(shell,shell+'e==="analytics"&&(!X||z)&&g.jsx(PlanReady,{}),');
 edit('z&&["dashboard","management","analytics"].includes(e)', 'z&&e==="analytics"');
 edit('z&&!j.length&&["dashboard","management","analytics"].includes(e)','z&&!j.length&&e==="analytics"');
 edit('X&&j.length===0&&["dashboard","management","analytics"].includes(e)','X&&j.length===0&&e==="analytics"');

 // Dashboard counters and group slices come from the same server snapshot.
 edit('filterStatus:n,customers:r,products:i,loading:s,onRefresh:a','filterStatus:n,products:i,onRefresh:a');
 edit('const p=B=>h?h(B):!0,[v,x]','const [r,loadToolRows]=A.useState([]),p=B=>h?h(B):!0,[v,x]');
 edit('await Mt.toggleCustomerPin(B,!de),a()', 'await Mt.toggleCustomerPin(B,!de)');
 section('today=learnerDayKey(Date.now()),',' ,ze=(B,H)=>',`query={view:"dashboard",search:v,creator:D,filter:j,opened:N?"1":"",from:S,to:T,
  ...Object.fromEntries(Object.entries(k).flatMap(([key,value])=>[[key+"From",value.from],[key+"To",value.to]]))},
 overview=usePlanPage(A,query,{notifyFrame:true}),retryOverview=overview.retry,
 shown=overview.data||overview.previous?.data,Ge=shown?.stats||{},ht=Ge.opened,
 listKey=JSON.stringify(query),Se=shown?.groups||{},
 tt=!!v.trim(),PlanCards=remotePlanCards
`);
 edit(' ,ze=(B,H)=>{const ye', ` ,ze=async(B,H)=>{try{if(H?.customer_id)H=await readPlanDetail(H.customer_id,Mt.getCustomerById)||H;}catch{K("Chưa tải được link phác đồ.");return}const ye`);
 edit('Ge.profit;return g.jsxs(Dc','Ge.profit;A.useEffect(()=>{if(ee||qe)readPlanToolLearners(Mt.getCustomers).then(loadToolRows).catch(error=>K(error.message));},[ee,qe]);if(!shown)return planRosterStatus(g,overview,true);return g.jsxs(Dc');
 section('s?g.jsx("div",{className:"flex justify-center py-24"', 'g.jsxs("div",{className:"flex flex-col gap-6 px-1",children:[Se.newToday', '(!overview.data?planRosterStatus(g,overview):null)||');
 edit('children:overview.pending&&!ht?"…":ht','children:ht');
 edit('overview.data?.stale||overview.data?.refreshFailed||overview.data?.attendanceWarning','overview.data?.stale||overview.data?.attendanceWarning');
 for(const key of ['newToday','noPlan','deposit','consultation','expiring','active','notStarted','expired','deleted']){
  code=code.replace(new RegExp('Se\\.'+key+'\\.length','g'),'Se.'+key+'.count');
  edit('rows:Se.'+key+',render:', 'initial:Se.'+key+',query,group:'+JSON.stringify(key)+',render:');
 }
 edit('Se[name].length>0','Se[name].count>0');
 edit('count:Se[name].length','count:Se[name].count');
 edit('rows:Se[name],label,render:', 'initial:Se[name],query,group:name,label,render:');
 edit('Object.values(Se).every(rows=>!rows.length)','Object.values(Se).every(group=>!group.count)');
 edit('Object.values(Se).every(group=>!group.count)&&!s&&','Object.values(Se).every(group=>!group.count)&&');
 edit('onRefresh:()=>Re(!0),onUpsert:Pe','onRefresh:invalidatePlanPages,onUpsert:Pe');

 // The table gets server-side search, counts, sort and page boundaries.
 edit('customerId:e,customers:n,products:r,loading:i,onUpsert:s', 'customerId:e,products:r,onUpsert:s');
 edit('const l=se=>o?o(se):!0,[d,h]', 'const [n,loadToolRows]=A.useState([]),l=se=>o?o(se):!0,[d,h]');
 section('A.useEffect(()=>{if(e&&!i)', 'const be=se=>{F({...se})', '');
 section('const be=se=>{F({...se})','const et=()=>',`const requestDetail=A.useRef(0),closeDetail=()=>{requestDetail.current++;D(null);K(!1);};
 const be=async se=>{
  const request=++requestDetail.current;
  try{
   const row=await readPlanDetail(se.customer_id,Mt.getCustomerById);
   if(request!==requestDetail.current)return;
   if(!row)throw Error("Không tìm thấy hồ sơ học viên.");
   F({...row});D(row.customer_id);U(row.customer_id);K(!1);
  }catch(error){if(request===requestDetail.current){D(null);Z(error.message);}}
 };
 A.useEffect(()=>{if(e)void be({customer_id:e});return ()=>{requestDetail.current++;};},[e]);
 A.useEffect(()=>{if(d||z)readPlanToolLearners(Mt.getCustomers).then(loadToolRows).catch(error=>Z(error.message));},[d,z]);
 `);
 edit('},[e]),const requestDetail','},[e]);const requestDetail');
 edit('He=(se,Oe,Je)=>{se.stopPropagation();const Ae=Oe[Je];', 'He=async(se,Oe,Je)=>{se.stopPropagation();if(Je==="video_date"){try{Oe=await readPlanDetail(Oe.customer_id,Mt.getCustomerById)||Oe;}catch{Z("Chưa tải được link phác đồ.");return}}const Ae=Oe[Je];');
 edit('else D(Oe.customer_id),U(Oe.customer_id),F({...Oe}),K(!1),setTimeout','else await be(Oe),setTimeout');
 section('Tt=A.useMemo(()=>n.filter(se=>','const zn=()=>{if(!P)return null;',`listKey=JSON.stringify([q,we,Pe,Ue]),[requestedPage,setLearnerPage]=A.useState({key:"",page:0}),
 roster=usePlanPage(A,{view:"management",search:q,from:we,to:Pe,filter:Ue,page:requestedPage.key===listKey?requestedPage.page:0},{notifyFrame:true}),
 An=roster.data?.rows||[],learnerPage=roster.data?.page||0,i=roster.pending,
 $t=roster.data?.stats||roster.previous?.data.stats||{},Rt=roster.data?.colors||roster.previous?.data.colors||{};
 `);
 edit('onClick:()=>ie("ma_vd"),children:[g.jsx(Xz','onClick:()=>ie("missing_mvd"),children:[g.jsx(Xz');
 edit('Ue==="ma_vd"?"bg-purple-500','Ue==="missing_mvd"?"bg-purple-500');
 edit('const se=P==="NEW",Oe=se?j:n.find(Ae=>Ae.customer_id===P)||j;if(!Oe)return null;', 'const se=P==="NEW",Oe=j;if(!Oe?.customer_id&&!se)return null;');
 section('children:i?g.jsx("tr",{children:g.jsxs("td",{colSpan:8','An.slice(learnerPage*50,(learnerPage+1)*50).map','children:i||roster.error?g.jsx("tr",{children:g.jsx("td",{colSpan:8,children:planRosterStatus(g,roster,!roster.previous)})}):!An.length?g.jsx("tr",{children:g.jsx("td",{colSpan:8,children:"Không tìm thấy học viên phù hợp."})}):');
 edit('An.slice(learnerPage*50,(learnerPage+1)*50).map','An.map');
 edit('Ie=Pt.get(se.customer_id)||{revenue:0,profit:0}','Ie=wd(se,r,$e)');
 edit('count:An.length,page:learnerPage,size:50,change:setLearnerPage','count:roster.data?.count||0,page:learnerPage,size:50,change:page=>setLearnerPage({key:listKey,page})');
 edit('onClick:()=>{D(null),K(!1)},children:g.jsxs("div",{ref:J,className:"plan-learner-dialog','onClick:closeDetail,children:g.jsxs("div",{ref:J,className:"plan-learner-dialog');
 edit('onClick:()=>{D(null),K(!1)},className:"p-2 sm:p-3 text-gray-300','onClick:closeDetail,className:"p-2 sm:p-3 text-gray-300');
 edit('onClick:()=>{D(null),K(!1)},className:"w-full sm:w-auto px-10','onClick:closeDetail,className:"w-full sm:w-auto px-10');
 edit('const se=await s(j),Oe=(se==null?void 0:se.customer_id)||j.customer_id;let Je=P==="NEW"?"Đã thêm học viên mới thành công!":"Đã cập nhật thông tin thành công!";if(se!=null&&se.email&&String(se==null?void 0:se.trang_thai)!=="1"){const Ae={...se,trang_thai:1,trang_thai_gan:"Đã kích hoạt"};await s(Ae),F(Ae)}', 'await s(j.email?{...j,trang_thai:1,trang_thai_gan:"Đã kích hoạt"}:j);const Je=P==="NEW"?"Đã thêm học viên mới thành công!":"Đã cập nhật thông tin thành công!";');
 edit('customerId:r.customerId,customers:j,products:$,loading:X,onUpsert:Pe','customerId:r.customerId,products:$,onUpsert:Pe');
 edit('const planPaging=createPlanPagination(A,g);','const planPaging=createPlanPagination(A,g),remotePlanCards=createRemotePlanCards(A,g,planPaging.Pager);function PlanReady(){A.useEffect(planFrameReady,[]);return null;}');
 edit('catch(Ie){setCatalogError(Ie.message||"Chưa tải được nhóm video.")}finally{u(!1)}','catch(Ie){setCatalogError(Ie.message||"Chưa tải được nhóm video.")}finally{u(!1);planFrameReady()}');
 return code;
}

function placeLearnerScrollEffect(code){
 // The roster integration replaces the loading prop with a local binding.
 // React reads dependency arrays during render, so declare loading first.
 const early=/,((?:A\.useEffect\(\(\)=>\{if\(!P&&O&&!i\)).*?\},\[P,O,i\]\);)const requestDetail/;
 const match=code.match(early);
 if(!match)return code;
 const detail='const zn=()=>{if(!P)return null;const se=P==="NEW",Oe=j;';
 return replaceOnce(replaceOnce(code,match[0],';const requestDetail'),detail,match[1]+'\n '+detail);
}

export function patchPlanBundle(directory){
 const htmlFile=`public/${directory}/index.html`,html=readFileSync(htmlFile,'utf8');
 const match=html.match(/src="(\/[^"]+\/assets\/index-[\w-]+\.js)(?:\?v=[\w-]+)?"/);
 if(!match)throw Error('Plan bundle entry not found: '+directory);
 const asset='public'+match[1];
 const original=readFileSync(asset,'utf8');
 let code=original;
 if(!code.startsWith('/* QLDaKenh Plan integration */')){
  if(directory==='plan-ui'){
   code=imports+patchEditor(patchLearnerLists(patchManagementData(patchManagement(code))),true);
   code=replaceOnce(code,'const kCe=rz.createRoot(M8);','const planPaging=createPlanPagination(A,g);const kCe=rz.createRoot(M8);');
  }else code=patchEditor(code,false);
  code='/* QLDaKenh Plan integration */\n'+code;
 }
 if(directory==='plan-ui'&&!code.includes('learnerDayKey,learnerOverviewStatus'))code=patchPlanMainFlow(code);
 if(directory==='plan-ui'&&!code.includes('/plan-ui/roster-entry.js'))code=patchPlanRoster(code);
 if(directory==='plan-ui')code=placeLearnerScrollEffect(code);
 // Repair bundles patched by the earlier roster script: the dashboard spinner
 // still referenced the removed `s` flag and crashed the whole frame.
 if(directory==='plan-ui'&&code.includes('s?g.jsx("div",{className:"flex justify-center py-24"'))code=replaceSection(code,'s?g.jsx("div",{className:"flex justify-center py-24"','g.jsxs("div",{className:"flex flex-col gap-6 px-1",children:[Se.newToday','(!overview.data?planRosterStatus(g,overview):null)||');
 if(code!==original)writeFileSync(asset,code);
 const version=createHash('sha256').update(code).update(readFileSync('public/plan-ui/management-model.js')).update(readFileSync('public/learner-cycle-model.js')).update(readFileSync('public/plan-ui/roster-entry.js')).update(readFileSync('public/plan-ui/roster-model.js')).digest('hex').slice(0,12);
 writeFileSync(htmlFile,html.replace(match[0],`src="${match[1]}?v=${version}"`).replace(/<script type="module" src="\.\/overview-entry\.js"><\/script>/,''));
 applyWorkspaceDesign(htmlFile,true);
}

if(process.argv[1]?.endsWith('/patch-plan-management.mjs')){
 for(const directory of process.argv.slice(2).length?process.argv.slice(2):['plan-ui','plan-editor'])patchPlanBundle(directory);
}
