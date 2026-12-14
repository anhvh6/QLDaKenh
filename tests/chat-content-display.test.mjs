import test from 'node:test';import assert from 'node:assert/strict';import {renderChatText,messageLinks} from '../public/chat-text-content.js';import {mkdirSync,mkdtempSync} from 'node:fs';import {resolve,join} from 'node:path';mkdirSync('test-data',{recursive:true});process.env.DATA_DIR=mkdtempSync(join(resolve('test-data'),'chat-display-'));const {parseLinkMetadata,linkPreview}=await import('../server/chat-link-preview.mjs');import {richMessage} from '../public/chat-message-rich.js';
test('mentions use nickname colors, omit @ and preserve surrounding text and emails',()=>{const S={customers:[{id:'p',name:'Khách'}],conversations:[{id:'person',threadType:0,connectionId:'z',externalUserId:'u',customerId:'p'}],connections:[{id:'z'}],chatNameSettings:{rules:[{id:'m',condition:'manual',color:'#6941c6',enabled:true}]},chatPlanSummaries:[]};S.customers[0].chatStatusIds=['m'];const c={connectionId:'z',group:{members:[{id:'u',name:'Đặng Thị Lệ Hằng'}]}};const text='@Đặng Thị Lệ Hằng sao mà lại chơi sword';const html=renderChatText({text,mentions:[{uid:'u',pos:0,len:17}]},S,c);assert.ok(!html.includes('@Đặng'));assert.ok(html.includes('sao mà lại chơi sword'));assert.ok(html.includes('chat-mentioned-name'));assert.ok(html.includes('#6941c6'));const fallback=renderChatText({text},S,c);assert.ok(!fallback.includes('@Đặng'));assert.equal(renderChatText({text:'mail@Đặng Thị Lệ Hằng'},S,c),'mail@Đặng Thị Lệ Hằng');assert.equal(renderChatText({text:'<script>alert(1)</script>'},S,c),'&lt;script&gt;alert(1)&lt;/script&gt;');});
test('video has no open-video label and image markup remains available to the viewer',()=>{const html=richMessage({text:'',attachments:[{type:'video',url:'https://example.test/a.mp4'}]});assert.ok(html.includes('<video'));assert.ok(!html.includes('Mở video'));assert.ok(richMessage({attachments:[{type:'image',url:'https://example.test/a.jpg'}]}).includes('<img'));});
test('link metadata supports either attribute order and safely resolves the page image',()=>{const m=parseLinkMetadata(`<title>Fallback</title><meta content="Trang &amp; ảnh" property="og:title"><meta property='og:image' content='/preview.jpg'><meta name="description" content="Mô tả">`,'https://example.com/page');assert.equal(m.title,'Trang & ảnh');assert.equal(m.image,'https://example.com/preview.jpg');assert.equal(m.description,'Mô tả');assert.equal(parseLinkMetadata('<meta property="og:image" content="javascript:alert(1)">','https://example.com').image,'');assert.deepEqual(messageLinks({text:'Xem https://example.com/page. và https://example.com/page.'}),['https://example.com/page']);assert.deepEqual(messageLinks({text:'https://'}),[]);});
test('link preview cannot fetch a URL absent from the message or a private target',async()=>{await assert.rejects(linkPreview({text:'Xin chào'},'https://example.com'),/không có/);await assert.rejects(linkPreview({text:'https://127.0.0.1/x'},'https://127.0.0.1/x'));});

test('chat attachment image load preserves the img and error turns its original link into a fallback',async()=>{
 const url='https://example.test/a.jpg?expires=1&sig=test';
 const html=richMessage({text:'[image]',attachments:[{type:'image',url}]});
 assert.match(html,/<a class="chat-attachment chat-image-loading" target="_blank" rel="noopener noreferrer" href="https:\/\/example.test\/a.jpg\?expires=1&amp;sig=test">/);
 assert.match(html,/<img [^>]+loading="lazy" referrerpolicy="no-referrer">/);
 assert.doesNotMatch(html,/\[image\]/);

 const handlers=new Map();
 globalThis.document={addEventListener(type,handler,capture){handlers.set(type,{handler,capture});}};
 try{
  await import('../public/chat-content-ui.js');
  for(const type of ['load','error']){
   const {handler,capture}=handlers.get(type),classes=new Set(['chat-image-loading']);
   const link={href:url,classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}};
   const img={parentElement:link,matches:selector=>selector==='.chat-image-loading > img'};
   assert.equal(capture,true);
   handler({type,target:img});
   assert.equal(link.href,url);
   assert.equal(classes.has('chat-image-loading'),false);
   assert.equal(classes.has('chat-image-unavailable'),type==='error');
   assert.equal(link.textContent,type==='error'?'Ảnh không tải được — mở liên kết gốc':undefined);
  }
 }finally{delete globalThis.document;}
});
