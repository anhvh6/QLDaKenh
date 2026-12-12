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
  return order.items.reduce((sum, item) => sum + orderLinePrice(item) * Number(item.quantity), 0);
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
  return carrierOrders.filter(order => {
    if (localByTracking.get(order.tracking)?.some(local => local.carrierId === order.accountId || local.fromPOS)) return false;
    const matches = localByCode.get(String(order.reference || '').trim());
    const recipient = phone(order.phone);
    // Require a unique order reference and matching recipient before grouping historical waybills.
    return !(matches?.length === 1 && recipient.length === 10 && recipient === phone(matches[0].phone));
  });
}
