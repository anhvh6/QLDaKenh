import test from 'node:test';
import assert from 'node:assert/strict';
import {operationalReportTotals,publicationTotals} from '../public/report-model.js';
import {orderAmounts,orderShipments,orderTotals,unmatchedCarrierOrders} from '../public/order-totals.js';

test('reports share amount fields and do not count the same shipment twice',()=>{
  const orders=[
    {id:'pos-order',posTracking:'matched',paid:260000,shippingFee:20000,posDisplay:{cod:800000}},
    {id:'local-order',total:90000,paid:90000,shippingFee:15000}
  ];
  const shipments=[{orderId:'pos-order',tracking:'matched',accountId:'carrier',fee:30000}];
  const carrierOrders=[
    {tracking:'matched',accountId:'carrier',cod:800000},
    {tracking:'carrier-only',accountId:'carrier',cod:100000,fee:10000}
  ];
  const lookup=orderShipments(shipments);
  const rows=[...orders.map(row=>orderAmounts(row,lookup.get(row.id))),...unmatchedCarrierOrders(carrierOrders,orders,lookup).map(row=>orderAmounts(row))];
  const totals=orderTotals(rows),report=operationalReportTotals({orders,shipments,carrierOrders});
  assert.deepEqual(totals,{total:1250000,paid:350000,cod:900000,shippingFee:35000,fee:40000});
  for(const key of Object.keys(totals))assert.equal(report[key],totals[key]);
  assert.equal(orderAmounts({status:'delivered'}).total,null);
});

test('platform totals and report use the same destinations and exclude demo or manual waiting from success',()=>{
  const state={connections:[{id:'fb',provider:'facebook'},{id:'tt',provider:'tiktok'}],publications:[
    {id:'attempt',contentId:'post',connectionId:'fb',status:'failed',updatedAt:'2026-12-10'},
    {id:'retry',contentId:'post',connectionId:'fb',status:'published',updatedAt:'2026-12-11'},
    {id:'manual',contentId:'post',connectionId:'tt',status:'awaiting_manual'},
    {id:'demo',contentId:'demo-post',connectionId:'tt',status:'demo_published'}
  ]};
  const totals=publicationTotals(state);
  assert.equal(totals.published,1);
  assert.equal(totals.publicationCount,3);
  assert.equal(totals.published,totals.platforms.reduce((sum,row)=>sum+row.outcomes.published,0));
  assert.deepEqual(operationalReportTotals(state).outcomes,totals.outcomes);
});
