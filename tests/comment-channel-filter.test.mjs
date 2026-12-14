import test from 'node:test';
import assert from 'node:assert/strict';
import {commentChannels,toggleCommentChannel,commentChannelPicker,commentChannelHealth,commentSyncWarning} from '../public/comment-channel-filter.js';
const channels=[{id:'a',provider:'facebook',name:'Page',remoteName:'Page A',status:'connected'},{id:'b',provider:'instagram',name:'B',status:'connected'}];
test('comment channel selection supports all, none, single and multiple connected comment channels',()=>{
 assert.deepEqual(commentChannels([...channels,{id:'off',provider:'facebook',status:'disconnected'},{id:'chat',provider:'zalo_personal',status:'connected'}]),channels);
 assert.deepEqual(toggleCommentChannel(null,channels,'a',false),['b']);
 assert.deepEqual(toggleCommentChannel(['b'],channels,'b',false),[]);
 assert.deepEqual(toggleCommentChannel([],channels,'a',true),['a']);
 assert.equal(toggleCommentChannel(['a'],channels,'b',true),null);
 assert.equal(toggleCommentChannel([],channels,'all',true),null);
 assert.deepEqual(toggleCommentChannel(null,channels,'all',false),[]);
});
test('channel picker uses exact names and safely escapes channels',()=>{
 const html=commentChannelPicker(channels,['a'],true);assert.match(html,/Page A/);assert.match(html,/data-comment-channel="a" checked/);assert.match(html,/open/);
 const unsafe=commentChannelPicker([{...channels[0],remoteName:'<script>bad</script>'}],null);assert.doesNotMatch(unsafe,/<script>/);
});

test('channel dropdown shows platform, channel and sync errors without a separate status panel',()=>{
 const html=commentChannelPicker(channels,null,false,[{id:'a',status:'error',error:'Token <expired>',supported:true},{id:'b',status:'ready',supported:true,missingAuthorCount:3}]);
 assert.match(html,/class="social facebook"/);assert.match(html,/Page A/);assert.match(html,/Token &lt;expired&gt;/);assert.match(html,/3 bình luận/);assert.match(html,/comment-filter-check checked/);assert.doesNotMatch(html,/Trạng thái đồng bộ kênh/);
 assert.equal(commentChannelHealth({status:'error',error:'Không có quyền'}).error,true);
 assert.equal(commentChannelHealth({status:'ready',supported:true}).text,'Đã đồng bộ');
});

test('sync warning details retain the full error and show Vietnam time for selected channels',()=>{
 const rows=[
  {id:'a',name:'Page A',status:'error',error:'Token <expired>\n(#190) Invalid OAuth access token.',lastSuccessAt:'2026-12-13T20:30:00.000Z',nextRetryAt:Date.parse('2026-12-14T03:30:00.000Z')},
  {id:'b',name:'Page B',status:'warning',error:'Timeout'},
  {id:'c',name:'Page C',status:'ready'}
 ];
 const warning=commentSyncWarning(rows,['a']),text=warning.details;
 assert.equal(warning.channel,'Page A');
 assert.equal(warning.retry,'10:30');
 assert.equal(commentSyncWarning(rows,null).channel,'Page A +1');
 assert.equal(commentSyncWarning(rows,['b']).retry,'');
 assert.ok(text.includes('Page A\n'+rows[0].error));
 assert.match(text,/Đồng bộ thành công gần nhất · 03:30.*14\/12\/26/);
 assert.match(text,/Thử lại kế tiếp · 10:30.*14\/12\/26/);
 assert.doesNotMatch(text,/Page B|Page C/);
 assert.match(commentSyncWarning(rows,null).details,/Page B\nTimeout\n.*Chưa ghi nhận\n.*Chưa lên lịch/);
 assert.equal(commentSyncWarning(rows,[]),null);
});
