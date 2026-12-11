import {all,audit,get,now,put,transaction} from './store.mjs';
import {fail,permission} from './domain.mjs';
import {assertCustomer,normalizePhone} from './taophacdo.mjs';

const related=['orders','identities','enrollments','journey_events','journeys','chat_reminders','staff_handoffs','consultation_reviews','learner_automation','learner_renewals'];
const usable=row=>row&&!row.deletedAt&&!row.mergedInto&&!row.purgePending;
function identityKeys(rows,channels,customerId){
 return rows.filter(row=>row.customerId===customerId&&row.externalUserId&&
  ['zalo_personal','zalo'].includes(channels.get(row.connectionId)?.provider))
  .map(row=>JSON.stringify([row.connectionId,String(row.externalUserId)]));
}
function mergeContext(sourceId){
 const source=get('customers',sourceId);
 if(!usable(source))fail('Hồ sơ nguồn không còn khả dụng.',409);
 const rows=all('customers',{readonly:true}).filter(row=>usable(row)&&row.id!==source.id);
 const channels=new Map(all('connections',{readonly:true}).map(ch=>[ch.id,ch]));
 const identities=all('identities',{readonly:true});
 const sourceKeys=new Set(identityKeys(identities,channels,source.id));
 const phone=normalizePhone(source.phone);
 const relatedRows=Object.fromEntries(related.map(kind=>[kind,all(kind,{readonly:true})]));
 const conversations=all('conversations',{readonly:true}).filter(c=>c.customerId===source.id||c.learnerCustomerId===source.id);
 const linked=source.origin==='taophacdo'||get('plan_drafts',source.id)||get('learner_source_facts',source.id)||
  ['study_plans','plan_handoffs'].some(kind=>all(kind,{readonly:true}).some(row=>row.customerId===source.id));
 const matches=[];
 for(const target of rows){
  const targetPhone=normalizePhone(target.phone);
  const samePhone=phone&&phone===targetPhone;
  const sameZalo=identityKeys(identities,channels,target.id).some(key=>sourceKeys.has(key));
  if(!samePhone&&!sameZalo)continue;
  const conflict=linked?'Hồ sơ nguồn có dữ liệu phác đồ hoặc học viên.':
   target.origin==='taophacdo'?'Hồ sơ đích được quản lý tại taophacdo.':
   phone&&targetPhone&&phone!==targetPhone?'Hai hồ sơ có số điện thoại khác nhau.':
   relatedRows.journeys.some(r=>r.customerId===source.id)&&relatedRows.journeys.some(r=>r.customerId===target.id)?
    'Cả hai hồ sơ đã có hành trình.':null;
  matches.push({id:target.id,name:target.name,phone:target.phone,version:target.version,
   matchedBy:samePhone?'SĐT':'Zalo ID cùng kênh',conflict});
 }
 return {source,matches,relatedRows,conversations};
}
export function customerMergeRoute(method,input,url,user){
 permission(user,'customers');
 if(!['owner','manager'].includes(user.role))fail('Cần quyền quản lý để duyệt gộp khách.',403);
 const sourceId=method==='GET'?url.searchParams.get('source'):input.source;
 if(typeof sourceId!=='string'||!sourceId)fail('Chọn hồ sơ nguồn.');
 assertCustomer(user,sourceId);
 if(method==='GET'){
  const {source,matches,relatedRows,conversations}=mergeContext(sourceId);
  return {version:source.version,matches,orders:relatedRows.orders.filter(row=>row.customerId===sourceId).length,
   conversations:conversations.length};
 }
 if(method!=='POST'||input.confirm!==true)fail('Xác nhận đã đối chiếu hai hồ sơ.');
 return transaction(()=>{
  const {source,matches,relatedRows,conversations}=mergeContext(sourceId);
  const match=matches.find(row=>row.id===input.target),target=match&&get('customers',match.id);
  if(!target)fail('Hai hồ sơ cần khớp SĐT hoặc Zalo ID cùng kênh.',409);
  assertCustomer(user,target.id);
  if(match.conflict)fail(match.conflict,409);
  if(source.version!==input.sourceVersion||target.version!==input.targetVersion)fail('Hồ sơ đã thay đổi. Tải lại bản xem trước.',409);
  for(const chat of conversations)put('conversations',{...chat,
   customerId:chat.customerId===source.id?target.id:chat.customerId,
   ...(chat.learnerCustomerId===source.id?{learnerCustomerId:target.id}:{})},chat.version);
  const movedIdentities=new Set(relatedRows.identities.filter(row=>row.customerId===target.id)
   .map(row=>JSON.stringify([row.connectionId,row.externalUserId])));
  for(const kind of related)for(const row of relatedRows[kind].filter(row=>row.customerId===source.id)){
   if(kind==='identities'&&movedIdentities.has(JSON.stringify([row.connectionId,row.externalUserId]))){
    // Keep the historical row but remove its live account key.
    put(kind,{...row,customerId:target.id,externalUserId:null,mergedIdentity:true},row.version);
   }else put(kind,{...row,customerId:target.id},row.version);
  }
  put('customers',{...source,mergedInto:target.id,mergedAt:now(),mergedBy:user.id},source.version);
  const merged=put('customers',{...target,phone:target.phone||source.phone,
   tags:[...new Set([...(target.tags||[]),...(source.tags||[])])]},target.version);
  audit(user.id,'customer_merged',target.id,{sourceId:source.id,matchedBy:match.matchedBy});
  return {id:merged.id};
 });
}
