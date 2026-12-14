import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {Readable,Writable} from 'node:stream';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir=mkdtempSync(join(tmpdir(),'publishing-pages-'));
process.env.DATA_DIR=dir;
process.env.PLAN_REMOTE_CATALOG='0';
delete process.env.SUPABASE_URL;
const {db,put,remove}=await import('../server/store.mjs');
const {calendarEvents}=await import('../public/calendar-model.js');
after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});

for(const [id,role] of [['owner','owner'],['editor','editor']]){
 db.prepare('INSERT INTO users VALUES(?,?,?,?,?,1)').run(id,id+'@example.test',id,role,'unused');
 const token=createHash('sha256').update(id).digest('hex');
 db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(token,id,'csrf-'+id,Date.now()+60000);
}
async function request(url,{user='owner',status=200}={}){
 const req=Object.assign(Readable.from([]),{method:'GET',url,headers:{cookie:'hub_session='+user},socket:{remoteAddress:'fixture'}});
 let code;
 const chunks=[],headers=new Map();
 const res=Object.assign(new Writable({write(chunk,encoding,done){chunks.push(chunk);done();}}),{
  req,writeHead(value){code=value;},setHeader(key,value){headers.set(key,value);},getHeader(key){return headers.get(key);}
 });
 const done=new Promise(resolve=>res.once('finish',resolve));
 await serve(req,res);
 await done;
 const data=JSON.parse(Buffer.concat(chunks));
 assert.equal(code,status,data.error);
 return data;
}

const caption='Caption '.repeat(100)+'needle beyond the card preview';
const stamp='2026-12-05T16:50:00Z';
put('connections',{id:'visible',provider:'facebook',name:'Visible',status:'connected',mode:'demo'});
put('connections',{id:'hidden',provider:'instagram',name:'Hidden',status:'connected',mode:'demo'});
put('team_members',{userId:'editor',teamId:'publishing-team'});
put('channel_teams',{connectionId:'visible',teamId:'publishing-team'});
put('assets',{id:'cover',name:'Cover',type:'image',url:'/uploads/cover.jpg',scopes:['post'],privateMetadata:'omit'});
put('assets',{id:'hidden-asset',name:'Hidden',type:'image',connectionId:'hidden',scopes:['post']});
for(let i=0;i<7;i++)put('contents',{id:'item-'+i,title:'Post '+i,caption:i===0?caption:'Content '+i,createdAt:stamp,
 channels:['visible'],assets:['cover'],scheduleAt:stamp,variants:{visible:{caption:'Full editable variant'}}});
put('contents',{id:'hidden-content',title:'Hidden',caption:'Hidden caption',createdAt:stamp,channels:['hidden']});
put('contents',{id:'month-edge',title:'Month edge',caption:'Next day',createdAt:'2026-12-05T17:00:00Z',channels:['visible']});
put('publications',{id:'job',contentId:'item-0',connectionId:'visible',status:'scheduled',caption,assets:['cover'],providerData:'omit'});
put('publications',{id:'hidden-job',contentId:'hidden-content',connectionId:'hidden',status:'scheduled',scheduleAt:stamp});
put('customers',{id:'person',name:'QA customer'});
put('conversations',{id:'chat',connectionId:'visible',customerId:'person',kind:'message'});
put('chat_reminders',{id:'appointment',conversationId:'chat',customerId:'person',actor:'owner',dueAt:stamp,status:'pending',title:'QA appointment'});
put('chat_reminders',{id:'next-appointment',conversationId:'chat',customerId:'person',dueAt:'2026-12-05T17:00:00Z',status:'done',title:'Next day'});
const list='/api/state?view=content&list=1&columns=1';
const range='/api/state?view=calendar&list=1&from=2026-12-05&to=2026-12-06';

const {server}=await import('../server/index.mjs');
const serve=server.listeners('request')[0];

test('content pagination, full-caption search, revision validation, and scoped editing',async()=>{
 const filtered=list+'&from=2026-12-05&to=2026-12-05';
 const first=await request(filtered,{user:'editor'});
 assert.equal(first.contentPage.total,7);
 assert.deepEqual(first.contentPage.ids,['item-0','item-1','item-2']);
 assert.equal(first.contents[0].caption,undefined);
 assert.equal(first.contents[0].listStatus,'scheduled');
 assert.equal(first.contents[0].listLabel.length,320);
 assert.equal(first.assets[0].privateMetadata,undefined);
 assert.equal((await request(filtered+'&since='+first.snapshotRevision,{user:'editor'})).unchanged,true);
 const search=await request(filtered+'&q=needle%20beyond',{user:'editor'});
 assert.deepEqual(search.contentPage.ids,['item-0']);
 const next=await request(filtered+'&page=1',{user:'editor'});
 assert.deepEqual(next.contentPage.ids,['item-3','item-4','item-5']);
 const detail=await request('/api/contents/item-0/detail',{user:'editor'});
 assert.equal(detail.contents[0].caption,caption);
 assert.equal(detail.contents[0].variants.visible.caption,'Full editable variant');
 assert.equal(detail.publications[0].caption,caption);
 assert.equal((await request('/api/publications/job/detail',{user:'editor'})).publications[0].caption,caption);
 await request('/api/contents/hidden-content/detail',{user:'editor',status:403});
 await request('/api/publications/hidden-job/detail',{user:'editor',status:403});
 await request(list,{user:'unknown',status:401});
 const media=await request('/api/contents/media',{user:'editor'});
 assert.deepEqual(media.assets.map(a=>a.id),['cover']);
 assert.equal((await request('/api/state?view=content',{user:'editor'})).contents.find(c=>c.id==='item-0').caption,caption);
});

test('calendar uses Vietnam date boundaries and preserves event grouping and links',async()=>{
 const before=await request(range);
 const legacy=await request('/api/state?view=calendar');
 const expected=calendarEvents(legacy).filter(row=>row.at===stamp).map(row=>row.eventKey);
 assert.deepEqual(before.calendarItems.map(row=>row.eventKey),expected);
 const reminder=before.calendarItems.find(row=>row.id==='appointment');
 assert.equal(reminder.customerName,'QA customer');
 assert.equal(reminder.conversationKind,'message');
 assert.equal(reminder.actor,'owner');
 assert.equal(before.calendarItems.find(row=>row.contentId==='item-0').status,'scheduled');
 assert.equal(before.calendarItems.find(row=>row.id==='next-appointment'),undefined);
 assert.deepEqual(before.contents,[]);
 assert.equal((await request(range+'&since='+before.snapshotRevision)).unchanged,true);
 put('publications',{id:'job',contentId:'item-0',connectionId:'visible',status:'failed',caption});
 const updated=await request(range+'&since='+before.snapshotRevision);
 assert.notEqual(updated.snapshotRevision,before.snapshotRevision);
 assert.equal(updated.calendarItems.find(row=>row.contentId==='item-0').status,'failed');
 remove('publications','job');
 const removed=await request(range);
 assert.equal(removed.calendarItems.some(row=>row.contentId==='item-0'),false);
 const editor=await request(range,{user:'editor'});
 assert.equal(editor.calendarItems.some(row=>row.publicationId==='hidden-job'),false);
 await request('/api/state?view=calendar&list=1&from=2026-02-31&to=2026-03-10',{status:400});
});
