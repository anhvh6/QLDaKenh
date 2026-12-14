import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'order-address-'));process.env.PLAN_REMOTE_CATALOG='0';
const {put}=await import('../server/store.mjs');
const {addressCatalog,resolveOrderAddress,validateOrderAddress}=await import('../server/order-address.mjs');
const {uniqueArea,locationFromSelection,streetFromAddress}=await import('../server/order-address-model.mjs');
const {verifiedAddress}=await import('../server/order-address-proof.mjs');
const {vtpRequest}=await import('../server/viettelpost.mjs');
const {orderBody}=await import('../server/pancake-model.mjs');
const {pancakeRequest}=await import('../server/pancake-api.mjs');
const {createOrder}=await import('../server/domain.mjs');
const p={id:'101',name:'Hà Nội'},d={id:'10106',name:'Quận Đống Đa',provinceId:'101'},w={id:'1010601',name:'Phường Kim Liên',provinceId:'101',districtId:'10106'};
test('manual old address validates hierarchy; wards from another district cannot pass',()=>{
 const input={target:'pos:demo',format:'old',provinceId:p.id,districtId:d.id,wardId:w.id,street:'01 ngõ 191 Khương Thượng'};
 const l=locationFromSelection(input,[p],[d],[w]);assert.equal(l.fullAddress,'01 ngõ 191 Khương Thượng, Phường Kim Liên, Quận Đống Đa, Hà Nội');
 assert.throws(()=>locationFromSelection(input,[p],[d],[{...w,districtId:'OTHER'}]),/không khớp/);
 assert.throws(()=>locationFromSelection({...input,street:''},[p],[d],[w]),/địa chỉ chi tiết/);
});
test('recognition requires a unique whole administrative name and preserves the street',()=>{
 assert.equal(uniqueArea('12 Phố Huế, Hà Nội',[p,{id:'2',name:'Hà Nam'}]),p);
 assert.equal(uniqueArea('Nguyễn An Khánh', [{id:'1',name:'Xã An'},{id:'2',name:'Xã An Khánh'}]),null);
 assert.equal(uniqueArea('01 ngõ 191 Khương Thượng, Phường Kim Liên',[w,{id:'other',name:'Phường Khương Thượng'}]),w);
 assert.equal(streetFromAddress('12 Kim Liên, Phường Kim Liên, Quận Đống Đa, Hà Nội',[p.name,d.name,w.name]),'12 Kim Liên');
});
const carrierGeo=async (_env,path)=>{
 if(path.includes('Province'))return [{PROVINCE_ID:p.id,PROVINCE_NAME:p.name}];
 if(path.endsWith('listDistrict'))return [{DISTRICT_ID:d.id,DISTRICT_NAME:d.name,PROVINCE_ID:p.id}];
 return [{WARDS_ID:w.id,WARDS_NAME:w.name,PROVINCE_ID:p.id,...(path.endsWith('New')?{}:{DISTRICT_ID:d.id})}];
};
test('Viettel Post recognizes an old address and signs the resolved location',async()=>{
 const calls=[];
 const vtp=async(env,path,opts)=>{calls.push([path,opts.query]);return carrierGeo(env,path);};
 const r=await resolveOrderAddress({address:'01 ngõ 191 Khương Thượng, Phường Kim Liên, Quận Đống Đa, Hà Nội',format:'old'},{vtp});
 assert.equal(r.resolved,true);assert.equal(r.location.street,'01 ngõ 191 Khương Thượng');
 assert.ok(calls.some(([path,q])=>path==='/v2/categories/listWards'&&q.districtId===d.id));
 assert.equal((await resolveOrderAddress({address:'01 ngõ 191 Khương Thượng',format:'old'},{vtp})).resolved,false);
 const proofInput={addressProof:r.proof,requireAddressValidation:'true'};
 assert.deepEqual(verifiedAddress(proofInput,'',r.location.fullAddress),r.location);
 assert.throws(()=>verifiedAddress(proofInput,'vtp:demo',r.location.fullAddress),/đã thay đổi/);
 assert.throws(()=>verifiedAddress(proofInput,'','địa chỉ sửa khác'),/đã thay đổi/);
 assert.throws(()=>verifiedAddress({requireAddressValidation:'true'},'',r.location.fullAddress),/Chọn và xác nhận/);
});
test('V3 ward lookup uses province only',async()=>{
 const vtp=async(env,path,opts)=>{
  assert.notEqual(path,'/v2/categories/listDistrict');
  if(path.endsWith('listWardsNew'))assert.deepEqual(opts.query,{provinceId:'101'});
  return carrierGeo(env,path);
 };
 const r=await validateOrderAddress({format:'new',street:'12 Phố Huế',provinceId:p.id,wardId:w.id},{vtp});
 assert.equal(r.location.districtId,'');
 assert.equal(r.location.fullAddress,'12 Phố Huế, Phường Kim Liên, Hà Nội');
 await assert.rejects(addressCatalog({target:'pos:demo'},{vtp}),/Chọn tài khoản Viettel Post/);
});
test('carrier catalog preserves its own ID namespace and picks ward name, not province name',async()=>{
 put('shipping_accounts',{id:'vtp-test',active:true,status:'connected',environment:'sandbox'});
 const vtp=async(env,path)=>{assert.equal(env,'sandbox');return path.includes('Province')?[{PROVINCE_ID:1,PROVINCE_NAME:'Hà Nội'}]:[{PROVINCE_ID:1,WARDS_ID:9,WARDS_NAME:'Phường Kim Liên'}];};
 const r=await validateOrderAddress({target:'vtp:vtp-test',format:'new',street:'12 phố Huế',provinceId:'1',wardId:'9'},{vtp});assert.equal(r.location.wardName,'Phường Kim Liên');assert.equal(r.location.provider,'vtp');
 const out=orderBody({status:'draft',address:r.location.fullAddress,addressLocation:r.location}, {},[],{id:'vtp-test',shopId:1});assert.equal(out.shipping_address.province_id,undefined);
});
test('sandbox ward catalog falls back to the v2 hierarchy and validates the selected ward',async()=>{
 const target='vtp:sandbox-v2-catalog';
 put('shipping_accounts',{id:'sandbox-v2-catalog',active:true,status:'connected',environment:'sandbox'});
 const calls=[];
 const vtp=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async url=>{
  const {pathname,search,host}=new URL(url);
  assert.equal(host,'partnerdev.viettelpost.vn');
  calls.push(pathname+search);
  if(path.endsWith('listProvinceNew'))return Response.json({data:[{PROVINCE_ID:901,WPROVINCE_NAME:'Hà Nội'}]});
  if(path.endsWith('listWardsNew'))return new Response('No route', {status:404});
  const rows=await carrierGeo(env,path);
  if(path.endsWith('/listWards'))return Response.json({RESULT:rows.map(({WARDS_ID,...row})=>({...row,WARD_ID:WARDS_ID}))});
  return Response.json(rows);
 }});
 assert.equal((await addressCatalog({target},{vtp}))[0].id,'901');
 const fallback=await addressCatalog({target,level:'ward',provinceId:'901',allowLegacyFallback:true},{vtp});
 assert.equal(fallback.format,'old');
 assert.equal(fallback.rows[0].id,p.id);
 const base={target,format:'old',provinceId:p.id,districtId:d.id,wardId:w.id,street:'12 phố Huế'};
 assert.deepEqual((await addressCatalog({...base,level:'ward'},{vtp})).map(row=>row.id),[w.id]);
 const checked=await validateOrderAddress(base,{vtp});
 assert.equal(checked.location.fullAddress,'12 phố Huế, Phường Kim Liên, Quận Đống Đa, Hà Nội');
 assert.equal(verifiedAddress({addressProof:checked.proof,requireAddressValidation:'true'},target,checked.location.fullAddress).wardId,w.id);
 assert.equal((await resolveOrderAddress({target,format:'new',address:checked.location.fullAddress},{vtp})).location.format,'old');
 assert.deepEqual(calls.slice(0,5),[
  '/v3/categories/listProvinceNew','/v3/categories/listWardsNew?provinceId=901',
  '/v2/categories/listProvince','/v2/categories/listWards?districtId='+d.id,'/v2/categories/listDistrict?provinceId='+p.id
 ]);
});
test('sandbox can use v2 when v3 provinces are empty and preserves auth errors',async()=>{
 put('shipping_accounts',{id:'sandbox-empty-catalog',active:true,status:'connected',environment:'sandbox'});
 const target='vtp:sandbox-empty-catalog',calls=[];
 let payload={status:200,data:[]};
 const vtp=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async()=>{
  calls.push(path);
  return Response.json(path.endsWith('New')?payload:await carrierGeo(env,path));
 }});
 assert.equal((await addressCatalog({target,allowLegacyFallback:true},{vtp})).format,'old');
 payload={status:200,message:'Not supported'};
 assert.equal((await addressCatalog({target,allowLegacyFallback:true},{vtp})).format,'old');
 payload={status:401,message:'Token invalid'};
 await assert.rejects(addressCatalog({target,allowLegacyFallback:true},{vtp}),
  error=>error.diagnostics.carrierStatus===401&&/Token invalid/.test(error.message));
 assert.deepEqual(calls,['/v3/categories/listProvinceNew','/v2/categories/listProvince',
  '/v3/categories/listProvinceNew','/v3/categories/listProvinceNew']);
});
test('Production v3 catalog transport failures restart confirmation with all three v2 levels',async()=>{
 for(const failure of ['network','timeout','http']){
  const target='vtp:production-catalog-'+failure;
  put('shipping_accounts',{id:target.slice(4),active:true,status:'connected',environment:'production'});
  const calls=[];
  const vtp=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async href=>{
   const url=new URL(href);
   assert.equal(url.host,'partner.viettelpost.vn');
   calls.push(url.pathname+url.search);
   if(path.endsWith('listProvinceNew')){
    if(failure==='timeout')throw new DOMException('fixture timeout','TimeoutError');
    if(failure==='network')throw new TypeError('fixture network failure');
    return Response.json({message:'Catalog unavailable'}, {status:503});
   }
   return Response.json(await carrierGeo(env,path));
  }});
  const fallback=await addressCatalog({target,allowLegacyFallback:true},{vtp});
  assert.equal(fallback.format,'old');
  const [{id:provinceId}]=fallback.rows;
  const base={target,format:fallback.format,provinceId};
  const [{id:districtId}]=await addressCatalog({...base,level:'district'},{vtp});
  const [{id:wardId}]=await addressCatalog({...base,level:'ward',districtId},{vtp});
  const originalAddress='12 phố Huế, Phường Kim Liên, Quận Đống Đa, Hà Nội';
  const {location,proof}=await validateOrderAddress({...base,districtId,wardId,street:originalAddress,originalAddress},{vtp});
  assert.equal(location.fullAddress,originalAddress);
  assert.deepEqual([location.provinceId,location.districtId,location.wardId],[p.id,d.id,w.id]);
  assert.deepEqual(verifiedAddress({addressProof:proof},target,originalAddress),location);
  assert.deepEqual(calls,[
   '/v3/categories/listProvinceNew','/v2/categories/listProvince',
   '/v2/categories/listDistrict?provinceId='+p.id,'/v2/categories/listWards?districtId='+d.id
  ]);
  assert.equal((await resolveOrderAddress({target,address:originalAddress,format:'new'},{vtp})).location.format,'old');
 }
});
test('Production preserves both catalog failures and lets a subsequent request recover on v3',async()=>{
 const target='vtp:production-catalog-retry';
 put('shipping_accounts',{id:target.slice(4),active:true,status:'connected',environment:'production'});
 const calls=[];
 let healthy=false;
 const vtp=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async href=>{
  const url=new URL(href);
  calls.push(url.pathname+url.search);
  if(!healthy){
   if(path.endsWith('listProvinceNew'))throw new TypeError('fixture network failure');
   return Response.json({status:503,message:'Legacy catalog temporarily unavailable'},{status:503});
  }
  assert.ok(path.startsWith('/v3/'));
  return Response.json(path.endsWith('listProvinceNew')?[{PROVINCE_ID:1,WPROVINCE_NAME:p.name}]:[{PROVINCE_ID:1,WARD_ID:301,WARD_NAME:w.name}]);
 }});
 const input={target,allowLegacyFallback:true};
 await assert.rejects(addressCatalog(input,{vtp}),error=>{
  assert.match(error.message,/\/v3\/categories\/listProvinceNew \(HTTP —, mã hãng —\): Không nhận được kết quả Viettel Post\./);
  assert.match(error.message,/\/v2\/categories\/listProvince \(HTTP 503, mã hãng 503\): Legacy catalog temporarily unavailable/);
  return error.status===502;
 });
 healthy=true;
 const [{id:provinceId}]=await addressCatalog(input,{vtp});
 const [{id:wardId}]=await addressCatalog({...input,level:'ward',provinceId},{vtp});
 const {location}=await validateOrderAddress({target,provinceId,wardId,street:'12 phố Huế'},{vtp});
 assert.deepEqual([location.format,location.provinceId,location.districtId,location.wardId],['new','1','','301']);
 assert.deepEqual(calls,[
  '/v3/categories/listProvinceNew','/v2/categories/listProvince',
  '/v3/categories/listProvinceNew','/v3/categories/listWardsNew?provinceId=1'
 ]);
});
test('district catalog normalizes Partner rows in arrays and wrapped lists',async()=>{
 const rows=[{DISTRICT_ID:16,DISTRICT_NAME:'Huyện Thanh Oai',PROVINCE_ID:1}];
 const path='/v2/categories/listDistrict';
 const read=payload=>vtpRequest('sandbox',path,{method:'GET',query:{provinceId:'1'},fetcher:async(url,options)=>{
  assert.equal(url,'https://partnerdev.viettelpost.vn/v2/categories/listDistrict?provinceId=1');
  assert.equal(options.method,'GET');
  return Response.json(payload);
 }});
 for(const payload of [rows,{status:200,data:rows},{status:200,data:{RESULT:rows}},
  {status:200,data:{listDistrict:{content:rows}}}]){
  assert.deepEqual(await read(payload),rows);
 }
 const [district]=await read({status:200,data:{districts:[{districtId:'16',districtName:'Huyện Thanh Oai',provinceId:'1'}]}});
 assert.equal(district.DISTRICT_ID,'16');
 assert.equal(district.DISTRICT_NAME,'Huyện Thanh Oai');
 assert.equal(district.PROVINCE_ID,'1');

 await assert.rejects(read({status:200,data:{RESULT:{rows:[]}}}),error=>{
  assert.equal(error.diagnostics.endpoint,path);
  assert.equal(error.diagnostics.catalogIssue,'empty');
  assert.match(error.message,/rows 0 dòng/);
  return true;
 });
 const privateKey='customer-specific-key';
 const privateValue='customer-specific-value';
 await assert.rejects(read({status:200,data:{districts:[{[privateKey]:privateValue,DISTRICT_NAME:privateValue}]}}),error=>{
  assert.equal(error.diagnostics.catalogIssue,'invalid');
  assert.equal(error.diagnostics.catalogDroppedRows,1);
  assert.match(error.message,/districts 1 dòng, dòng đầu 2 khóa \[districtname\]/);
  assert.doesNotMatch(JSON.stringify([error.message,error.diagnostics]),/customer-specific/);
  return true;
 });
});
test('sandbox old-address selection keeps valid districts from a mixed 23-row catalog',async()=>{
 const target='vtp:sandbox-mixed-districts',districtPath='/v2/categories/listDistrict';
 put('shipping_accounts',{id:'sandbox-mixed-districts',active:true,status:'connected',environment:'sandbox'});
 const data=[
  {districtid:Number(d.id),districtname:d.name,provinceid:Number(p.id),ignored:true},
  null,
  {districtid:'invalid',districtname:'discarded-row-value',privateField:'discarded-row-value'},
  ...Array.from({length:20},(_,i)=>({
   districtid:String(200+i),districtname:'Huyện thử nghiệm '+i,provinceid:i===0?'102':p.id
  }))
 ];
 const vtp=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async href=>{
  assert.equal(new URL(href).hostname,'partnerdev.viettelpost.vn');
  if(path!==districtPath)return Response.json(await carrierGeo(env,path));
  assert.equal(new URL(href).searchParams.get('provinceId'),p.id);
  return Response.json({status:200,error:false,message:'OK',data});
 }});
 const reply=await vtp('sandbox',districtPath,{query:{provinceId:p.id},fullResponse:true});
 assert.equal(reply.data.length,21);
 assert.equal(reply.diagnostics.catalogDroppedRows,2);
 assert.match(reply.diagnostics.catalogShape,/data 23 dòng, dòng đầu 4 khóa \[districtid, districtname, provinceid\]/);
 assert.doesNotMatch(JSON.stringify(reply.diagnostics),/discarded-row-value|privateField|ignored/);

 const base={target,format:'old',provinceId:p.id,districtId:d.id,wardId:w.id,street:'12 phố Huế'};
 assert.equal((await addressCatalog({...base,level:'province'},{vtp}))[0].id,p.id);
 const districts=await addressCatalog({...base,level:'district',allowTwoLevelFallback:true},{vtp});
 assert.equal(districts.length,20);
 assert.equal(districts[0].id,d.id);
 assert.ok(districts.every(row=>row.provinceId===p.id));
 assert.equal((await validateOrderAddress(base,{vtp})).location.districtId,d.id);
});
test('sandbox district fallback retains the original diagnostic when both catalogs are unavailable',async()=>{
 const target='vtp:sandbox-no-catalog';
 put('shipping_accounts',{id:'sandbox-no-catalog',active:true,status:'connected',environment:'sandbox'});
 const vtp=(env,path,options)=>vtpRequest(env,path,{...options,fetcher:async()=>Response.json({status:200,data:[]})});
 await assert.rejects(addressCatalog({target,format:'old',level:'district',provinceId:'1',allowTwoLevelFallback:true},{vtp}),
  error=>error.message.includes('/v2/categories/listDistrict')&&error.message.includes('/v3/categories/listProvinceNew')&&error.message.includes('0 dòng'));
});
test('POS order payload sends selected administrative IDs and the street separately',()=>{
 const location=locationFromSelection({target:'pos:demo',format:'old',provinceId:p.id,districtId:d.id,wardId:w.id,street:'12 phố Huế'},[p],[d],[w]);
 const out=orderBody({status:'draft',address:location.fullAddress,addressLocation:location},{},[],{id:'demo',shopId:1});assert.equal(out.shipping_address.commune_id,w.id);assert.equal(out.shipping_address.district_id,d.id);assert.equal(out.shipping_address.address,'12 phố Huế');assert.equal(out.shipping_address.full_address,location.fullAddress);
 const changed=orderBody({status:'draft',address:'địa chỉ khác',addressLocation:location},{},[],{id:'demo',shopId:1});assert.equal(changed.shipping_address.commune_id,undefined);
});
test('geo request allowlist is read-only and prevents unrelated query parameters',async()=>{
 await assert.rejects(()=>pancakeRequest('secret','/geo/provinces',{method:'POST'}),/không hợp lệ/);
 await assert.rejects(()=>pancakeRequest('secret','/geo/communes',{query:{province_id:'../shops'}}),/không hợp lệ/);
 await assert.rejects(()=>addressCatalog({level:'ward',format:'old',provinceId:p.id}),/cấp trên/);
});
test('order creation saves verified location and rejects a changed address before saving',async()=>{
 const checked=await validateOrderAddress({format:'old',street:'12 phố Huế',provinceId:p.id,districtId:d.id,wardId:w.id},{vtp:carrierGeo});
 put('customers',{id:'address-customer',name:'Khách kiểm thử',phone:'0901234567'});put('products',{id:'address-product',name:'Sản phẩm kiểm thử',active:true,productType:'physical',stock:10,reserved:0,price:100000});
 const input={customerId:'address-customer',items:[{productId:'address-product',quantity:1}],phone:'0901234567',address:checked.location.fullAddress,addressProof:checked.proof,requireAddressValidation:'true'};
 const order=createOrder({id:'owner',role:'owner'},input);assert.deepEqual(order.addressLocation,checked.location);
 assert.throws(()=>createOrder({id:'owner',role:'owner'},{...input,address:'địa chỉ khác'}),/đã thay đổi/);
});
