import {orderAddress} from './pancake-model.mjs';
import {all,put} from './store.mjs';
import {recordOrderStatusMessage} from './order-status-messages.mjs';
const states={request_received:'pickup_pending',waiting:'pickup_pending',processing_picked_up:'pickup_pending',picking_up:'pickup_pending',delay_pickup:'pickup_pending',picked_up:'in_transit',waiting_on_the_way:'in_transit',on_the_way:'in_transit',pending:'pickup_pending',received:'pickup_pending',processing:'pickup_pending',picking:'pickup_pending',delay_picking:'pickup_pending',picked:'in_transit',waiting_to_transit:'in_transit',in_transit:'in_transit',out_for_delivery:'in_transit',delay_delivery:'in_transit',undeliverable:'delivery_failed',waiting_to_return:'returning',delivered:'delivered',delivered_cod:'delivered',returning:'returning',returned:'return_pending_check',returned_cod:'return_pending_check',canceled:'cancelled'};
export function posShipmentProjection(row){const p=row.partner||{},tracking=p.order_number_vtp||p.extend_code;if(!tracking)return null;const history=(Array.isArray(p.extend_update)?p.extend_update:[]).map(h=>({at:h.updated_at||h.update_at||'',status:states[h.status]||'',name:h.status||'',note:h.note||'',source:'pancake_pos'}));return {tracking:String(tracking),trackingUrl:row.tracking_link||'',posReference:p.extend_code||'',trackingReady:Number(p.partner_id)!==3||!!p.order_number_vtp,status:states[p.partner_status]||({9:'pickup_pending',2:'in_transit',3:'delivered',16:'delivered',4:'returning',5:'return_pending_check',6:'cancelled'}[row.status])||'pickup_pending',cod:Number(p.cod??row.cod??0),fee:Number(p.total_fee||row.partner_fee||0),carrierName:p.partner_name||'',carrierStatusName:p.partner_status||'',carrierUpdatedAt:p.updated_at||row.updated_at||'',expectedDelivery:row.estimate_delivery_date||'',courier:{name:p.delivery_name||'',phone:p.delivery_tel||''},receiver:{name:row.shipping_address?.full_name||'',phone:row.shipping_address?.phone_number||'',address:orderAddress(row)},history,requiresReconciliation:[5].includes(Number(row.status))};}
export function refreshPosShipment(accountId,orderId,row,{order,previous=order}={}){
 const data=posShipmentProjection(row);
 const old=data&&all('shipments').find(s=>s.orderId===orderId&&s.tracking===data.tracking);
 let shipment=old;
 if(data&&(!old||old.carrier==='pancake_pos'&&Object.entries(data).some(([key,value])=>JSON.stringify(old[key])!==JSON.stringify(value)))){
  shipment=put('shipments',{...old,id:old?.id||'pos-shipment:'+accountId+':'+row.id,
   orderId,carrier:'pancake_pos',posAccountId:accountId,...data});
 }
 if(previous)recordOrderStatusMessage(order,previous,{shipment,previousShipment:old});
 else if(order?.status==='draft')recordOrderStatusMessage(order,null,{stage:'created'});
 return shipment;
}
