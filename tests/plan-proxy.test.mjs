import test from 'node:test';
import assert from 'node:assert/strict';
import {planProxyRequest} from '../server/plan-proxy.mjs';

const proxy = (path,method='GET',body={},headers={}) =>
  planProxyRequest(new URL('/api/proxy/supabase/'+path,'https://workspace.test'),method,body,headers);

test('the Plan proxy projects supported reads and restricts forwarded headers',()=>{
  const read=proxy('rest/v1/customers?select=*&customer_id=eq.C1&limit=1','GET',{},{
    'accept-profile':'private',
    prefer:'return=representation,tx=commit'
  });
  assert.equal(read.table,'customers');
  assert.ok(read.params.get('select').split(',').includes('customer_id'));
  assert.equal(read.headers['accept-profile'],undefined);
  assert.equal(read.headers.Prefer,'return=representation');
  assert.equal(proxy('rest/v1/customer_devices?select=id,customers(customer_name)').params.get('select'),'id,customers(customer_name)');
  assert.throws(()=>proxy('rest/v1/customers?select=id,customer_devices(*)'),{status:403});
  assert.throws(()=>proxy('rest/v1/admin_users'),{status:403});
  assert.throws(()=>proxy('rest/v1/rpc/get_client_tasks','POST'),{status:403});
});

test('proxy writes require an allowed method, fields and target',()=>{
  assert.equal(proxy('rest/v1/customer_tasks?customer_id=eq.C1','DELETE').params.get('customer_id'),'eq.C1');
  assert.equal(proxy('rest/v1/customer_devices?id=eq.device-1','PATCH',{is_approved:true}).table,'customer_devices');
  assert.throws(()=>proxy('rest/v1/customer_devices','PATCH',{is_approved:true}),{status:403});
  assert.throws(()=>proxy('rest/v1/customer_devices?id=eq.device-1','PATCH',{customer_id:'C1'}),{status:403});
  assert.throws(()=>proxy('rest/v1/master_video_tasks?video_date=neq.2026-12-11','DELETE'),{status:403});
  assert.throws(()=>proxy('rest/v1/customers?id=eq.1','DELETE'),{status:403});
});

test('repeated filter column (pending_email not null and not empty) is allowed', () => {
  const url = new URL('https://x/api/proxy/supabase/rest/v1/customers?select=customer_id,customer_name,email,pending_email,updated_at&pending_email=not.is.null&pending_email=neq.');
  const out = planProxyRequest(url, 'GET', null, {});
  assert.deepEqual(out.params.getAll('pending_email'), ['not.is.null', 'neq.']);
});
