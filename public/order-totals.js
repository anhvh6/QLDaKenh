const amount = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);

export function orderAmounts(order, shipment) {
  const paid = amount(order.paid);
  const shippingFee = amount(order.shippingFee) ?? amount(shipment?.shippingFee);
  const fee = amount(shipment?.fee) ?? amount(order.fee);
  const recorded = amount(order.total) ?? amount(order.posDisplay?.total);
  const subtotal = amount(order.subtotal);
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
  const localByTracking = new Map();
  for (const order of orders) {
    const shipment = shipments.get(order.id);
    const tracking = shipment?.tracking || order.posTracking || order.posDisplay?.tracking;
    if (!tracking) continue;
    const rows = localByTracking.get(tracking) || [];
    rows.push({
      carrierId: shipment?.accountId || order.shippingAccountId || order.fulfillmentTarget || order.posDisplay?.carrierName,
      fromPOS: shipment?.carrier === 'pancake_pos' || order.posDisplay && order.posTracking === tracking
    });
    localByTracking.set(tracking,rows);
  }
  return carrierOrders.filter(order => !localByTracking.get(order.tracking)?.some(local => local.carrierId === order.accountId || local.fromPOS));
}
