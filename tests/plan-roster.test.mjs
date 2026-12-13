import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhacdoFixture,customersPath,rosterPath} from '../scripts/bench-phacdo-perf.mjs';

test('QL Phác đồ shares the paginated snapshot across tabs, writes and stale refreshes',async t=>{
 const fixture=await createPhacdoFixture();
 t.after(()=>fixture.close());
 const {call,upstreamCalls}=fixture;
 const get=async(path,options)=>{
  const response=await call(path,options);
  assert.equal(response.status,200,response.raw.toString());
  return response.json();
 };
 const roster=(params='')=>get(rosterPath+'?'+params);
 const customers=()=>upstreamCalls.filter(request=>request.url.pathname.endsWith('/customers'));

 await t.test('cold dashboard, management and direct learner detail',async()=>{
  const [dashboard,table]=await Promise.all([roster(),roster('view=management')]);
  assert.deepEqual([dashboard.stats.total,dashboard.stats.active,dashboard.stats.expiring,dashboard.groups.expired.count],[898,199,2,665]);
  assert.equal(dashboard.groups.active.rows.length,24);
  assert.equal(dashboard.groups.expired.rows.length,0);
  assert.equal(dashboard.stats.opened,6);
  assert.equal(customers().length,3);
  assert.equal(upstreamCalls.filter(request=>request.url.pathname.endsWith('/attendance_logs')).length,1);
  assert.equal(table.stats.total,898);
  assert.equal(table.rows.length,50);
  assert.ok(!('token' in table.rows[0])&&!('raw_backup' in table.rows[0])&&!('note' in table.rows[0]));
  const second=await roster('view=management&page=1');
  assert.equal(second.page,1);
  assert.equal(second.count,898);
  assert.ok(second.rows.every(row=>!table.rows.some(first=>first.customer_id===row.customer_id)));
  assert.equal((await roster('view=management&page=999')).rows.length,48);
  const active=await roster('filter=active');
  assert.equal(active.groups.active.count,active.stats.active);
  const activeSecond=await roster('group=active&filter=active&page=1');
  assert.equal(activeSecond.count,199);
  assert.ok(activeSecond.rows.every(row=>!active.groups.active.rows.some(first=>first.customer_id===row.customer_id)));
  assert.equal((await roster('group=expired&page=1')).count,665);
  const searched=await roster('view=management&search=do%20ngoc%20anh');
  assert.equal(searched.count,6);
  assert.equal((await roster('view=management&filter=missing_mvd')).count,table.stats.missingMVD);
  assert.equal((await roster('view=management&from=2099-01-01')).count,0);
  assert.equal((await roster('view=management')).count,898);
  assert.equal(customers().length,3);
  assert.ok(!upstreamCalls.some(request=>request.url.pathname.endsWith('/master_video_tasks')));
  const [{customer_name,token}]=await get(customersPath+'?customer_id=eq.fixture-0-000');
  assert.equal(customer_name,'Đỗ Ngọc Ánh');
  assert.equal(token,'fixture-token');
  assert.equal(customers().length,4);
 });

 await t.test('save and soft delete refresh the same counts for concurrent reads',async()=>{
  const learner='fixture-0-000',edit=body=>get(customersPath+'?customer_id=eq.'+learner,{
   method:'PATCH',body,headers:{prefer:'return=representation'}
  });
  await edit({customer_name:'Học viên đã sửa',end_date:'1970-01-01'});
  let count=customers().length;
  const [dashboard,table]=await Promise.all([roster(),roster('view=management&search=hoc%20vien%20da%20sua')]);
  assert.equal(customers().length-count,3);
  assert.equal(dashboard.stats.active,198);
  assert.equal(dashboard.groups.hold.count,13);
  assert.equal(table.count,1);
  assert.equal(table.rows[0].customer_id,learner);
  assert.equal((await get('/api/overview/learners?scope=management')).stats.active,198);
  await edit({status:'DELETED'});
  count=customers().length;
  const [deleted,updatedTable]=await Promise.all([roster(),roster('view=management')]);
  assert.equal(customers().length-count,3);
  assert.equal(deleted.stats.total,897);
  assert.equal(deleted.groups.deleted.count,1);
  assert.equal(updatedTable.count,897);
  assert.equal((await roster('view=management&search=hoc%20vien%20da%20sua')).count,0);
 });

 await t.test('opening catalog and reminder review keeps the existing counts',async()=>{
  const path='/api/plans/catalog';
  const {groups}=await get(path+'?view=groups');
  assert.equal(groups.length,13);
  assert.equal(groups.reduce((n,group)=>n+group.total_tasks,0),114);
  const n=upstreamCalls.length;
  assert.deepEqual((await get(path+'?date='+groups[0].video_date)).tasks.map(task=>task.video_date),
   Array(groups[0].total_tasks).fill(groups[0].video_date));
  assert.equal(upstreamCalls.length,n);
  const reminders=await get('/api/care/learner-reminders');
  assert.equal(reminders.eligibleCount,0);
  assert.equal(reminders.rows.length,2);
  assert.ok(reminders.rows.every(row=>!row.canSend&&row.reason==='Không có đoạn chat — không gửi nhắc'));
 });

 await t.test('serves the current page while one expired snapshot refreshes in the background',async()=>{
  const {db}=await fixture.load('server/store.mjs');
  db.prepare('UPDATE dashboard_aggregates SET computed_at=computed_at-31000 WHERE aggregate_key=?')
   .run('customer-directory:learners:v2');
  const realNow=Date.now;
  const advanced=realNow()+31000;
  Date.now=()=>advanced;
  try{
   fixture.setOffline(true);
   const peak=customers().length;
   const [dashboard,management]=await Promise.all([roster(),roster('view=management')]);
   const {refreshDirectoryLearners}=await fixture.load('server/learner-directory-source.mjs');
   assert.equal((await refreshDirectoryLearners()).refreshFailed,true);
   assert.equal(customers().length-peak,1);
   assert.equal(dashboard.stats.total,897);
   assert.equal(management.count,897);
   assert.equal((await roster()).stale,true);
  }finally{Date.now=realNow;}
 });
});
