import {fail} from './domain.mjs';
import {carrierTokenMetadata} from './carrier-token.mjs';
import {codedQuoteAreas,describeCarrierArea,normalizeQuoteServices} from './viettelpost.mjs';
const id=(value,label)=>{const n=Number(value);if(!Number.isSafeInteger(n)||n<=0)fail('Viettel Post chưa xác định được '+label+'. Bổ sung đầy đủ địa chỉ rồi lấy lại báo cước.');return n;};
export async function prepareCarrierCreation(a,p,token,request,location){
 const metadata=carrierTokenMetadata(token);if(!metadata.apiTokenReady)fail('Token Viettel Post đã hết hạn. Kết nối lại trong Cài đặt.');
 const receiverAddress=location?.fullAddress??p.RECEIVER_ADDRESS;
 p={...p,RECEIVER_ADDRESS:receiverAddress};
 for(const key of ['ORDER_NUMBER','SENDER_FULLNAME','SENDER_PHONE','SENDER_ADDRESS','RECEIVER_FULLNAME','RECEIVER_PHONE','RECEIVER_ADDRESS','PRODUCT_NAME','ORDER_SERVICE','ORDER_SERVICE_ADD','ORDER_NOTE'])if(p[key]!=null&&Buffer.byteLength(String(p[key]),'utf8')>150)fail('Viettel Post giới hạn '+key+' tối đa 150 byte UTF-8. Rút gọn thông tin trước khi gửi.');
 for(const item of p.PRODUCT_DETAIL||[])if(Buffer.byteLength(String(item.PRODUCT_NAME||''),'utf8')>150)fail('Tên sản phẩm gửi Viettel Post vượt quá 150 byte UTF-8.');
 const {PRODUCT_TYPE,PRODUCT_WEIGHT,PRODUCT_PRICE,MONEY_COLLECTION,PRODUCT_LENGTH,PRODUCT_WIDTH,PRODUCT_HEIGHT}=p;
 const parcel={PRODUCT_TYPE,PRODUCT_WEIGHT,PRODUCT_PRICE,MONEY_COLLECTION,PRODUCT_LENGTH,PRODUCT_WIDTH,PRODUCT_HEIGHT,TYPE:1};
 const quote=await request(a.environment,'/v2/order/getPriceAllNlp',{token,fullResponse:true,body:{...parcel,SENDER_ADDRESS:p.SENDER_ADDRESS,RECEIVER_ADDRESS:receiverAddress}});
 const sender=quote?.SENDER_ADDRESS||quote?.data?.SENDER_ADDRESS;
 const receiver=quote?.RECEIVER_ADDRESS||quote?.data?.RECEIVER_ADDRESS;
 const senderWard=id(sender?.WARD_ID??sender?.WARDS_ID,'phường/xã người gửi');
 const confirmed=location&&{
  PROVINCE_ID:location.provinceId,PROVINCE_NAME:location.provinceName,
  DISTRICT_ID:location.format==='old'?location.districtId:null,
  WARD_ID:location.wardId,WARD_NAME:location.wardName
 };
 if(confirmed&&Number(receiver?.PROVINCE_ID)!==Number(confirmed.PROVINCE_ID)){
  fail('Địa chỉ Viettel Post nhận diện khác tỉnh/thành đã xác nhận. Hãng nhận diện '+describeCarrierArea(receiver,token)+
   '. Đã xác nhận '+describeCarrierArea(confirmed,token)+'. Kiểm tra lại trước khi tạo vận đơn.');
 }
 const recipient=confirmed||receiver;
 const receiverWard=id(recipient?.WARD_ID??recipient?.WARDS_ID,'phường/xã người nhận');
 let services=normalizeQuoteServices(quote);
 const available=()=>services?.some(s=>s.MA_DV_CHINH===p.ORDER_SERVICE);
 const areas=codedQuoteAreas(sender,recipient)||codedQuoteAreas(sender,receiver);
 if(!available()&&areas)services=normalizeQuoteServices(await request(a.environment,'/v2/order/getPriceAll',{token,body:{...parcel,...areas}}));
 if(!available())fail('Dịch vụ đã chọn không còn phù hợp. Lấy lại báo cước trước khi tạo đơn.');
 const inventory=Number(a.sender?.inventoryId||0);if(inventory&&!(a.inventories||[]).some(i=>Number(i.groupaddressId)===inventory))fail('Kho gửi không thuộc tài khoản vận chuyển đã chọn. Đồng bộ và chọn lại kho gửi.');
 const {PRODUCT_DETAIL,...base}=p;
 // CUS_ID is 0 in the official sample; JWT UserId is not a documented CUS_ID.
 // Do not invent a delivery appointment when the customer did not request one.
 return {...base,ORDER_SERVICE_ADD:p.ORDER_SERVICE_ADD||'',GROUPADDRESS_ID:inventory,CUS_ID:0,ORDER_TYPE:1,TYPE:1,SENDER_PROVINCE:id(sender?.PROVINCE_ID,'tỉnh/thành người gửi'),SENDER_DISTRICT:Number(sender?.DISTRICT_ID)?id(sender.DISTRICT_ID,'quận/huyện người gửi'):null,SENDER_WARD:senderWard,RECEIVER_PROVINCE:id(recipient?.PROVINCE_ID,'tỉnh/thành người nhận'),RECEIVER_DISTRICT:Number(recipient?.DISTRICT_ID)?id(recipient.DISTRICT_ID,'quận/huyện người nhận'):null,RECEIVER_WARD:receiverWard,LIST_ITEM:PRODUCT_DETAIL};
}
