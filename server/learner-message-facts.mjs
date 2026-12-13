import {all,db} from './store.mjs';
import {phonesIn} from './taophacdo.mjs';
import {groupLearner} from '../public/group-learner.js';
import {prepareLearnerLookups} from '../public/learner-lookups.js';
db.exec(`CREATE INDEX IF NOT EXISTS idx_learner_profile_messages ON records(json_extract(data,'$.conversationId'),json_extract(data,'$.createdAt'),id) WHERE kind='messages';`);
const incomingTexts=db.prepare(`SELECT json_extract(data,'$.text') AS text,json_extract(data,'$.createdAt') AS createdAt FROM records WHERE kind='messages' AND json_extract(data,'$.conversationId')=? AND json_extract(data,'$.direction')='incoming' AND json_extract(data,'$.deletedAt') IS NULL ORDER BY json_extract(data,'$.createdAt'),id`);
function firstChatPhone(conversationId){
 for(const row of incomingTexts.iterate(conversationId)){
  const numbers=phonesIn(row.text);
  if(numbers.length===1)return {phone:numbers[0],createdAt:row.createdAt};
 }
 return null;
}
export const learnerPhoneFromChat=conversationId=>firstChatPhone(conversationId)?.phone||'';
export function learnerMessageFacts(customer){
 const state=prepareLearnerLookups({customers:all('customers'),conversations:all('conversations')}),related=state.conversations.filter(c=>!c.deletedAt&&c.kind!=='comment'&&(c.customerId===customer.id||c.threadType===1&&(c.learnerCustomerId===customer.id||groupLearner(state,c)?.id===customer.id)));
 const history=db.prepare(`SELECT 1 FROM records WHERE kind='messages' AND json_extract(data,'$.conversationId')=? AND json_extract(data,'$.deletedAt') IS NULL AND json_extract(data,'$.direction') IN ('incoming','outgoing') AND COALESCE(json_extract(data,'$.status'),'') NOT IN ('failed','unknown','sending','pending') AND (?='' OR json_extract(data,'$.createdAt')>?) LIMIT 1`);
 let phone='',firstAt='',hasHistory=false;
 for(const c of related){if(!hasHistory&&history.get(c.id,c.clearedBefore||'',c.clearedBefore||''))hasHistory=true;if(c.threadType===1)continue;const row=firstChatPhone(c.id);if(row&&(!phone||String(row.createdAt)<firstAt)){phone=row.phone;firstAt=String(row.createdAt);}}
 return {phone,hasHistory};
}
