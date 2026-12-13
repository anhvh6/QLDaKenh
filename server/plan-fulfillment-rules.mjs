import {calendarDayKey} from '../public/calendar-model.js';

const dayMs = 86400000;
export function paidLessonStart(paidAt) {
 const date = calendarDayKey(paidAt);
 if (!date) throw Error('Thiếu thời điểm nhận đủ tiền.');
 const at = new Date(Date.parse(date+'T06:00:00+07:00') + dayMs).toISOString();
 return {date:calendarDayKey(at), at};
}

export function planIdentity(value) {
 return String(value || '').replace(/\D/g, '').replace(/^84(?=\d{9}$)/,'0');
}

export function checkPlanRecipient(order, customer, conversation, identities, customers, provider, renewalLink) {
 if (!customer || customer.deletedAt || customer.mergedInto || customer.purgePending ||
     !conversation || conversation.deletedAt || conversation.kind === 'comment' ||
     Number(conversation.threadType) === 1 || conversation.customerId !== customer.id ||
     (renewalLink?false:!order ||
     order.customerId !== customer.id || order.conversationId !== conversation.id ||
     (order.connectionId && order.connectionId !== conversation.connectionId))) return false;
 const matched = identities.filter(row=>row.connectionId===conversation.connectionId &&
    row.externalUserId && String(row.externalUserId)===String(conversation.externalUserId));
 if (matched.some(row=>row.customerId!==customer.id)) return false;
 if (renewalLink) {
  if(!conversation.externalUserId)return false;
  if(renewalLink.explicit)return true;
  const learnerName=String(renewalLink.name||'').trim().normalize('NFC').toLocaleLowerCase('vi');
  const nick=String(conversation.title||customer.name||'').trim().normalize('NFC').toLocaleLowerCase('vi');
  if(learnerName&&learnerName===nick&&matched.length===1)return true;
  // Implicit link: the learner has exactly one private chat and a phone
  // number no other active customer shares (the pre-existing safety gate).
  return renewalLink.singleChat===true&&renewalLink.uniquePhone===true&&matched.length<=1;
 }
 const phone = planIdentity(customer.phone), orderPhone = planIdentity(order?.phone);
 if (phone && orderPhone && phone !== orderPhone) return false;
 const active = customers.filter(row=>row.id!==customer.id&&!row.deletedAt&&!row.mergedInto&&!row.purgePending);
 const name = String(customer.name||'').trim().normalize('NFC').toLocaleLowerCase('vi');
 if (active.some(row=>(phone&&planIdentity(row.phone)===phone)||
     (name&&String(row.name||'').trim().normalize('NFC').toLocaleLowerCase('vi')===name))) return false;
 return (phone.length===10 && phone===orderPhone) ||
   (['zalo','zalo_personal'].includes(provider)&&matched.length===1);
}
