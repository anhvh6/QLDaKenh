import {conversationListRow} from './chat-snapshot-fields.mjs';
import {all,db,get,kindsRevision,transaction} from './store.mjs';
import {StateCache} from './state-cache.mjs';
import {scopeAccessState} from './access-guard.mjs';
import {permittedChannels} from './taophacdo.mjs';
import {clientNotifications} from './student-care.mjs';
import {filterDisconnectedChats} from '../public/chat-connection-state.js';
import {calendarDayKey,calendarEvents} from '../public/calendar-model.js';
import {contentGroups} from '../public/content-groups.js';
import {contentLabel,contentState,contentWarnings,meaningfulText} from '../public/content-presentation.js';
import {libraryMatches,libraryPage,libraryStatus,sortLibraryHistory} from '../public/content-library-model.js';
import {platformTextIssues} from '../public/platform-text-rules.js';
import {copyStateSummary} from './copy-state-summary.mjs';
import {sourcePreviewFor,copyPreviewIndex} from './content-snapshot.mjs';

const read=kind=>all(kind,{readonly:true});
const fields=(row,names)=>Object.fromEntries(names.split(' ').filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]]));
const short=value=>typeof value==='string'&&value.length>320?value.slice(0,319)+'…':value;
const contentVisible=(row,channels)=>!channels||Boolean(row.channels?.length&&row.channels.every(id=>channels.has(id)));
const publicationVisible=(row,channels)=>!channels||channels.has(row.connectionId);
const assetVisible=(row,channels)=>!channels||!row.connectionId||channels.has(row.connectionId);
const assetRow=row=>fields(row,'id name type url active scopes mime size thumbnail thumbnailUrl originalName categoryIds connectionId');
const eligibleAsset=row=>row.active!==false&&(row.scopes||['post']).includes('post');
function pickerAssets(assets){
 const eligible=assets.filter(eligibleAsset),included=new Set([...eligible.slice(0,30),...eligible.filter(a=>['image','video'].includes(a.type)).slice(0,60)]);
 return eligible.filter(a=>included.has(a));
}
const compactPublication=row=>({...fields(row,'id contentId connectionId assets status mode version createdAt updatedAt scheduleAt url textRuleBlocked remoteId remoteDeletedAt externalId remoteStatus publishedAt'),title:row.title,listLabel:row.listLabel??short(contentLabel(row)),error:row.error});
const baseCache=new StateCache({ttl:Infinity,limit:8});
const resultCache=new StateCache({ttl:Infinity,limit:32});
const historyCache=new StateCache({ttl:Infinity,limit:24});
const relatedPublications=db.prepare(`SELECT id,data,version FROM records WHERE kind='publications' AND json_extract(data,'$.contentId')=? ORDER BY updated_at DESC`);

const catalogFields={
 contents:'title status type color assets channels createdAt scheduleAt',
 publications:'contentId connectionId assets status mode title createdAt updatedAt scheduleAt copyPlanId copyPlanItemId url textRuleBlocked externalId remoteStatus remoteDeletedAt publishedAt'
};
const projection=source=>`CASE ${source}.kind ${Object.entries(catalogFields).map(([kind,names])=>
 `WHEN '${kind}' THEN json_object(${names.split(' ').map(name=>`'${name}',json_extract(${source}.data,'$.${name}')`).join(',')})`).join(' ')} END`;
const projectionValues=source=>`${source}.kind,${source}.id,${source}.version,${source}.updated_at,${source}.rowid,${projection(source)}`;

// SQLite maintains the small list projection alongside its source records.
transaction(()=>{
 db.exec(`CREATE TABLE IF NOT EXISTS publishing_catalog(
  kind TEXT NOT NULL,id TEXT NOT NULL,version INTEGER NOT NULL,updated_at TEXT NOT NULL,
  source_rowid INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(kind,id));
 CREATE INDEX IF NOT EXISTS idx_publishing_catalog_order ON publishing_catalog(kind,updated_at DESC,source_rowid DESC);
 CREATE TRIGGER IF NOT EXISTS publishing_catalog_insert AFTER INSERT ON records
 WHEN NEW.kind IN ('contents','publications') BEGIN
  INSERT OR REPLACE INTO publishing_catalog VALUES(${projectionValues('NEW')});
 END;
 CREATE TRIGGER IF NOT EXISTS publishing_catalog_update AFTER UPDATE ON records
 WHEN OLD.kind IN ('contents','publications') OR NEW.kind IN ('contents','publications') BEGIN
  DELETE FROM publishing_catalog WHERE kind=OLD.kind AND id=OLD.id;
  INSERT INTO publishing_catalog SELECT ${projectionValues('NEW')} WHERE NEW.kind IN ('contents','publications');
 END;
 CREATE TRIGGER IF NOT EXISTS publishing_catalog_delete AFTER DELETE ON records
 WHEN OLD.kind IN ('contents','publications') BEGIN
  DELETE FROM publishing_catalog WHERE kind=OLD.kind AND id=OLD.id;
 END;`);
 if(db.prepare('SELECT 1 FROM migrations WHERE version=5').get())return;
 db.exec(`INSERT OR REPLACE INTO publishing_catalog SELECT ${projectionValues('records')} FROM records
  WHERE kind IN ('contents','publications');
  INSERT INTO migrations VALUES(5,datetime('now'));`);
});
const catalogCache=new StateCache({ttl:Infinity,limit:2});
const catalogRows=db.prepare('SELECT id,version,data FROM publishing_catalog WHERE kind=? ORDER BY updated_at DESC,source_rowid DESC');
function catalog(kind){
 const revision=kindsRevision([kind]),cached=catalogCache.get(kind,revision);
 if(cached)return cached;
 const rows=catalogRows.all(kind).map(({id,version,data})=>({...JSON.parse(data),id,version}));
 return catalogCache.set(kind,revision,rows);
}
const notificationCache=new StateCache({ttl:Infinity,limit:12});
export function publishingNotifications(user,channels,revision){
 revision+=':'+kindsRevision(['notifications']);
 const cached=notificationCache.get(user.id,revision);
 if(cached)return cached;
 const notifications=read('notifications');
 const visible=notifications.some(n=>n.conversationId)?clientNotifications(notifications,user):notifications.filter(n=>!n.recipientId||n.recipientId===user.id).slice(0,300);
 return notificationCache.set(user.id,revision,visible.filter(n=>!channels||n.recipientId===user.id));
}
export function publishingRevision(view){
 const common=['contents','publications','assets','connections','campaigns','products','media_categories'];
 return kindsRevision(view==='content'?[...common,'copy_posts','copy_videos']:[...common,'copy_plans','copy_plan_items','copy_videos','chat_reminders','conversations','customers','journeys']);
}

function shell(user,providers,users,view,channels){
 const canSee=id=>!channels||channels.has(id);
 const connections=read('connections').filter(c=>canSee(c.id)).map(({accountId,apiVersion,...c})=>user.role==='owner'?{...c,accountId,apiVersion}:c);
 return scopeAccessState({
  snapshotView:view,pageCompact:true,publishingCompact:true,contentFeatures:{snapshot:true,thumbnails:true},
  providers,users,connections,settings:get('settings','general')||{name:'Mộc Workspace',timezone:'Asia/Ho_Chi_Minh'},
  contents:[],publications:[],assets:[],customers:[],conversations:[],messages:[],
  campaigns:read('campaigns'),products:read('products'),mediaCategories:read('media_categories'),
  mediaFavorites:get('settings','media-favorites-'+user.id)?.ids||[]
 },user);
}

function publicationHistory(base,params,filters,publicationBody){
 const {publications,connections}=base;
 const sort=params.get('sort')||'time',direction=params.get('direction')==='1'?1:-1;
 const key=JSON.stringify([base.scopeRevision,filters,sort,direction]);
 const revision=kindsRevision(['publications','connections']);
 const cached=historyCache.get(key,revision);
 if(cached)return cached;
 const history=sortLibraryHistory(publications.filter(p=>libraryMatches({
  at:p.scheduleAt||p.createdAt,status:p.status,providers:[connections.get(p.connectionId)?.provider]
 },{...filters,query:''})),sort,direction);
 const buckets=new Map(),selected=[];
 for(const row of history){
  const p=publicationBody(row.id);
  if(filters.query&&!libraryMatches({text:(p.title||'')+' '+(p.caption||'')},{query:filters.query}))continue;
  const bucket=JSON.stringify([p.connectionId,calendarDayKey(p.scheduleAt||p.createdAt),p.status]);
  const text=contentLabel(p).trim(),caption=p.caption?.trim()||'';
  const captions=buckets.get(bucket)||new Map();
  const labels=captions.get(caption)||{raw:new Set(),normalized:new Set()};
  if(labels.raw.has(text))continue;
  const normalized=text.toLocaleLowerCase('vi');
  if(!labels.normalized.has(normalized))selected.push(compactPublication(p));
  labels.raw.add(text);labels.normalized.add(normalized);
  captions.set(caption,labels);buckets.set(bucket,captions);
  if(selected.length===12)break;
 }
 return historyCache.set(key,revision,selected);
}

function contentPage(base,params){
 const {shell,contents,byContent,connections,assets,assetIndex,previews}=base;
 const filters={from:params.get('from'),to:params.get('to'),query:params.get('q')||'',
  statuses:params.has('statuses')?params.getAll('status'):null,providers:params.has('providers')?params.getAll('provider'):null};
 const selectedChannels=filters.providers?shell.connections.filter(ch=>filters.providers.includes(ch.provider)):shell.connections;
 const fullContents=new Map(),fullPublications=new Map();
 const full=(cache,kind,id)=>{
  if(!cache.has(id))cache.set(id,get(kind,id));
  return cache.get(id);
 };
 const contentBody=id=>full(fullContents,'contents',id);
 const publicationBody=id=>full(fullPublications,'publications',id);
 const dates={...filters,providers:null,statuses:null,query:''};
 const candidates=contents.filter(c=>{
  if(!libraryMatches({at:c.createdAt},dates))return false;
  const jobs=byContent.get(c.id)||[];
  const scoped=filters.providers?jobs.filter(p=>filters.providers.includes(connections.get(p.connectionId)?.provider)):jobs;
  const providers=[...(c.channels||[]),...jobs.map(p=>p.connectionId)].map(id=>connections.get(id)?.provider);
  const status=contentState(c,scoped),base={status,providers,at:c.createdAt};
  if(!libraryMatches(base,{providers:filters.providers}))return false;
  const warning=filters.statuses?.includes('warning')&&libraryStatus(status)==='draft'&&contentWarnings(contentBody(c.id),selectedChannels,jobs).length>0;
  if(!libraryMatches({...base,warning},{statuses:filters.statuses}))return false;
  return !filters.query||libraryMatches({text:(c.title||'')+' '+(contentBody(c.id)?.caption||'')},{query:filters.query});
 });
 const columns=Math.min(12,Math.max(1,Math.floor(Number(params.get('columns')))||8));
 const {items,page,pages,total}=libraryPage(contentGroups(candidates).flatMap(g=>g.items),Math.floor(Number(params.get('page')))||0,columns);
 const selectedHistory=publicationHistory(base,params,filters,publicationBody);
 const cards=[],cardJobs=[];
 for(const item of items){
  const c=contentBody(item.id),jobs=byContent.get(c.id)||[],sourcePreview=sourcePreviewFor(c,previews)||c.sourcePreview;
  const warnings=contentWarnings(c,shell.connections,jobs);
  const labelJobs=meaningfulText(c.caption)||meaningfulText(c.title)?[]:jobs.map(p=>publicationBody(p.id));
  cards.push({...fields(c,'id title status type color assets channels createdAt scheduleAt version'),
   listLabel:short(contentLabel({...c,sourcePreview},labelJobs)),listStatus:contentState(c,jobs),listWarnings:warnings,
   sourcePreview:sourcePreview?.thumbnail?{thumbnail:sourcePreview.thumbnail}:undefined});
  cardJobs.push(...jobs);
 }
 const jobs=[...new Map([...cardJobs,...selectedHistory].map(p=>[p.id,p])).values()].map(p=>({
  ...compactPublication(p),
  listIssues:p.status==='scheduled'||p.textRuleBlocked?platformTextIssues(connections.get(p.connectionId)?.provider,publicationBody(p.id)):[]
 }));
 const assetIds=new Set([...cards,...jobs].flatMap(row=>row.assets||[]));
 const visibleAssets=[...new Map([...assets,...[...assetIds].map(id=>assetIndex.get(id)).filter(Boolean)].map(a=>[a.id,a])).values()];
 return {...shell,contents:cards,publications:jobs,assets:visibleAssets.map(assetRow),contentPage:{page,pages,total,ids:cards.map(c=>c.id),historyIds:selectedHistory.map(p=>p.id)}};
}

function buildBase(view,user,options,allowed){
 const page=shell(user,options.providers,options.users,view,allowed);
 const canPublish=options.canPublish;
 const publications=canPublish?catalog('publications').filter(r=>publicationVisible(r,allowed)):[];
 const contents=canPublish?catalog('contents').filter(r=>contentVisible(r,allowed)):[];
 const assets=read('assets').filter(a=>assetVisible(a,allowed));
 const picker=pickerAssets(assets);
 page.assets=picker.map(assetRow);
 if(view==='calendar'){
  const reminders=read('chat_reminders');
  const ids=new Set(reminders.map(row=>row.conversationId));
  const scopedChats=read('conversations').filter(c=>!allowed||allowed.has(c.connectionId));
  const chat={connections:page.connections,conversations:scopedChats.filter(c=>ids.has(c.id)&&!c.deletedAt),messages:[]};
  filterDisconnectedChats(chat);
  const conversations=new Map(chat.conversations.map(c=>[c.id,c]));
  const customerIds=new Set(scopedChats.map(c=>c.customerId));
  if(allowed)for(const journey of read('journeys'))if(journey.assignee===user.id)customerIds.add(journey.customerId);
  const customers=new Map(read('customers').filter(c=>!allowed||c.createdBy===user.id||customerIds.has(c.id)).map(c=>[c.id,c.name]));
  const rows=reminders.filter(r=>conversations.has(r.conversationId));
  const copy=canPublish?copyStateSummary(user.id,read):{};
  const events=calendarEvents({...copy,contents,publications,chat_reminders:rows,conversations:chat.conversations});
  const days=new Map();
  for(const row of events){
   const day=calendarDayKey(row.at),items=days.get(day)||[];
   items.push({...fields(row,'id contentId publicationId title at scheduleAt type planId channels eventKey status conversationId customerId actor assignee assigneeIds'),
    ...(row.type==='call'?{customerName:customers.get(row.customerId),conversationKind:conversations.get(row.conversationId)?.kind}:{} )});
   days.set(day,items);
  }
  const visibleChats=scopeAccessState({conversations:chat.conversations},user).conversations;
  return {shell:page,days,conversations:new Map(visibleChats.map(c=>[c.id,conversationListRow(c)]))};
 }
 const byContent=new Map();
 for(const job of publications){const jobs=byContent.get(job.contentId)||[];jobs.push(job);byContent.set(job.contentId,jobs);}
 return {shell:page,scopeRevision:options.scopeRevision,contents,publications,byContent,connections:new Map(page.connections.map(ch=>[ch.id,ch])),
  assets:picker,assetIndex:new Map(assets.map(a=>[a.id,a])),previews:copyPreviewIndex(user.id)};
}

export function publishingPage(view,user,params,options){
 const {sourceRevision,snapshotRevision,scopeRevision,allowed}=options;
 const baseKey=view+':'+scopeRevision;
 const key=baseKey+':'+params;
 const hit=resultCache.get(key,snapshotRevision);
 if(hit)return hit;
 let base=baseCache.get(baseKey,sourceRevision);
 if(!base)base=baseCache.set(baseKey,sourceRevision,buildBase(view,user,options,allowed));
 let result;
 if(view==='content')result=contentPage(base,params);
 else{
  const calendarItems=[...base.days].flatMap(([day,items])=>day>=params.get('from')&&day<params.get('to')?items:[]);
  const ids=new Set(calendarItems.map(row=>row.conversationId).filter(Boolean));
  result={...base.shell,calendarItems,conversations:[...ids].map(id=>base.conversations.get(id)).filter(Boolean)};
 }
 return resultCache.set(key,snapshotRevision,result);
}

export function publishingDetail(user,kind,id){
 const channels=permittedChannels(user);
 if(kind==='media')return {assets:read('assets').filter(a=>assetVisible(a,channels)&&eligibleAsset(a)).map(assetRow)};
 if(kind==='jobs')return {publications:catalog('publications').filter(row=>publicationVisible(row,channels)).map(row=>fields(row,'id title connectionId scheduleAt status'))};
 const publication=kind==='publications'?get('publications',id):null;
 const contentId=kind==='contents'?id:publication?.contentId;
 let content=get('contents',contentId);
 if(content&&!contentVisible(content,channels))content=null;
 if(kind==='contents'&&!content||kind==='publications'&&(!publication||!publicationVisible(publication,channels)))throw Object.assign(Error('Không tìm thấy nội dung.'),{status:404});
 if(content&&(content.sourceCopyId||content.sourceVideoKey)){const preview=sourcePreviewFor(content,copyPreviewIndex(user.id));if(preview)content={...content,sourcePreview:preview,...(!content.copyReady&&preview.mediaTypes?{sourceMediaTypes:preview.mediaTypes}:{} )};}
 const publications=kind==='contents'?relatedPublications.all(id).map(r=>({...JSON.parse(r.data),id:r.id,version:r.version})).filter(p=>publicationVisible(p,channels)):[publication];
 const assets=[...new Set([content,...publications].flatMap(row=>[...(row?.assets||[]),...(row?.autoComment?.assetIds||[])]))].map(id=>get('assets',id)).filter(a=>a&&assetVisible(a,channels));
 return {contents:content?[content]:[],publications,assets};
}
