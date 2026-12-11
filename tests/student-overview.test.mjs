import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareStudentOverview,studentOverview} from '../public/student-overview.js';
const time=Date.parse('2026-10-12T12:00:00+07:00');
const imported={id:'learner',name:'Học viên độc lập',origin:'taophacdo',video_date:'2026-10',status:'ACTIVE',start_date:'2026-10-01',end_date:'2026-11-30'};
test('imported learner stays studying without journey, chat or enrollment',()=>{const state={customers:[imported],conversations:[],messages:[],journeys:[],enrollments:[]};const before=JSON.stringify(state),r=studentOverview(state,imported,time);assert.equal(r.stage,'STUDYING');assert.equal(r.hasHistory,false);assert.equal(r.hasPlan,true);assert.equal(r.endDate,'2026-11-30');assert.equal(JSON.stringify(state),before);});
test('local study plan needs no chat and empty saved summaries do not hide its existence',()=>{const c={id:'local'},r=studentOverview({savedPlanSummaries:[],chatPlanSummaries:[{customerId:'local',status:'ACTIVE',startDate:'2026-10-01',endDate:'2026-11-30'}]},c,time);assert.equal(r.stage,'STUDYING');assert.equal(r.hasPlan,true);assert.equal(r.hasHistory,false);});
test('chat customer may or may not have study data; adding chat does not change progress',()=>{const conversation={id:'chat',customerId:imported.id},state={conversations:[conversation],messages:[{conversationId:'chat',direction:'incoming',text:'Xin chào'}]};const studied=studentOverview(state,imported,time),chatOnly=studentOverview(state,{id:imported.id,name:'Khách chat'},time);assert.equal(studied.stage,'STUDYING');assert.equal(studied.hasHistory,true);assert.equal(chatOnly.stage,'NEW');assert.equal(chatOnly.hasHistory,true);assert.equal(chatOnly.hasPlan,false);});
test('empty chat card and internal notes are not chat history; expired learner remains expired',()=>{const c={...imported,end_date:'2026-10-01'},state={conversations:[{id:'card',customerId:c.id}],messages:[{conversationId:'card',direction:'note',text:'Ghi chú'},{conversationId:'card',direction:'outgoing',status:'failed'},{conversationId:'card',direction:'incoming',deletedAt:'today'}]};const r=studentOverview(state,c,time);assert.equal(r.hasHistory,false);assert.equal(r.stage,'EXPIRED');});
test('group chat history belongs to its representative learner without implying study data',()=>{const c={id:'representative'},state={customers:[c],conversations:[{id:'group',threadType:1,customerId:'group-profile',learnerCustomerId:c.id}],messages:[{conversationId:'group',direction:'incoming',status:'received'}]};const r=studentOverview(state,c,time);assert.equal(r.hasHistory,true);assert.equal(r.hasPlan,false);assert.equal(r.stage,'NEW');});
test('early consultation stages require real history; direct deposit and paid records do not',()=>{for(const stage of ['NEW','APPOINTMENT','CONSULTED']){const c={id:'no-chat',learnerProgress:{stage,manualOverride:true}},r=studentOverview({},c,time);assert.equal(r.stage,null);assert.equal(r.consultationPending,true);}for(const stage of ['DEPOSIT','PAID']){const c={id:'direct',learnerProgress:{stage,manualOverride:true}},r=studentOverview({},c,time);assert.equal(r.stage,stage);assert.equal(r.hasHistory,false);}});

test('batch journey indexing preserves chat history, groups and course data',()=>{
 const customers=[imported,{id:'contact'},{id:'group-profile'},{id:'cleared'}];
 const state={customers,conversations:[
  {id:'group',threadType:1,customerId:'group-profile',learnerCustomerId:imported.id,connectionId:'ch',group:{memberIds:['member']}},
  {id:'direct',threadType:0,customerId:'contact',connectionId:'ch',externalUserId:'member'},
  {id:'cleared',customerId:'cleared',clearedBefore:'2026-10-12T10:00:00Z'}
 ],messages:[
  {conversationId:'group',direction:'incoming',status:'received'},
  {conversationId:'cleared',direction:'incoming',createdAt:'2026-10-11T10:00:00Z'}
 ],enrollments:[{customerId:imported.id,name:'Khóa học'}]};
 const expected=customers.map(c=>studentOverview(state,c,time));
 const index=prepareStudentOverview(state);
 assert.deepEqual(customers.map(c=>studentOverview(state,c,time,index)),expected);
 assert.deepEqual(expected.map(row=>row.hasHistory),[true,true,true,false]);
});
