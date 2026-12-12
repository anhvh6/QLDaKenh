// Public contract: https://partner2.viettelpost.vn/document/create-by-detail-address
const hosts={production:'https://partner.viettelpost.vn',sandbox:'https://partnerdev.viettelpost.vn'};
const nlpPrice='/v2/order/getPriceAllNlp';
const serviceLists=new Set([nlpPrice,'/v2/order/getPriceAll']);
const exactPrice='/v2/order/getPrice';
const categories=new Map([
 ['/v2/categories/listProvince',['PROVINCE_ID','PROVINCE_NAME']],
 ['/v3/categories/listProvinceNew',['PROVINCE_ID','PROVINCE_NAME','WPROVINCE_NAME']],
 ['/v2/categories/listDistrict',['DISTRICT_ID','DISTRICT_NAME']],
 ['/v2/categories/listWards',['WARDS_ID','WARDS_NAME']],
 ['/v3/categories/listWardsNew',['WARDS_ID','WARDS_NAME']],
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

function carrierMessage(result,token,body){
 const messages=[result?.message,result?.data?.message,result?.error_description,result?.detail,result?.error,result?.data?.error,result?.title];
 const message=messages.flatMap(value=>Array.isArray(value)?value:[value])
  .map(value=>typeof value==='object'?value?.message:value)
  .find(value=>typeof value==='string'&&!/^(?:ok|success|true|false)?$/i.test(value.trim()));
 if(!message)return '';
 let safe=message;
 const credentials=[token,...Object.entries(body||{}).filter(([key])=>/token|password|authorization|secret/i.test(key)).map(([,value])=>value)];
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
  .replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,350);
}

function readCarrierResult(path,result){
 const data=result?.data;
 const candidates=[result?.RESULT,data?.RESULT,result?.result,data?.result,data,result];
 if(serviceLists.has(path)){
  const validRows=candidates.filter(rows=>Array.isArray(rows)&&rows.every(row=>
   typeof row?.MA_DV_CHINH==='string'&&row.MA_DV_CHINH.trim()&&amount(row.GIA_CUOC)));
  const sender=normalizeArea(result?.SENDER_ADDRESS??data?.SENDER_ADDRESS);
  const receiver=normalizeArea(result?.RECEIVER_ADDRESS??data?.RECEIVER_ADDRESS);
  const parsedRoute=path===nlpPrice&&hasArea(sender)&&hasArea(receiver);
  const missingList=parsedRoute&&candidates.slice(0,4).every(value=>value==null);
  const rows=validRows.find(rows=>rows.length)||validRows[0]||(missingList?[]:null);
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
 const [id,...names]=categories.get(path);
 const rows=candidates.find(rows=>Array.isArray(rows)&&rows.length&&rows.every(row=>
  areaId(row?.[id]??(id==='WARDS_ID'?row?.WARD_ID:null))&&names.some(name=>typeof row?.[name]==='string'&&row[name].trim())))
  ??candidates.find(rows=>Array.isArray(rows)&&rows.length===0);
 if(!rows)return null;
 const normalized=id==='WARDS_ID'?rows.map(row=>row.WARDS_ID==null?{...row,WARDS_ID:row.WARD_ID}:row):rows;
 return {value:normalized,envelope:{...result,data:normalized},empty:rows.length===0};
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
 const readOnly=serviceLists.has(path)||path===exactPrice||categories.has(path);
 const creating=['/v2/order/createOrderNlp','/v2/order/createOrder'].includes(path);
 const at=new Date().toISOString();
 let response,result,carrierStatus=null;
 const failure=(message,{unknown=false,timeout=false,status=400}={})=>{
  const httpStatus=response?.status??null;
  const diagnostics={endpoint:path,environment,at,httpStatus,carrierStatus};
  return Object.assign(Error(`Viettel Post ${path} (HTTP ${httpStatus??'—'}, mã hãng ${carrierStatus??'—'}): ${message}`),{status,unknown,diagnostics,...(timeout?{timeout}: {})});
 };
 try{
  response=await fetcher(url.href,{method,headers:{'Content-Type':'application/json;charset=UTF-8',...(token?{Token:token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000),redirect:'error'});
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
 const rejected=!response.ok||isError(result?.error)||(readOnly&&isError(result?.data?.error))||(carrierStatus!==null&&carrierStatus!==200);
 if(rejected){
  const uncertain=creating&&(carrierStatus===null||/^(system error)$|trùng|đã tồn tại|already exists|duplicate/i.test(message));
  if(/account ha(?:ve|s) logged in (?:on )?another machine/i.test(message))message='Kiểm tra cách kết nối: token tạo trên viettelpost.vn cần đổi qua LoginVTP; token Partner cần kết nối shop. Hãng trả: '+message;
  throw failure(message||'Hãng từ chối yêu cầu.',{
   status:!readOnly&&(response.status===401||carrierStatus===401)?401:400,
   unknown:uncertain||response.status>=500||carrierStatus>=500
  });
 }
 if(readOnly){
  const payload=readCarrierResult(path,result);
  if(payload&&(!payload.empty||!message))return fullResponse?payload.envelope:payload.value;
  throw failure(message||'Phản hồi thiếu dữ liệu hợp lệ cho yêu cầu này.',{status:message?400:502});
 }
 if(carrierStatus===null)throw failure(message||'Kết quả thiếu trạng thái. Kiểm tra tại hãng trước khi gửi lại.',{unknown:true,status:502});
 return fullResponse?result:result.data;
}
export function providerDate(value){if(typeof value!=='string')return null;if(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/.test(value)){const [d,m,y,h,mi,s]=value.match(/\d+/g);value=`${y}-${m}-${d}T${h}:${mi}:${s}+07:00`;}const ms=Date.parse(value);return Number.isFinite(ms)?new Date(ms).toISOString():null;}
export function mappedStatus(code){code=Number(code);if([101,201].includes(code))return 'cancelled';if([100,102,103,104].includes(code))return 'pickup_pending';if([105,200,300,400,500,508,509,550].includes(code))return 'in_transit';if(code===501)return 'delivered';if([502,503,515].includes(code))return 'returning';if(code===504)return 'returned';if([505,506,507].includes(code))return 'delivery_failed';return null;}
