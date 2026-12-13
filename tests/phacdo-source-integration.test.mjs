import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

Object.assign(process.env,{
 DATA_DIR:mkdtempSync(join(tmpdir(),'qld-phacdo-integration-')),
 PLAN_REMOTE_CATALOG:'1',SUPABASE_URL:'https://phacdo-fixture.example.test',
 SUPABASE_SERVICE_ROLE_KEY:'fixture-service',SUPABASE_ANON_KEY:'fixture-anon',
 SUPABASE_SYSTEM_EMAIL:'fixture@example.test',SUPABASE_SYSTEM_PASSWORD:'fixture-password'
});
const {all,db,put}=await import('../server/store.mjs');
const {createAggregateStore}=await import('../server/overview-cache.mjs');
const {refreshLearnerOverview}=await import('../server/overview-worker.mjs');
const {journeyLearnerSource,learnerDirectoryId,refreshDirectoryLearners}=await import('../server/learner-directory-source.mjs');
const {readResource}=await import('../server/operator-data.mjs');
const {learnerRoute}=await import('../server/learner-profile.mjs');
const {logLearnerVideo}=await import('../server/plan-learner-actions.mjs');
const {planServiceRequest}=await import('../server/plan-service-request.mjs');
const {invalidatePlanCatalog,readPlanCatalog}=await import('../server/supabase.mjs');
const {learnerAutomationRoute}=await import('../server/learner-automation.mjs');
const {calendarDayKey}=await import('../public/calendar-model.js');

test('Overview, Journey and operator share a complete snapshot, with retry and optional schema degradation',async t=>{
 const owner={id:'fixture-owner',role:'owner'};
 const today=calendarDayKey(new Date().toISOString());
 const canonical='fixture-one',id=learnerDirectoryId(canonical);
 const learner={id:'row-one',customer_id:canonical,customer_name:'Đỗ Ngọc Ánh',status:'ACTIVE',
  start_date:'2026-01-01',end_date:'2099-01-01',video_date:'2026-01-01',duration_days:100,
  updated_at:'2026-01-01T01:00:00Z',link:'https://viewer.example.test/fixture-one',
  video_open_dates:[today],last_video_open_time:today+'T01:00:00Z',token:'fixture-hidden'};
 const nextWeek=new Date(Date.parse(today)+6*86400000).toISOString().slice(0,10);
 const second={...learner,id:'row-two',customer_id:'fixture-two',customer_name:'Trần Bình',end_date:nextWeek,video_open_dates:[],last_video_open_time:null};
 const deleted={...learner,id:'row-old',customer_id:'fixture-old',status:'deleted'};
 const json=(body,status=200)=>Response.json(body,{status});
 let offline=false,migrations=false,customerReads=0,attendanceWrites=0;
 let catalogRows=[{id:'master-1',video_date:'2026-01-01',day:1,nhom:'QA',title:'Bài QA'}];
 t.mock.method(globalThis,'fetch',async (value,init={})=>{
  const {pathname,searchParams:q,hostname}=new URL(value);
  assert.equal(hostname,'phacdo-fixture.example.test');
  if(pathname==='/auth/v1/token')return json({access_token:'fixture-auth',expires_in:1800});
  if(pathname==='/rest/v1/master_video_tasks')return json(catalogRows.slice(Number(q.get('offset')),Number(q.get('offset'))+1));
  if(pathname==='/rest/v1/customer_tasks')return json([]);
  if(pathname==='/rest/v1/attendance_logs'){
   if(!migrations)return json({code:'PGRST205'},404);
   if(init.method==='POST'){
    assert.deepEqual(JSON.parse(init.body),{customer_id:canonical,access_date:today});
    assert.equal(q.get('on_conflict'),'customer_id,access_date');
    attendanceWrites++;
    return new Response(null,{status:204});
   }
   return json(Number(q.get('offset'))?[]:[{customer_id:canonical,access_date:today,created_at:today+'T02:00:00Z'}]);
  }
  if(pathname==='/rest/v1/rpc/qld_set_learner_hold'){
   if(!migrations)return json({code:'PGRST202'},404);
   const input=JSON.parse(init.body);
   assert.equal(input.p_customer_id,canonical);
   assert.equal(input.p_expected_updated_at,learner.updated_at);
   const holding=input.p_action==='hold';
   learner.qld_hold=holding?{heldOn:today,previousEndDate:learner.end_date}:null;
   learner.end_date=holding?'1970-01-01':'2099-01-04';
   learner.updated_at=holding?'2026-01-01T02:00:00Z':'2026-01-01T03:00:00Z';
   return json([learner]);
  }
  assert.equal(pathname,'/rest/v1/customers');
  if(q.get('select')==='qld_hold')return migrations?json([{qld_hold:learner.qld_hold??null}]):json({code:'42703'},400);
  if(init.method==='PATCH'){
   assert.equal(q.get('updated_at'),'eq.'+learner.updated_at);
   Object.assign(learner,JSON.parse(init.body));
   return json([learner]);
  }
  if(q.has('customer_id'))return json([learner]);
  customerReads++;
  if(offline)return json({code:'unavailable'},503);
  const row=[learner,second,deleted][Number(q.get('offset'))];
  return json(row?[row]:[]);
 });
 const aggregate=createAggregateStore(db);
 const overview=await refreshLearnerOverview(aggregate);
 assert.equal(customerReads,4);
 assert.equal(overview.learnerCount,2);
 assert.equal(overview.stats.active,2);
 assert.equal(overview.stats.opened,1);
 assert.match(overview.attendanceWarning,/chuyên cần/);
 const journey=await journeyLearnerSource(owner);
 assert.equal(journey.learnerCount,overview.learnerCount);
 assert.equal(journey.learners.length,2);
 assert.equal(journey.learners[0].token,undefined);
 const getOperator=params=>readResource('learners',new URLSearchParams(params),null,owner,new Set(['learners:read']));
 const operator=await getOperator('q=do+ngoc+anh&limit=1');
 assert.equal(operator.sourceLearnerCount,overview.learnerCount);
 assert.equal(operator.items[0].id,id);
 assert.equal(operator.items[0].stage,'STUDYING');
 assert.equal(operator.items[0].token,undefined);
 const page=await getOperator('limit=1');
 assert.equal(page.total,2);
 assert.equal((await getOperator({limit:'1',cursor:page.nextCursor})).items.length,1);
 assert.equal(customerReads,4);

 offline=true;
 await refreshDirectoryLearners({force:true});
 assert.match((await journeyLearnerSource(owner)).error,/giữ/);
 assert.equal((await getOperator('')).sourceLearnerCount,2);
 assert.equal(aggregate.read('learners:v1').stats.total,2);
 offline=false;
 migrations=true;
 assert.equal((await refreshDirectoryLearners({force:true})).refreshFailed,false);

 const path='/api/care/customers/'+id+'/learner';
 let profile=await learnerRoute(path,'GET',{},owner);
 assert.equal(profile.plan.canHold,true);
 assert.equal(profile.attendance.opened,1);
 assert.equal(profile.attendance.rows[0].createdAt,today+'T02:00:00Z');
 const update=body=>learnerRoute(path,'PATCH',{version:profile.version,customerVersion:profile.customer.version,...body},owner);
 migrations=false;
 profile=await learnerRoute(path,'GET',{},owner);
 assert.equal(profile.plan.canHold,false);
 assert.match(profile.plan.holdWarning,/migration/);
 assert.equal(profile.attendance.opened,1);
 assert.match(profile.attendance.warning,/bảng chuyên cần/);
 await assert.rejects(update({action:'hold'}),{status:503});
 migrations=true;
 profile=await update({action:'hold'});
 assert.equal(profile.stage,'HOLD');
 assert.equal(profile.plan.endDate,'2099-01-01');
 const viewInput={customer_id:canonical,token:learner.token};
 await assert.rejects(logLearnerVideo(viewInput,planServiceRequest()),{status:403});
 await assert.rejects(update({action:'renew',days:30,baseDate:'2099-01-01'}),{status:409});
 profile=await update({action:'resume'});
 assert.equal(profile.plan.startDate,'2026-01-01');
 assert.equal(profile.plan.endDate,'2099-01-04');
 assert.deepEqual(await logLearnerVideo(viewInput,planServiceRequest()),{success:true});
 assert.equal(attendanceWrites,1);
 profile=await update({action:'renew',days:7,baseDate:'2099-01-04'});
 assert.equal(profile.plan.endDate,'2099-01-11');
 assert.equal(profile.plan.link,learner.link);
 assert.equal(all('learner_renewals').length,1);
 const contact=put('customers',{id:'fixture-chat-contact',name:second.customer_name,planCustomerId:second.customer_id,phone:'0900000001'});
 const channel=put('connections',{id:'fixture-chat-channel',name:'QA',provider:'zalo_personal',mode:'demo',status:'connected'});
 const chat=put('conversations',{id:'fixture-chat',customerId:contact.id,connectionId:channel.id,kind:'message',threadType:0,status:'open',externalUserId:'fixture-user'});
 const reminders=await learnerAutomationRoute('/api/care/learner-reminders','GET',{},owner);
 assert.equal(reminders.dailyRenewals.count,1);
 assert.deepEqual(reminders.rows.map(row=>[row.conversationId,row.endDate]),[[chat.id,nextWeek]]);
 const approve=()=>learnerAutomationRoute('/api/care/learner-reminders','POST',{ids:[reminders.rows[0].id]},owner);
 assert.deepEqual(await approve(),{sent:1,skipped:0,review:0});
 assert.deepEqual(await approve(),{sent:0,skipped:1,review:0});
 assert.equal(all('messages').filter(message=>message.conversationId===chat.id).length,1);

 const before=await readPlanCatalog();
 assert.deepEqual(before.tasks.map(task=>task.title),['Bài QA']);
 catalogRows=[{...catalogRows[0],is_deleted:true},{id:'master-2',video_date:'2026-01-01',day:1,nhom:'QA',title:'Bài đã cập nhật'}];
 invalidatePlanCatalog();
 assert.deepEqual((await readPlanCatalog()).tasks.map(task=>task.title),['Bài đã cập nhật']);
});
