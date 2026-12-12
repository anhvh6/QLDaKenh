import {posLinePrice} from './pancake-model.mjs';
import {all,get,put} from './store.mjs';
import {permission,fail} from './domain.mjs';
import {cleanOrderWorkspace} from '../public/order-workspace-model.js';
export function orderWorkspaceState(user){const saved=get('settings','order-workspace:'+user.id);return {...cleanOrderWorkspace(saved),version:saved?.version||0};}
export function saveOrderWorkspace(user,input){permission(user,'read');if(input.views!==undefined&&!Array.isArray(input.views))fail('Danh sách tab không hợp lệ.');const id='order-workspace:'+user.id,saved=get('settings',id);if(Number(input.version)!==(saved?.version||0))fail('Cấu hình đơn hàng đã thay đổi. Tải lại trang trước khi lưu.',409);const r=put('settings',{id,...cleanOrderWorkspace(input)},saved?.version);return {...cleanOrderWorkspace(r),version:r.version};}
const text=v=>typeof v==='string'||typeof v==='number'?String(v):'';
// Keep provider data out of state except this explicit, display-only projection.
export function orderPOSFields(orders){
 if(!orders.length)return orders;
 const ids=new Set(orders.map(o=>o.id));
 const links=new Map(all('pos_links',{readonly:true}).filter(l=>l.kind==='orders'&&ids.has(l.localId)).map(l=>[l.localId,l]));
 if(!links.size)return orders;
 const productLinks=new Map(all('pos_links',{readonly:true}).filter(l=>l.kind==='products').map(l=>[l.accountId+':'+l.localId,l.remoteId]));
 const accounts=new Map(all('pos_accounts',{readonly:true}).map(a=>[a.id,a]));
 return orders.map(o=>{const l=links.get(o.id);if(!l)return o;const r=l.remote||{},a=accounts.get(l.accountId)||{},p=r.partner||{};const remoteItems=Array.isArray(r.items)?r.items:[];
 const items=(o.items||[]).map((item,index)=>{
  const candidate=remoteItems[index],remoteId=productLinks.get(l.accountId+':'+item.productId);
  if(!candidate||!remoteId||remoteItems.length!==o.items.length||String(candidate.variation_id)!==String(remoteId)||Number(candidate.quantity)!==Number(item.quantity))return item;
  const price=posLinePrice(candidate);
  return price!==null&&(item.price==null||o.posSourceAccountId===l.accountId&&item.price===0)?{...item,price}:item;
 });
 const recovered=items.some((item,index)=>item!==o.items[index]);
 const subtotal=recovered&&items.every(item=>item.price!=null)?items.reduce((sum,item)=>sum+Number(item.price)*Number(item.quantity),0):o.subtotal;
 const total=recovered&&subtotal!=null&&(o.total==null||o.total===0)?Math.max(0,subtotal-Number(o.discount||0)+Number(o.surcharge||0)+Number(o.shippingFee||0)):o.total;
 return {...o,items,subtotal,total,posDisplay:{remoteId:text(l.remoteId),counter:r.received_at_shop===true,status:r.status,statusName:text(r.status_name),phoneNetwork:text(r.phone_network),tags:(r.tags||[]).map(t=>text(t?.name||t)).filter(Boolean),note:text(r.note),printNote:text(r.note_print),creatorId:text(r.creator?.id),creatorName:text(r.creator?.name),sellerName:text(r.assigning_seller?.name),careName:text(r.assigning_care?.name),warehouseId:text(r.warehouse_id),warehouseName:text(r.warehouse_info?.name||a.warehouseName),shopId:text(a.shopId),shopName:text(a.shopName||a.name),carrierName:text(p.partner_name),tracking:text(p.order_number_vtp||p.extend_code),cod:r.cod==null?null:Number(r.cod),weight:(r.items||[]).reduce((n,i)=>n+Number(i.variation_info?.weight||0)*Number(i.quantity||0),0)||null,sourceName:text(r.order_sources_name||o.source),postId:text(r.post_id),adSource:text(r.ads_source),returnReason:text(r.returned_reason_name),createdAt:text(r.inserted_at),updatedAt:text(r.updated_at),expectedDelivery:text(r.estimate_delivery_date),orderLink:a.shopId?'https://pos.pancake.vn/shop/'+encodeURIComponent(a.shopId)+'/order?search='+encodeURIComponent(o.code||l.remoteId):''}};});}
