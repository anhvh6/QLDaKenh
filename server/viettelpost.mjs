// Public contract: https://partner2.viettelpost.vn/document/create-by-detail-address
const hosts={production:'https://partner.viettelpost.vn',sandbox:'https://partnerdev.viettelpost.vn'};
const nlpPrice='/v2/order/getPriceAllNlp';
const serviceLists=new Set([nlpPrice,'/v2/order/getPriceAll']);
const exactPrice='/v2/order/getPrice';
const categories=new Map([
 ['/v2/categories/listProvince',[['PROVINCE_ID'],['PROVINCE_NAME']]],
 ['/v3/categories/listProvinceNew',[['PROVINCE_ID'],['PROVINCE_NAME','WPROVINCE_NAME']]],
 ['/v2/categories/listDistrict',[['DISTRICT_ID'],['DISTRICT_NAME']]],
 ['/v2/categories/listWards',[['WARDS_ID','WARD_ID'],['WARDS_NAME','WARD_NAME']]],
 ['/v3/categories/listWardsNew',[['WARDS_ID','WARD_ID'],['WARDS_NAME','WARD_NAME']]],
]);
const amount=value=>(typeof value==='number'||typeof value==='string'&&value.trim()!=='')&&Number.isFinite(Number(value))&&Number(value)>=0;
const areaId=value=>(typeof value==='number'||typeof value==='string')&&/^\d{1,8}$/.test(String(value))&&Number(value)>0;
const hasArea=area=>areaId(area?.PROVINCE_ID)&&areaId(area?.WARD_ID??area?.WARDS_ID);
const normalizeArea=area=>area?.WARD_ID==null&&area?.WARDS_ID!=null?{...area,WARD_ID:area.WARDS_ID}:area;
function statusCode(value){
 const number=typeof value==='number'||typeof value==='string'?Number(value):NaN;
 return Number.isInteger(number)&&number>=100?number:null;
}
const isError=value=>value===true||value===1||value==='true'||value==='1';
const catalogKey=key=>key.replaceAll('_','').toLowerCase();
const catalogWrappers=new Set([
 'data','result','results','list','rows','items','records','content',
 'province','provinces','listprovince','listprovincenew','provincelist',
 'district','districts','listdistrict','districtlist',
 'ward','wards','listward','listwards','listwardsnew','wardlist','wardslist',
]);
const catalogFields=new Set([
 'status','error','message','total','count','totalElements',
 ...[...categories.values()].flat(2),
].map(catalogKey));
const isObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);

function catalogKeys(value){
 if(!isObject(value))return '';
 const keys=Object.keys(value).map(catalogKey);
 const known=[...new Set(keys.filter(key=>catalogWrappers.has(key)||catalogFields.has(key)))];
 return `${keys.length} khóa${known.length?' ['+known.slice(0,10).join(', ')+']':''}`;
}
function catalogShape(value){
 if(Array.isArray(value))return `${value.length} dòng${isObject(value[0])?', dòng đầu '+catalogKeys(value[0]):''}`;
 if(isObject(value))return 'object '+catalogKeys(value);
 return value===null?'null':typeof value;
}
function readCatalog(result,[ids,names]){
 const arrays=[];
 const shape=[];
 function visit(value,label,depth){
  if(shape.length>=12)return;
  shape.push(label+' '+catalogShape(value));
  if(Array.isArray(value))arrays.push(value);
  if(depth>=4||!isObject(value))return;
  for(const [key,child] of Object.entries(value)){
   const wrapper=catalogKey(key);
   if(catalogWrappers.has(wrapper))visit(child,wrapper,depth+1);
  }
 }
 visit(result,'gốc',0);
 const summary=shape.join(' · ');
 let droppedRows=0;
 let partial;
 for(const rows of arrays){
  if(!rows.length)continue;
  const normalized=rows.map(row=>{
   if(!isObject(row))return null;
   const fields=new Map(Object.entries(row).map(([key,value])=>[catalogKey(key),value]));
   const rowId=ids.map(key=>fields.get(catalogKey(key))).find(areaId);
   const rowName=names.map(key=>fields.get(catalogKey(key)))
    .find(value=>typeof value==='string'&&value.trim());
   if(!areaId(rowId)||!rowName)return null;
   const parents=['PROVINCE_ID','DISTRICT_ID'].filter(key=>fields.has(catalogKey(key)))
    .map(key=>[key,fields.get(catalogKey(key))]);
   return {...row,...Object.fromEntries(parents),[ids[0]]:rowId,[names[0]]:rowName.trim()};
  }).filter(Boolean);
  const dropped=rows.length-normalized.length;
  if(!dropped)return {rows:normalized,droppedRows:0,shape:summary};
  if(normalized.length&&!partial)partial={rows:normalized,droppedRows:dropped,shape:summary};
  droppedRows+=dropped;
 }
 return partial??{empty:arrays.length>0&&droppedRows===0,droppedRows,shape:summary};
}

function carrierMessage(result,token,body){
 const messages=[result?.message,result?.data?.message,result?.error_description,result?.detail,result?.error,result?.data?.error,result?.title];
 const message=messages.flatMap(value=>Array.isArray(value)?value:[value])
  .map(value=>typeof value==='object'?value?.message:value)
  .find(value=>typeof value==='string'&&!/^(?:ok|success|true|false)?$/i.test(value.trim()));
 if(!message)return '';
 const credentials=[token,...Object.entries(body||{}).filter(([key])=>/token|password|authorization|secret/i.test(key)).map(([,value])=>value)];
 return safeCarrierText(message,credentials).slice(0,350);
}

function safeCarrierText(message,credentials){
 let safe=message;
 for(const value of credentials.filter(value=>typeof value==='string'&&value).sort((a,b)=>b.length-a.length)){
  const encoded=encodeURIComponent(value.toWellFormed());
  const formEncoded=new URLSearchParams({value}).toString().slice('value='.length);
  for(const variant of new Set([value,JSON.stringify(value).slice(1,-1),encoded,formEncoded])){
   safe=safe.split(variant).join('[ẩn]');
  }
 }
 return safe.replace(/(\bBearer\s+)\S+/gi,'$1[ẩn]')
  .replace(/(["']?(?:[\w-]*token|[\w-]*password|passwd|authorization|secret)["']?\s*[:=]\s*)(?:\[ẩn\]|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s,;}\]]+)/gi,'$1[ẩn]')
  .replace(/eyJ[a-zA-Z0-9_.-]+/g,'[ẩn token]')
  .replace(/[\x00-\x1f\x7f]/g,' ').trim();
}

export function describeCarrierArea(area,token){
 const label=(id,name)=>{
  const safeName=typeof name==='string'?safeCarrierText(name,[token])
   .replace(/[^\p{L}\p{M}\p{N} .()\[\]-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100):'';
  return [areaId(id)?id:'—',safeName].filter(Boolean).join(' ');
 };
 return 'tỉnh/thành '+label(area?.PROVINCE_ID,area?.PROVINCE_NAME??area?.WPROVINCE_NAME)+
  ', phường/xã '+label(area?.WARD_ID??area?.WARDS_ID,area?.WARD_NAME??area?.WARDS_NAME);
}

export function normalizeQuoteServices(result){
 const wrappers=['RESULT','result','data','results','services','list','rows','items','records','content'];
 const data=result?.data;
 let candidates=[result?.RESULT,data?.RESULT,result?.result,data?.result,data,result];
 let empty=null;
 for(let depth=0;depth<=4&&candidates.length;depth++){
  const nested=new Set();
  for(const value of candidates){
   if(Array.isArray(value)){
    if(!value.length)empty=value;
    else if(value.every(row=>typeof row?.MA_DV_CHINH==='string'&&row.MA_DV_CHINH.trim()&&amount(row.GIA_CUOC)))return value;
   }else if(isObject(value)){
    for(const key of wrappers)if(value[key]!=null)nested.add(value[key]);
   }
  }
  candidates=[...nested];
 }
 return empty;
}

function readCarrierResult(path,result){
 const data=result?.data;
 const candidates=[result?.RESULT,data?.RESULT,result?.result,data?.result,data,result];
 if(serviceLists.has(path)){
  const sender=normalizeArea(result?.SENDER_ADDRESS??data?.SENDER_ADDRESS);
  const receiver=normalizeArea(result?.RECEIVER_ADDRESS??data?.RECEIVER_ADDRESS);
  const parsedRoute=path===nlpPrice&&hasArea(sender)&&hasArea(receiver);
  const missingList=parsedRoute&&candidates.slice(0,4).every(value=>value==null);
  const rows=normalizeQuoteServices(result)??(missingList?[]:null);
  if(!rows)return null;
  const envelope={...result,RESULT:rows};
  if(path===nlpPrice){
   if(sender!=null)envelope.SENDER_ADDRESS=sender;
   if(receiver!=null)envelope.RECEIVER_ADDRESS=receiver;
  }
  return {value:rows,envelope,empty:rows.length===0};
 }
 if(path===exactPrice){
  const price=candidates.find(value=>amount(value?.MONEY_TOTAL));
  return price&&{value:price,envelope:{...result,data:price}};
 }
 return null;
}

export async function vtpRequest(environment,path,{token,body,method='POST',fetcher=fetch,fullResponse=false,query={}}={}){
 if(!Object.hasOwn(hosts,environment)||!(/^\/v2\/(user|order|categories)\/[a-zA-Z0-9/-]+$/.test(path)||categories.has(path)))throw Error('Địa chỉ API Viettel Post không hợp lệ.');
 const url=new URL(hosts[environment]+path);
 for(const [key,value] of Object.entries(query)){
  const valid=path==='/v2/order/detail-v2'&&key==='o'&&/^[-A-Za-z0-9]{1,100}$/.test(String(value))||
   (['/v2/categories/listDistrict','/v3/categories/listWardsNew'].includes(path)&&key==='provinceId'||path==='/v2/categories/listWards'&&key==='districtId')&&/^\d{1,8}$/.test(String(value));
  if(!valid)throw Error('Tham số API Viettel Post không hợp lệ.');
  url.searchParams.set(key,String(value));
 }
 const category=categories.get(path);
 const readOnly=serviceLists.has(path)||path===exactPrice||category;
 const creating=['/v2/order/createOrderNlp','/v2/order/createOrder'].includes(path);
 const at=new Date().toISOString();
 let response,result,carrierStatus=null,catalog;
 const failure=(message,{unknown=false,timeout=false,status=400}={})=>{
  const httpStatus=response?.status??null;
  const diagnostics={endpoint:path,environment,at,httpStatus,carrierStatus};
  if(category&&response){
   diagnostics.catalogShape=catalog?.shape??'JSON không đọc được';
   if(catalog)diagnostics.catalogDroppedRows=catalog.droppedRows;
   message+=' Cấu trúc danh mục: '+diagnostics.catalogShape+'.';
   if(catalog?.droppedRows)message+=' Đã bỏ '+catalog.droppedRows+' dòng không hợp lệ.';
  }
  return Object.assign(Error(`Viettel Post ${path} (HTTP ${httpStatus??'—'}, mã hãng ${carrierStatus??'—'}): ${message}`),{status,unknown,diagnostics,...(timeout?{timeout}: {})});
 };
 try{
  // Leave time for the legacy catalog when the new catalog is unresponsive.
  const timeoutMs=category&&path.startsWith('/v3/')?8000:25000;
  response=await fetcher(url.href,{method,headers:{'Content-Type':'application/json;charset=UTF-8',...(token?{Token:token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(timeoutMs),redirect:'error'});
  result=await response.json();
 }catch(error){
  const timeout=error?.name==='TimeoutError'||error?.name==='AbortError';
  if(!response||timeout){
   const message=timeout?'Hết thời gian chờ phản hồi.':'Không nhận được kết quả Viettel Post.';
   throw failure(creating?message+' Kiểm tra tại hãng trước khi gửi lại.':message,{unknown:true,timeout,status:timeout?504:502});
  }
  throw failure(response.ok?'Phản hồi không đọc được.':'Hãng từ chối yêu cầu. Phản hồi không đọc được.',{unknown:true,status:502});
 }
 const outerStatus=statusCode(result?.status),innerStatus=readOnly?statusCode(result?.data?.status):null;
 carrierStatus=outerStatus===null||outerStatus===200?innerStatus??outerStatus:outerStatus;
 let message=carrierMessage(result,token,body);
 // UpdateOrder can report an already-cancelled order as a business error.
 if(path==='/v2/order/UpdateOrder'&&method==='POST'&&Number(body?.TYPE)===4&&
  response.status===200&&carrierStatus===203&&/^đơn hàng đã h(?:ủy|uỷ)[.!]?$/iu.test(message.normalize('NFC'))){
  return fullResponse?result:result.data;
 }
 const rejected=!response.ok||isError(result?.error)||(readOnly&&isError(result?.data?.error))||(carrierStatus!==null&&carrierStatus!==200);
 if(category)catalog=readCatalog(result,category);
 if(rejected){
  const uncertain=creating&&(carrierStatus===null||/^(system error)$|trùng|đã tồn tại|already exists|duplicate/i.test(message));
  if(/account ha(?:ve|s) logged in (?:on )?another machine/i.test(message))message='Kiểm tra cách kết nối: token tạo trên viettelpost.vn cần đổi qua LoginVTP; token Partner cần kết nối shop. Hãng trả: '+message;
  throw failure(message||'Hãng từ chối yêu cầu.',{
   status:!readOnly&&(response.status===401||carrierStatus===401)?401:400,
   unknown:uncertain||response.status>=500||carrierStatus>=500
  });
 }
 if(category){
  if(catalog.rows)return fullResponse?{...result,data:catalog.rows,diagnostics:{
   endpoint:path,catalogShape:catalog.shape,catalogDroppedRows:catalog.droppedRows
  }}:catalog.rows;
  const error=failure(message||(catalog.empty?'Danh mục không có dữ liệu.':'Phản hồi thiếu dữ liệu danh mục hợp lệ.'),{status:message?400:502});
  if(!message)error.diagnostics.catalogIssue=catalog.empty?'empty':'invalid';
  throw error;
 }
 if(readOnly){
  const payload=readCarrierResult(path,result);
  if(payload&&(!payload.empty||!message))return fullResponse?payload.envelope:payload.value;
  throw failure(message||'Phản hồi thiếu dữ liệu hợp lệ cho yêu cầu này.',{status:message?400:502});
 }
 if(carrierStatus===null)throw failure(message||'Kết quả thiếu trạng thái. Kiểm tra tại hãng trước khi gửi lại.',{unknown:true,status:502});
 return fullResponse?result:result.data;
}
export function codedQuoteAreas(sender,receiver){
 const areas={};
 for(const [prefix,area] of [['SENDER',sender],['RECEIVER',receiver]]){
  areas[prefix+'_PROVINCE']=Number(area?.PROVINCE_ID);
  areas[prefix+'_DISTRICT']=Number(area?.DISTRICT_ID);
  areas[prefix+'_WARD']=Number(area?.WARD_ID??area?.WARDS_ID);
 }
 return Object.values(areas).every(n=>Number.isSafeInteger(n)&&n>0)?areas:null;
}
export function providerDate(value){if(typeof value!=='string')return null;if(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/.test(value)){const [d,m,y,h,mi,s]=value.match(/\d+/g);value=`${y}-${m}-${d}T${h}:${mi}:${s}+07:00`;}const ms=Date.parse(value);return Number.isFinite(ms)?new Date(ms).toISOString():null;}
export function mappedStatus(code){code=Number(code);if([101,201,203].includes(code))return 'cancelled';if([100,102,103,104,107].includes(code))return 'pickup_pending';if([105,200,300,400,500,508,509,550].includes(code))return 'in_transit';if(code===501)return 'delivered';if([502,503,515].includes(code))return 'returning';if(code===504)return 'returned';if([505,506,507].includes(code))return 'delivery_failed';return null;}
