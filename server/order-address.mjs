import {get,secret} from './store.mjs';
import {vtpRequest} from './viettelpost.mjs';
import {uniqueArea,locationFromSelection,streetFromAddress} from './order-address-model.mjs';
import {addressProof} from './order-address-proof.mjs';
const cache=new Map();
const fail=message=>{throw Object.assign(Error(message),{status:400});};
const legacyCatalog=error=>error?.legacyCatalog===true;
const twoLevelCatalog=error=>error?.twoLevelCatalog===true;
function unavailableCatalog(error){
 const {httpStatus,carrierStatus}=error?.diagnostics||{};
 const message=error.message.split(' Cấu trúc danh mục: ',1)[0];
 return [404,405,410,501].some(status=>status===httpStatus||status===carrierStatus)||
  httpStatus===200&&/(?:\):\s*(?:not found|not implemented|not supported)\.?$|\bno static resource\b|\b(?:endpoint|route|method|api)\b[^.]{0,80}\b(?:not found|not implemented|not supported)\b)/i.test(message);
}
function connection(target){
 if(!target)return {id:'public',environment:'production'};
 const match=String(target).match(/^vtp:([^:]+)$/);
 if(!match)fail('Chọn tài khoản Viettel Post.');
 const a=get('shipping_accounts',match[1]);
 if(!a?.active||a.status!=='connected')fail('Kết nối xử lý đơn đang dừng.');
 return {id:a.id,environment:a.environment,key:secret('carrier:'+a.id).token};
}
async function catalogRows(input,{vtp=vtpRequest}={}){
 const {target='',format='new',level='province',provinceId='',districtId=''}=input;if(!['new','old'].includes(format)||!['province','district','ward'].includes(level))fail('Loại danh mục địa chỉ không hợp lệ.');
 if(level!=='province'&&!/^[-_A-Za-z0-9]{1,40}$/.test(provinceId)||level==='ward'&&format==='old'&&!/^[-_A-Za-z0-9]{1,40}$/.test(districtId))fail('Chọn đầy đủ khu vực cấp trên.');
 const a=connection(target),key=JSON.stringify([target,a.environment,format,level,level==='province'?'':provinceId,level==='ward'&&format==='old'?districtId:'']),previous=cache.get(key);if(previous?.until>Date.now())return previous.rows;
  const path=level==='province'?(format==='new'?'/v3/categories/listProvinceNew':'/v2/categories/listProvince'):level==='district'?'/v2/categories/listDistrict':format==='new'?'/v3/categories/listWardsNew':'/v2/categories/listWards';
  const query=level==='province'?{}:level==='ward'&&format==='old'?{districtId}:{provinceId};
  const sandbox=a.environment==='sandbox';
  let result;
  try{result=await vtp(a.environment,path,{method:'GET',query,token:a.key});}
  catch(error){
   const issue=error.diagnostics?.catalogIssue;
   if(sandbox&&path.startsWith('/v3/')&&(issue==='empty'||unavailableCatalog(error)))error.legacyCatalog=true;
   if(sandbox&&level==='district'&&(issue==='empty'||issue==='invalid'))error.twoLevelCatalog=true;
   throw error;
  }
  const rows=Array.isArray(result)?result.map(r=>({
   id:String(r[level==='province'?'PROVINCE_ID':level==='district'?'DISTRICT_ID':'WARDS_ID']),
   name:level==='province'?(r.PROVINCE_NAME||r.WPROVINCE_NAME):level==='district'?r.DISTRICT_NAME:r.WARDS_NAME,
   provinceId:String(r.PROVINCE_ID||provinceId),districtId:String(r.DISTRICT_ID||districtId)
  })).filter(r=>level==='province'||r.provinceId===String(provinceId)&&
   (level!=='ward'||format!=='old'||r.districtId===String(districtId))):null;
 if(!rows?.length||rows.some(r=>!r.name||r.id==='undefined')){
  const empty=rows?.length===0;
  const shape=rows?`${rows.length} dòng`:'không phải mảng';
  throw Object.assign(Error('Viettel Post '+path+': Danh mục không dùng được. Cấu trúc danh mục: '+shape+'.'),{
   status:502,legacyCatalog:sandbox&&empty&&path.startsWith('/v3/'),twoLevelCatalog:sandbox&&empty&&level==='district'
  });
 }
 if(cache.size>500)cache.delete(cache.keys().next().value);cache.set(key,{rows,until:Date.now()+3600000});return rows;
}
export async function addressCatalog(input,deps){
 try{return await catalogRows(input,deps);}
 catch(error){
  if(input.allowLegacyFallback===true&&legacyCatalog(error)){
   return {format:'old',rows:await catalogRows({target:input.target,format:'old',level:'province'},deps)};
  }
  if(input.allowTwoLevelFallback===true&&twoLevelCatalog(error)){
   let rows;
   try{rows=await catalogRows({target:input.target,format:'new',level:'province'},deps);}
   catch(fallback){throw Object.assign(Error(error.message+' '+fallback.message),{status:502});}
   return {format:'new',rows,notice:error.message};
  }
  throw error;
 }
}
export async function validateOrderAddress(input,deps){const base={...input,format:input.format||'new'};const provinces=await catalogRows({...base,level:'province'},deps),districts=base.format==='old'?await catalogRows({...base,level:'district'},deps):[],wards=await catalogRows({...base,level:'ward'},deps);const location=locationFromSelection(base,provinces,districts,wards);return {location,proof:addressProof(location)};}
export async function resolveOrderAddress(input,deps){
 const address=String(input.address||'').trim();if(address.length<8||address.length>500)return {resolved:false};
 if(input.target?.startsWith('vtp:')){
  const a=connection(input.target),sender=get('shipping_accounts',a.id)?.sender;
  if(sender?.address)try{
   const result=await (deps?.vtp||vtpRequest)(a.environment,'/v2/order/getPriceAllNlp',{token:a.key,fullResponse:true,body:{SENDER_ADDRESS:sender.address,RECEIVER_ADDRESS:address,PRODUCT_TYPE:'HH',PRODUCT_WEIGHT:500,PRODUCT_PRICE:0,MONEY_COLLECTION:0,TYPE:1}}),parsed=result.RECEIVER_ADDRESS||result.data?.RECEIVER_ADDRESS;
   if(parsed?.PROVINCE_ID&&(parsed.WARD_ID||parsed.WARDS_ID))for(const format of ['new','old'])try{
    const base={target:input.target,format,provinceId:String(parsed.PROVINCE_ID),districtId:String(parsed.DISTRICT_ID||''),wardId:String(parsed.WARD_ID||parsed.WARDS_ID)},provinces=await catalogRows({...base,level:'province'},deps),districts=format==='old'?await catalogRows({...base,level:'district'},deps):[],wards=await catalogRows({...base,level:'ward'},deps),p=provinces.find(r=>r.id===base.provinceId),d=districts.find(r=>r.id===base.districtId),w=wards.find(r=>r.id===base.wardId);
    if(!p||!w||format==='old'&&!d)continue;
    const street=streetFromAddress(address,[p.name,d?.name,w.name].filter(Boolean));if(street===address)return {resolved:false};const location=locationFromSelection({...base,street},provinces,districts,wards);return {resolved:true,location,proof:addressProof(location)};
   }catch{}
  }catch{}
 }
 const formats=input.format?[input.format]:/\b(quận|huyện|q\.|h\.)/iu.test(address)?['old','new']:['new','old'];
 for(const format of formats)try{
  const base={target:input.target||'',format},p=uniqueArea(address,await catalogRows({...base,level:'province'},deps));if(!p)continue;base.provinceId=p.id;
  const districts=format==='old'?await catalogRows({...base,level:'district'},deps):[],d=format==='old'?uniqueArea(address,districts):null;if(format==='old'&&!d)continue;base.districtId=d?.id||'';
  const wards=await catalogRows({...base,level:'ward'},deps),w=uniqueArea(address,wards);if(!w)continue;
  const street=streetFromAddress(address,[p.name,d?.name,w.name].filter(Boolean));if(street===address&&!address.includes(','))return {resolved:false};
  const location=locationFromSelection({...base,street,wardId:w.id},[p],districts,wards);return {resolved:true,location,proof:addressProof(location)};
 }catch(error){
  if(twoLevelCatalog(error))return {resolved:false};
  if(!legacyCatalog(error))throw error;
  if(!formats.includes('old'))formats.push('old');
 }
 return {resolved:false};
}
