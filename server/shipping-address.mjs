const cache=new Map();
export async function resolveCarrierAddress(environment,parsed,request){
 const wardId=parsed?.WARD_ID??parsed?.WARDS_ID;
 if(!parsed?.PROVINCE_ID||!wardId)return parsed;
 const list=async(path,query={})=>{
  const key=environment+path+JSON.stringify(query),old=cache.get(key);
  if(old&&old.until>Date.now())return old.rows;
  const rows=await request(environment,path,{method:'GET',query});
  if(!Array.isArray(rows)||!rows.length)throw Error('Danh mục địa chỉ hãng không dùng được ('+path+').');
  cache.set(key,{rows,until:Date.now()+3600000});
  return rows;
 };
 const same=(a,b)=>String(a)===String(b);
 const belongs=(a,b)=>a==null||same(a,b);
 try{
  const [provinces,wards]=await Promise.all([list('/v3/categories/listProvinceNew'),list('/v3/categories/listWardsNew',{provinceId:parsed.PROVINCE_ID})]);
  const p=provinces.find(p=>same(p.PROVINCE_ID,parsed.PROVINCE_ID)),w=wards.find(w=>same(w.WARDS_ID,wardId)&&belongs(w.PROVINCE_ID,parsed.PROVINCE_ID));
  if(p&&w)return {...parsed,ADDRESS:[w.WARDS_NAME,p.PROVINCE_NAME||p.WPROVINCE_NAME].join(', '),addressType:'new'};
 }catch{}
 if(Number(parsed.DISTRICT_ID)>0)try{
  const [provinces,districts,wards]=await Promise.all([list('/v2/categories/listProvince'),list('/v2/categories/listDistrict',{provinceId:parsed.PROVINCE_ID}),list('/v2/categories/listWards',{districtId:parsed.DISTRICT_ID})]);
  const p=provinces.find(p=>same(p.PROVINCE_ID,parsed.PROVINCE_ID)),d=districts.find(d=>same(d.DISTRICT_ID,parsed.DISTRICT_ID)&&belongs(d.PROVINCE_ID,parsed.PROVINCE_ID)),w=wards.find(w=>same(w.WARDS_ID,wardId)&&belongs(w.PROVINCE_ID,parsed.PROVINCE_ID)&&belongs(w.DISTRICT_ID,parsed.DISTRICT_ID));
  if(p&&d&&w)return {...parsed,ADDRESS:[w.WARDS_NAME,d.DISTRICT_NAME,p.PROVINCE_NAME].join(', '),addressType:'old'};
 }catch{}
 return {...parsed,addressType:'unresolved'};
}
