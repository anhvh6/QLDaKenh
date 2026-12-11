import {createHash} from 'node:crypto';
import {all,audit,db,get,put} from './store.mjs';
import {createOrder,editRecord,fail,number,permission,required} from './domain.mjs';
import {assertChannel,assertCustomer} from './taophacdo.mjs';

const orderImportPath='/api/orders/commerce/orders/import';
const productsPath='/api/products/commerce/products';
const text=(value,max=200)=>String(value??'').trim().slice(0,max);

function write(fn){
 db.exec('BEGIN IMMEDIATE');
 try{
  const result=fn();
  db.exec('COMMIT');
  return result;
 }catch(error){
  db.exec('ROLLBACK');
  throw error;
 }
}

function saveProduct(user,id,input){
 const previous=id?get('products',id):null;
 if(id&&!previous)fail('Không tìm thấy sản phẩm.',404);
 if(previous&&Number(input.version)!==previous.version)fail('Sản phẩm đã thay đổi. Tải lại trước khi lưu.',409);
 const fields=['sku','name','category','productType','price','cost','stock','weight','brand','barcode','location','image','video','tags','description','length','width','height','active'];
 const data=Object.fromEntries(fields.filter(key=>Object.hasOwn(input,key)).map(key=>[key,input[key]]));
 for(const key of ['name','sku','category','brand','barcode','location','tags','description']){
  if(Object.hasOwn(data,key))data[key]=text(data[key],key==='description'?2000:200);
 }
 for(const key of ['length','width','height']){
  if(Object.hasOwn(data,key))data[key]=number(data[key]||0,'Kích thước',0,100000);
 }
 if(Object.hasOwn(data,'active'))data.active=data.active===true||data.active==='true';
 for(const key of ['image','video']){
  if(!Object.hasOwn(data,key))continue;
  data[key]=text(data[key],1000);
  if(data[key]&&!/^https?:\/\/[^\s]+$/i.test(data[key]))fail('URL media cần dùng HTTP hoặc HTTPS.');
 }
 return editRecord(user,'products',id,{...data,version:previous?.version});
}

function orderItems(value){
 let parsed=value;
 if(typeof value==='string'){
  try{parsed=JSON.parse(value);}catch{fail('Cột items cần là mảng JSON theo mẫu.');}
 }
 if(!Array.isArray(parsed)||!parsed.length||parsed.length>100)fail('Nhập từ 1 đến 100 dòng sản phẩm cho mỗi đơn.');
 const seen=new Set();
 return parsed.map(line=>{
  const productId=required(line?.productId,'ID sản phẩm',200);
  const quantity=number(line.quantity,'Số lượng',1,10000);
  if(!Number.isInteger(quantity))fail('Số lượng phải là số nguyên.');
  if(seen.has(productId))fail('Mỗi sản phẩm chỉ xuất hiện một lần trong đơn.');
  seen.add(productId);
  return {productId,quantity};
 });
}

function importOrders(user,{rows,batchId}){
 if(!Array.isArray(rows)||!rows.length||rows.length>300)fail('Nhập từ 1 đến 300 dòng.');
 if(typeof batchId!=='string'||!/^[\w-]{16,100}$/.test(batchId))fail('Thiếu mã lần nhập.');
 const id=user.id+'-'+batchId;
 const hash=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
 return write(()=>{
  const previous=get('order_imports',id);
  if(previous){
   if(previous.hash!==hash)fail('Tệp đã thay đổi. Mở lại hộp thoại để nhập tệp mới.',409);
   return {count:previous.count};
  }
  for(const [index,row] of rows.entries()){
   try{
    if(!row||typeof row!=='object'||Array.isArray(row))fail('Dòng không hợp lệ.');
    const customerId=required(row.customerId,'ID khách hàng',200);
    const customer=get('customers',customerId);
    if(!customer||customer.mergedInto)fail('Không tìm thấy khách đang hoạt động.');
    assertCustomer(user,customerId);
    createOrder(user,{
     customerId,items:orderItems(row.items),source:text(row.source)||'Nhập CSV',
     receiverName:text(row.receiverName),phone:text(row.phone,30),email:text(row.email),
     address:text(row.address,500),note:text(row.note,2000),
     discount:row.discount,shippingFee:row.shippingFee,salesChannel:'online'
    });
   }catch(error){fail('Dòng '+(index+2)+'. '+error.message,error.status||400);}
  }
  put('order_imports',{id,hash,count:rows.length});
  return {count:rows.length};
 });
}

function prepareOrder(user,id,input){
 const order=get('orders',id);
 if(!order||order.deletedAt)fail('Không tìm thấy đơn.',404);
 assertCustomer(user,order.customerId);
 if(order.connectionId)assertChannel(user,order.connectionId);
 if(Number(input.version)!==order.version)fail('Đơn đã thay đổi. Mở lại trước khi thao tác.',409);
 const external=order.fulfillmentTarget?.startsWith('pos:')||order.posDispatchRequested||
  all('pos_links').some(link=>link.kind==='orders'&&link.localId===id)||
  all('shipments').some(shipment=>shipment.orderId===id&&shipment.status!=='cancelled');
 const allowed=order.status==='draft'?['draft','waiting_stock']:order.status==='confirmed'?['confirmed','waiting_stock','packing']:[];
 if(external||order.requiresShipping===false||!allowed.includes(input.status))fail('Đơn không thể chuyển sang trạng thái chuẩn bị này.',409);
 const preparation=input.status===order.status?null:{status:input.status,baseStatus:order.status,at:new Date().toISOString()};
 const updated=put('orders',{...order,preparation},order.version);
 audit(user.id,'order_prepare',id,{status:input.status});
 return updated;
}

export function commerceRoute(path,method,input,user){
 if(path===orderImportPath&&method==='POST'){
  permission(user,'orders');
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Dữ liệu nhập không hợp lệ.');
  return importOrders(user,input);
 }
 const order=path.match(/^\/api\/orders\/commerce\/orders\/([^/]+)\/preparation$/);
 if(order&&method==='PUT'){
  permission(user,'orders');
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Trạng thái không hợp lệ.');
  let id;
  try{id=decodeURIComponent(order[1]);}catch{fail('Mã đơn hàng không hợp lệ.');}
  return write(()=>prepareOrder(user,id,input));
 }
 const product=path.match(/^\/api\/products\/commerce\/products(?:\/([\w-]+))?$/);
 if(!product)return;
 const id=product[1];
 if((!id&&method==='POST')||(id&&method==='PUT')){
  permission(user,'products');
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Dữ liệu sản phẩm không hợp lệ.');
  return write(()=>saveProduct(user,id,input));
 }
 fail('Phương thức không hợp lệ.',405);
}
