import {calendarEvents,calendarDayKey} from './calendar-model.js';
import {calendarType} from './calendar-filter.js';
import {orderAmounts,orderShipments,orderTotals,unmatchedCarrierOrders} from './order-totals.js';

const statuses = ['scheduled','published','demo_published','awaiting_manual','failed','unknown'];
const outcomesFor = () => Object.fromEntries(statuses.map(status => [status,0]));

export function publicationTotals(state) {
  const connections = new Map((state.connections || []).map(channel => [channel.id, channel.provider]));
  const latest = new Map();
  for (const publication of state.publications || []) {
    const key = publication.contentId && publication.connectionId
      ? JSON.stringify([publication.contentId, publication.connectionId]) : publication.id || publication;
    const old = latest.get(key);
    if (!old || String(publication.updatedAt || publication.createdAt || '') >= String(old.updatedAt || old.createdAt || '')) latest.set(key,publication);
  }
  const outcomes = outcomesFor();
  const platforms = new Map();
  for (const row of latest.values()) {
    const provider = connections.get(row.connectionId) || row.provider || 'unknown';
    const totals = platforms.get(provider) || {total:0,outcomes:outcomesFor()};
    const status = ({manually_confirmed:'published',blocked:'failed'})[row.status] || row.status;
    if (Object.hasOwn(outcomes,status)) {
      outcomes[status]++;
      totals.outcomes[status]++;
    }
    totals.total++;
    platforms.set(provider,totals);
  }
  return {outcomes,published:outcomes.published,publicationCount:latest.size,platforms:[...platforms].map(([provider,data])=>({provider,...data}))};
}

export function operationalReportTotals(state) {
  const care = {open:0,pending:0,resolved:0},careByKind={chat:0,comments:0};
  for (const row of state.conversations || []) {
    if (Object.hasOwn(care,row.status)) care[row.status]++;
    careByKind[row.kind==='comment'?'comments':'chat']++;
  }
  const shipments = orderShipments(state.shipments);
  const orders = (state.orders || []).filter(order => !order.deletedAt);
  const localRows = orders.map(order => ({...orderAmounts(order,shipments.get(order.id)),status:order.status,source:order.posDisplay?.sourceName||order.source||'Hệ thống'}));
  const carrierRows = unmatchedCarrierOrders(state.carrierOrders,orders,shipments).map(order => ({...orderAmounts(order),status:order.status,source:'Viettel Post'}));
  const combined = [...localRows,...carrierRows];
  const amounts = orderTotals(combined.filter(row=>row.status!=='cancelled'));
  const sources=new Map();
  for(const row of combined){
    if(row.status==='cancelled')continue;
    const group=sources.get(row.source)||{name:row.source,count:0,total:0,paid:0};
    group.count++;
    group.total+=row.total||0;
    group.paid+=row.paid||0;
    sources.set(row.source,group);
  }
  const time=state.reportTime||new Date().toISOString(),month=calendarDayKey(time).slice(0,7);
  const scheduledInCalendar=calendarEvents(state).filter(row=>calendarType(row)==='scheduled'&&calendarDayKey(row.at).startsWith(month)).length;
  return {
    ...amounts,
    prepaid: amounts.paid,
    paid: state.payments?.length ? state.payments.reduce((sum,payment)=>sum+(Number(payment.amount)||0),0) : amounts.paid,
    ...publicationTotals(state),
    customers: (state.customers || []).filter(customer => !customer.mergedInto && !customer.deletedAt && !customer.purgePending).length,
    care,careByKind,orderSources:[...sources.values()],scheduledInCalendar,calendarMonth:month,updatedAt:time,
    conversationCount: (state.conversations || []).length
  };
}
