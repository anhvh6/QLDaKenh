import {progressFor,learnerStages} from './learner-progress.js';
import {groupLearner} from './group-learner.js';
import {learnerRows,prepareLearnerLookups} from './learner-lookups.js';

function historyMessage(message,conversation){
 return conversation&&!message.deletedAt&&['incoming','outgoing'].includes(message.direction)&&
  !['failed','unknown','sending','pending'].includes(message.status)&&
  (!conversation.clearedBefore||message.createdAt>conversation.clearedBefore);
}

export function prepareStudentOverview(state){
 prepareLearnerLookups(state);
 const conversations=new Map((state.conversations||[]).filter(c=>!c.deletedAt&&c.kind!=='comment').map(c=>[c.id,c]));
 const history=new Set();
 const checked=new Set();
 for(const message of state.messages||[]){
  const chat=conversations.get(message.conversationId);
  if(checked.has(message.conversationId)||!historyMessage(message,chat))continue;
  checked.add(message.conversationId);
  history.add(chat.customerId);
  if(chat.threadType!==1)continue;
  if(chat.learnerCustomerId)history.add(chat.learnerCustomerId);
  const learner=groupLearner(state,chat);
  if(learner)history.add(learner.id);
 }
 const enrollments=new Map();
 for(const row of state.enrollments||[]){
  const names=enrollments.get(row.customerId)||[];
  names.push(row.name);
  enrollments.set(row.customerId,names);
 }
 const plans=new Set([...(state.savedPlanSummaries||[]),...(state.chatPlanSummaries||[])].map(p=>p.customerId));
 return {history,enrollments,plans};
}

// Study data and chat history are independent; neither creates the other.
export function studentOverview(state,customer,time=Date.now(),index){
 const progress=progressFor(state,customer,time),journey=learnerRows(state,'journeys',customer.id)[0];
 let hasHistory=index?.history.has(customer.id);
 if(!index){
  const conversations=new Map((state.conversations||[]).filter(c=>!c.deletedAt&&c.kind!=='comment'&&(c.customerId===customer.id||c.threadType===1&&(c.learnerCustomerId===customer.id||groupLearner(state,c)?.id===customer.id))).map(c=>[c.id,c]));
  hasHistory=(state.messages||[]).some(m=>historyMessage(m,conversations.get(m.conversationId)));
 }
 const names=index?[...(index.enrollments.get(customer.id)||[])]:(state.enrollments||[]).filter(e=>e.customerId===customer.id).map(e=>e.name);
 for(const item of Array.isArray(customer.san_pham)?customer.san_pham:[])if(item.productType==='course'||/khóa học|khoá học|khoa hoc/i.test(item.ten_sp||item.name||''))names.push(item.ten_sp||item.name);
 const hasSummary=index?index.plans.has(customer.id):[...(state.savedPlanSummaries||[]),...(state.chatPlanSummaries||[])].some(p=>p.customerId===customer.id);
 const hasPlan=hasSummary||customer.origin==='taophacdo'&&!!(customer.hasEffectivePlan||customer.video_date||customer.is_customized||customer.link);
 const consultationPending=['NEW','APPOINTMENT','CONSULTED'].includes(progress.stage)&&!hasHistory;
 return {...progress,consultationPending,stage:consultationPending?null:progress.stage,stageName:consultationPending?'Chưa vào luồng tư vấn':learnerStages[progress.stage].name,startDate:progress.startDate||journey?.startDate||customer.start_date,endDate:progress.endDate||journey?.endDate||customer.end_date,courseNames:[...new Set(names.filter(Boolean))],hasPlan,hasHistory};
}
