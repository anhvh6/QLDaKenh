const amount = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);

export function orderLinePrice(item) {
  const quantity = amount(item.quantity);
  const line = amount(item.lineTotal);
  return amount(item.price) ?? amount(item.unitPrice) ?? (quantity > 0 && line !== null ? line / quantity : null);
}

export function orderSubtotal(order) {
  const subtotal = amount(order.subtotal);
  if (subtotal !== null) return subtotal;
  if (!order.items?.length || order.items.some(item => orderLinePrice(item) === null || amount(item.quantity) === null)) return null;
  return order.items.reduce((sum, item) => sum + (amount(item.lineTotal) ?? orderLinePrice(item) * Number(item.quantity)), 0);
}

export function orderAmounts(order, shipment) {
  const paid = amount(order.paid);
  const shippingFee = amount(order.shippingFee) ?? amount(shipment?.shippingFee);
  const fee = amount(shipment?.fee) ?? amount(order.fee);
  const recorded = amount(order.total) ?? amount(order.posDisplay?.total);
  const subtotal = orderSubtotal(order);
  const knownCOD = amount(shipment?.cod) ?? amount(order.posDisplay?.cod) ?? amount(order.cod);
  const total = (recorded === 0 && (knownCOD > 0 || paid > 0) ? null : recorded) ?? (subtotal !== null && (subtotal > 0 || !(knownCOD > 0 || paid > 0))
    ? Math.max(0, subtotal - (amount(order.discount) ?? 0) + (amount(order.surcharge) ?? 0) + (shippingFee ?? 0))
    : knownCOD > 0 || paid > 0 ? (knownCOD ?? 0) + (paid ?? 0) : null);
  const cod = knownCOD ?? (total === null ? null : Math.max(0, total - (paid ?? 0)));
  return {total, paid, shippingFee, fee, cod};
}

export function orderTotals(rows) {
  const totals = {total:0, paid:0, cod:0, fee:0, shippingFee:0};
  for (const row of rows) for (const key of Object.keys(totals)) totals[key] += amount(row[key]) ?? 0;
  return totals;
}

export function orderShipments(rows = []) {
  const byOrder = new Map();
  for (const row of rows) {
    const old = byOrder.get(row.orderId);
    if (!old || old.status === 'cancelled' && row.status !== 'cancelled') byOrder.set(row.orderId, row);
  }
  return byOrder;
}

export function unmatchedCarrierOrders(carrierOrders = [], orders, shipments) {
  const localByTracking = new Map(), localByCode = new Map();
  const phone = value => String(value || '').replace(/[^\d]/g,'').replace(/^84(?=\d{9}$)/,'0');
  for (const order of orders) {
    const shipment = shipments.get(order.id);
    const tracking = shipment?.tracking || order.posTracking || order.posDisplay?.tracking;
    const code = String(order.code || '').trim();
    if (code) localByCode.set(code,[...(localByCode.get(code)||[]),order]);
    if (!tracking) continue;
    const rows = localByTracking.get(tracking) || [];
    rows.push({
      carrierId: shipment?.accountId || order.shippingAccountId || order.fulfillmentTarget || order.posDisplay?.carrierName,
      fromPOS: shipment?.carrier === 'pancake_pos' || order.posDisplay && order.posTracking === tracking
    });
    localByTracking.set(tracking,rows);
  }
  const newestByTracking=new Map();
  const recency=row=>Date.parse(row.carrierUpdatedAt||row.syncedAt||row.updatedAt)||0;
  for(const row of carrierOrders){
    const key=JSON.stringify([row.accountId,row.tracking||row.id]), previous=newestByTracking.get(key);
    if(!previous||recency(row)>recency(previous))newestByTracking.set(key,row);
  }
  const unique=[...newestByTracking.values()];
  const siblings=new Map(),activeByRecipient=new Map();
  for(const row of unique){
    const reference=String(row.reference||'').trim(),recipient=phone(row.phone);
    if(!reference||recipient.length!==10)continue;
    const key=JSON.stringify([row.accountId,reference,recipient]),recipientKey=JSON.stringify([reference,recipient]);
    if(row.status!=='cancelled')activeByRecipient.set(recipientKey,(activeByRecipient.get(recipientKey)||0)+1);
    const group=siblings.get(key)||{active:[],cancelled:[]};
    group[row.status==='cancelled'?'cancelled':'active'].push(row);
    siblings.set(key,group);
  }
  const superseded=new Set();
  for(const group of siblings.values()){
    // A single active replacement supersedes cancelled waybills for the same reference and recipient.
    if(group.active.length===1)for(const row of group.cancelled)superseded.add(row);
  }
  return unique.filter(order => {
    if(superseded.has(order))return false;
    if (localByTracking.get(order.tracking)?.some(local => local.carrierId === order.accountId || local.fromPOS)) return false;
    const matches = localByCode.get(String(order.reference || '').trim());
    const recipient = phone(order.phone);
    if(matches?.length!==1||recipient.length!==10||recipient!==phone(matches[0].phone))return true;
    const local=matches[0],shipment=shipments.get(local.id);
    const tracked=shipment?.tracking||local.posTracking||local.posDisplay?.tracking;
    const accountId=shipment?.accountId||local.shippingAccountId;
    // A different active tracking can be a separate delivery and must remain visible.
    if(tracked)return !(order.status==='cancelled'&&accountId===order.accountId);
    if(accountId&&accountId!==order.accountId)return true;
    const key=JSON.stringify([String(order.reference||'').trim(),recipient]);
    return (activeByRecipient.get(key)||0)>1;
  });
}


export function carrierDeclaredValue(row) {
 const value=amount(row.declaredValue)??amount(row.carrierData?.PRODUCT_PRICE);
 return value!==null&&value>=0?value:null;
}

export function carrierDeclaredItems(row) {
 const declared=carrierDeclaredValue(row);
 const detail=row.carrierData?.PRODUCT_DETAIL;
 if(Array.isArray(detail)&&detail.length)return detail.map(item=>{
  const quantity=amount(item.PRODUCT_QUANTITY),price=amount(item.PRODUCT_PRICE);
  return {name:item.PRODUCT_NAME||'Hàng hóa',quantity:quantity>0?quantity:null,price:price>=0&&price!==null?price:null};
 });
 const quantity=amount(row.quantity);
 return [{name:row.productName||'Hàng hóa',quantity:quantity>0?quantity:null,
  lineTotal:quantity>0&&declared!==null?declared:null,price:quantity>0&&declared!==null?declared/quantity:null}];
}
