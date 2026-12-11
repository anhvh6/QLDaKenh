import test from 'node:test';
import assert from 'node:assert/strict';
import {connectionGroup,groupConnections} from '../public/connection-groups.js';
test('connection groups distinguish failures, pending permissions, reconnecting, manual and disconnected channels',()=>{
 const checkedAt=new Date().toISOString();
 assert.equal(connectionGroup({mode:'api',status:'connected',health:{checkedAt,checks:[{key:'chat',status:'error'}]}}),'connected');
 assert.equal(connectionGroup({mode:'api',status:'connected',connectionCheck:{status:'auth_required',checkedAt}}),'attention');
 assert.equal(connectionGroup({status:'connected',health:{checks:[{status:'ok'}]}}),'connected');
 assert.equal(connectionGroup({provider:'zalo_personal',status:'connected',listenerState:'stopped'}),'attention');
 assert.equal(connectionGroup({provider:'zalo_personal',status:'connected',listenerState:'listening'}),'connected');
 assert.equal(connectionGroup({status:'reconnecting'}),'connecting');
 assert.equal(connectionGroup({status:'configured'}),'pending');
 assert.equal(connectionGroup({mode:'assisted',status:'assisted'}),'manual');
 assert.equal(connectionGroup({mode:'assisted',status:'disconnected',health:{checks:[{status:'error'}]}}),'disconnected');
});
test('grouping excludes simulation and deleted records, preserves all real channels exactly once and sorts groups consistently',()=>{
 const channels=[{id:'ok',status:'connected'},{id:'demo',mode:'demo'},{id:'legacy',status:'demo'},{id:'removed',deletedAt:'today'},{id:'bad',status:'error',verifiedAt:'today'},{id:'pending',status:'configured'}];
 const groups=groupConnections(channels);
 assert.deepEqual(groups.map(g=>g.key),['attention','pending','connected']);
 assert.deepEqual(groups.flatMap(g=>g.channels.map(c=>c.id)),['bad','pending','ok']);
 assert.deepEqual(groupConnections([]),[]);
});

test('unauthenticated OAuth placeholders stay together regardless of old errors',()=>{
 for(const channel of [
  {provider:'x',status:'configured'},
  {provider:'youtube',status:'error',connectionCheck:{status:'error',message:'Chưa có token.'}},
  {provider:'reddit',status:'error',oauthError:'Thiếu cấu hình OAuth.'}
 ])assert.equal(connectionGroup({...channel,mode:'api'}),'pending');
 assert.equal(connectionGroup({provider:'youtube',mode:'api',status:'error',connectionCheck:{status:'temporary_error',message:'OAuth failed: invalid_grant'}}),'attention');
});
