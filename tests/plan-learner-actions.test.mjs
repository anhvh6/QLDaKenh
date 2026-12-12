import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'qld-learner-actions-'));
process.env.PLAN_APPROVAL_KEY='fixture-key-for-tests-only-32-characters';
const {put}=await import('../server/store.mjs');
const {issueLearnerApproval,redeemLearnerApproval,logLearnerVideo}=await import('../server/plan-learner-actions.mjs');
const {signPlanVideo}=await import('../server/plan-video.mjs');
const {planProxyRequest}=await import('../server/plan-proxy.mjs');

const user={id:'owner',role:'owner'};
put('customers',{id:'local-qld',planCustomerId:'fixture-learner'});
const learner={customer_id:'fixture-learner',token:'fixture-token',status:'ACTIVE',
 start_date:'2026-12-12',end_date:'2027-01-12',updated_at:'2026-12-11T08:00:00Z'};

test('approval counts attempts for a verified learner, scopes the target and consumes the code once',async()=>{
 const target={type:'email',new_email:'new@example.test'};
 const issued=issueLearnerApproval(user,'local-qld',target);
 const wrong=issued.code==='0000'?'1111':'0000';
 let updates=0;
 const remote=async (table,query,method,body)=>{
  if(!method){assert.equal(query.customer_id,'eq.fixture-learner');assert(!JSON.stringify(query).includes(learner.token));return [learner];}
  updates++;
  assert.equal(table,'customers');assert.equal(query.updated_at,'eq.'+learner.updated_at);
  assert.equal(body.email,target.new_email);
  return [{customer_id:learner.customer_id}];
 };
 const input={...target,customer_id:learner.customer_id,token:learner.token};
 for(let i=0;i<5;i++)await assert.rejects(redeemLearnerApproval({...input,token:'bad',code:wrong},remote),{status:401});
 for(let i=0;i<5;i++)await assert.rejects(redeemLearnerApproval({...input,code:wrong},remote),{status:403});
 await assert.rejects(redeemLearnerApproval({...input,code:issued.code},remote),{status:429});
 const next=issueLearnerApproval(user,'local-qld',target);
 assert.equal((await redeemLearnerApproval({...input,code:next.code},remote)).success,true);
 await assert.rejects(redeemLearnerApproval({...input,code:next.code},remote),{status:409});
 assert.equal(updates,1);
});

test('video attendance keeps only one row per learner/day and checks the paid start time',async()=>{
 put('plan_handoffs',{canonicalId:learner.customer_id,lessonStartsAt:'2026-12-11T23:00:00Z'});
 const calls=[];
 const remote=async (...args)=>{calls.push(args);return args[2]==='POST'?null:[learner];};
 const payload={customer_id:learner.customer_id,token:learner.token};
 const before=Date.parse('2026-12-11T22:59:59.000Z');
 await assert.rejects(logLearnerVideo(payload,remote,before),{status:403});
 await logLearnerVideo(payload,remote,before+1000);
 assert.deepEqual(calls.at(-1),['attendance_logs',{on_conflict:'customer_id,access_date'},'POST',
  {customer_id:learner.customer_id,access_date:'2026-12-12'},'resolution=ignore-duplicates,return=minimal']);
 const endpoint=new URL('https://workspace.test/api/proxy/supabase/rest/v1/attendance_logs?select=*');
 const request=planProxyRequest(endpoint,'GET',{}, {});
 assert.equal(request.params.get('select'),'id,customer_id,access_date,created_at');
 assert.throws(()=>planProxyRequest(new URL(endpoint.href.replace('*','customers(token)')),'GET',{}, {}),{status:403});
 assert.throws(()=>planProxyRequest(endpoint,'POST',{}, {}),{status:403});
});

test('Bunny signs only a video from the authorized plan and uses a five-minute expiry',()=>{
 const video='22222222-1111-4444-8888-333333333333';
 const options={key:'fixture-only',library:'12345',time:0};
 const signed=new URL(signPlanVideo({tasks:[{link:video}]},video,options).signed_embed_url);
 assert.equal(signed.host,'iframe.mediadelivery.net');
 assert.equal(signed.pathname,'/embed/12345/'+video);
 assert.equal(signed.searchParams.get('expires'),'300');
 assert.throws(()=>signPlanVideo({tasks:[{link:'https://other.example/'+video}]},video,options),{status:403});
 assert.throws(()=>signPlanVideo({tasks:[{link:video,is_deleted:true}]},video,options),{status:403});
});

test('duplicate customers require an exact identifier and explicit approval of the preview',async()=>{
 const {customerMergeRoute}=await import('../server/customer-merge.mjs');
 const {get}=await import('../server/store.mjs');
 const source=put('customers',{id:'duplicate-source',name:'One person',phone:'+84 901 234 567'});
 const target=put('customers',{id:'duplicate-target',name:'Main profile',phone:'0901234567'});
 put('customers',{id:'same-name',name:'One person',phone:'0909999999'});
 put('conversations',{id:'source-chat',customerId:source.id,kind:'message'});
 const url=new URL('https://workspace.test/api/customers/merge?source='+source.id);
 const preview=customerMergeRoute('GET',{},url,user);
 assert.deepEqual(preview.matches.map(row=>row.id),[target.id]);
 const action={source:source.id,target:target.id,sourceVersion:source.version,targetVersion:target.version};
 assert.throws(()=>customerMergeRoute('POST',action,url,user),{status:400});
 assert.throws(()=>customerMergeRoute('POST',{...action,targetVersion:0,confirm:true},url,user),{status:409});
 assert.equal(customerMergeRoute('POST',{...action,confirm:true},url,user).id,target.id);
 assert.equal(get('conversations','source-chat').customerId,target.id);
 assert.equal(get('customers',source.id).mergedInto,target.id);
});

test('device approval patches one registered device of the verified learner',async()=>{
 const {code}=issueLearnerApproval(user,'local-qld',{type:'device',device_id:'device-fixture'});
 const calls=[];
 const remote=async (table,query,method)=>{
  calls.push({table,query,method});
  if(table==='customers')return [learner];
  return [{id:'verified-device'}];
 };
 const input={type:'device',customer_id:learner.customer_id,token:learner.token,device_id:'device-fixture',code};
 await assert.rejects(redeemLearnerApproval({...input,device_id:'someone-else'},remote),{status:403});
 assert.equal((await redeemLearnerApproval(input,remote)).success,true);
 const [write]=calls.filter(item=>item.method==='PATCH');
 assert.equal(write.query.id,'eq.verified-device');
 assert.equal(write.query.customer_id,'eq.'+learner.customer_id);
 await assert.rejects(redeemLearnerApproval(input,remote),{status:409});
});
