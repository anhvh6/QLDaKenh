import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {learnerCycleSummary} from '../public/learner-cycle-model.js';
import {createPlanPagination,dashboardGroups,progressLabel,readPlanPages} from '../public/plan-ui/management-model.js';

test('the 898-record roster and overview agree, including historical learners and the other statuses',()=>{
 const time=Date.parse('2026-12-12T00:00:00+07:00');
 const common={customer_name:'Đỗ Ngọc Ánh',start_date:'2026-01-01',video_date:'2026-01-01',created_at:'2026-01-01',status:'ACTIVE'};
 const examples=[
  [199,{end_date:'2027-01-01'}],[665,{end_date:'2026-11-01'}],
  [2,{end_date:'2026-12-15'}],[12,{end_date:'1970-01-01'}],
  [10,{start_date:'2026-12-20',end_date:'2027-01-01'}],[10,{video_date:null,end_date:null}]
 ];
 const rows=examples.flatMap(([count,fields],group)=>Array.from({length:count},(_,i)=>({...common,...fields,customer_id:`${group}-${i}`})));
 rows.push({...common,customer_id:'deleted',status:'deleted'});
 const openedIds=new Set(['0-0','0-1','deleted']);
 const cycle=learnerCycleSummary(rows,[],time,openedIds);
 const query={today:cycle.today,cycle,openedIds,from:'',to:'',dates:{},sortCreated:()=>0};
 const groups=dashboardGroups(rows,query);
 assert.equal(cycle.stats.total,898);
 assert.equal(cycle.stats.active,groups.active.length);
 assert.equal(cycle.stats.expiring,groups.expiring.length);
 assert.equal(groups.expired.length,665);
 assert.equal(groups.hold.length,12);
 assert.equal(groups.notStarted.length,10);
 assert.equal(Object.entries(groups).filter(([key])=>!['deleted','newToday'].includes(key)).reduce((total,[,rows])=>total+rows.length,0),898);
 assert.equal(dashboardGroups(rows,{...query,from:'2026-11-15'}).active.length,0);
 assert.equal(dashboardGroups(rows,{...query,search:'do ngoc anh',filter:'active'}).active.length,199);
 const opened=dashboardGroups(rows,{...query,opened:true});
 assert.equal(opened.active.length,cycle.stats.opened);
 assert.equal(opened.deleted.length,0);
 assert.match(progressLabel(rows[0],71),/^71\/\d+ ngày$/);
 assert.equal(progressLabel({...common,end_date:'1970-01-01'},164),'—');
});

test('large card groups render a bounded page and show accurate pager ranges',()=>{
 let page=0;
 const jsx={jsx:(tag,props)=>({tag,...props}),jsxs:(tag,props)=>({tag,...props})};
 const {Cards,Pager}=createPlanPagination({useState:()=>[page,index=>{page=index;}]},jsx);
 const rows=Array.from({length:665},(_,i)=>i+1);
 let tree=Cards({rows,label:'Đã kết thúc',render:row=>row});
 assert.deepEqual(tree.children[0],rows.slice(0,24));
 const controls=Pager(tree.children[1]).children;
 assert.equal(controls[1].children,'1–24 / 665');
 controls[2].onClick();
 tree=Cards({rows,label:'Đã kết thúc',render:row=>row});
 assert.deepEqual(tree.children[0],rows.slice(24,48));
 assert.equal(Pager(tree.children[1]).children[1].children,'25–48 / 665');
});

test('the browser roster consumes all pages and surfaces a failed page',async()=>{
 const rows=Array.from({length:898},(_,i)=>({customer_id:i}));
 const response=()=>({range:async(from,to)=>({data:rows.slice(from,to+1),error:null})});
 assert.equal((await readPlanPages(response)).length,898);
 const capped=()=>({range:async from=>({data:rows.slice(from,from+200),error:null})});
 assert.deepEqual(await readPlanPages(capped),rows);
 await assert.rejects(readPlanPages(()=>({range:async from=>from?{error:Error('fixture outage')}:{data:rows.slice(0,500)}})),/fixture outage/);
});

test('the served management and editor entries reference valid patched modules',()=>{
 for(const directory of ['plan-ui','plan-editor']){
  const html=readFileSync(new URL(`../public/${directory}/index.html`,import.meta.url),'utf8');
  const [,asset,version]=html.match(/src="(\/[^"]+\/assets\/index-[\w-]+\.js)\?v=([a-f0-9]{12})"/);
  const script=readFileSync(new URL('../public'+asset,import.meta.url),'utf8');
  assert.ok(version);
  assert.match(script,/^\/\* QLDaKenh Plan integration \*\//);
  assert.doesNotThrow(()=>parse(script,{ecmaVersion:'latest',sourceType:'module'}));
 }
});

test('plan status chips include older pending learners and count each in the matching list',()=>{
 const time=Date.parse('2026-12-12T00:00:00+07:00');
 const old={created_at:'2026-01-01',status:'ACTIVE'};
 const rows=[
  {...old,customer_id:'no-plan'},
  {...old,customer_id:'consultation',is_consultation:true},
  {...old,customer_id:'deposit',is_deposit:true},
  {...old,customer_id:'custom',is_customized:true,start_date:'2026-11-25',end_date:'2027-01-25'},
  {...old,customer_id:'expiring',video_date:'2026-02-01',start_date:'2026-11-25',end_date:'2026-12-14'}
 ];
 const {stats,today}=learnerCycleSummary(rows,[],time);
 for(const key of ['noPlan','consultation','deposit','active','expiring']){
  const groups=dashboardGroups(rows,{today,dates:{},filter:key,sortCreated:()=>0});
  assert.equal(stats[key],1);
  assert.equal(groups[key].length,stats[key]);
 }
 const bySearch=dashboardGroups(rows,{today,dates:{},search:'deposit',sortCreated:()=>0});
 assert.equal(bySearch.deposit.length,1);
 assert.equal(bySearch.expiring.length,0);
 assert.equal(stats.expiring,1);
});
