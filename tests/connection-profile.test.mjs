import test from 'node:test';import assert from 'node:assert/strict';
import {connectionIdentity,connectionProfileURL} from '../public/connection-profile.js';
test('channel profile navigation preserves verified HTTPS profiles and uses account-specific URLs',()=>{
 assert.equal(connectionProfileURL({provider:'facebook',accountId:'12345'}),'https://www.facebook.com/profile.php?id=12345');
 assert.equal(connectionProfileURL({provider:'instagram',expectedAccount:'@faceyoga.megaphuong'}),'https://www.instagram.com/faceyoga.megaphuong/');
 assert.equal(connectionProfileURL({provider:'youtube',accountId:'UCtest123'}),'https://www.youtube.com/channel/UCtest123');
 assert.equal(connectionProfileURL({provider:'mastodon',expectedAccount:'@faceyoga@mastodon.social'}),'https://mastodon.social/@faceyoga');
 assert.equal(connectionProfileURL({provider:'blogger',profileUrl:'https://example.blogspot.com/'}),'https://example.blogspot.com/');
 assert.equal(connectionProfileURL({provider:'facebook',profileUrl:'javascript:alert(1)'}),'https://www.facebook.com/');
 assert.equal(connectionProfileURL({provider:'facebook',profileUrl:'http://example.test'}),'https://www.facebook.com/');
});

test('TikTok account identity is available from saved profile fields without a connection check',()=>{
 const channel={provider:'tiktok',name:'TikTok',remoteName:'Tài khoản QA',accountId:'opaque-test-id',profileUrl:'https://www.tiktok.com/@fixture.handle'};
 assert.deepEqual(connectionIdentity(channel,'TikTok'),{name:'Tài khoản QA',handle:'@fixture.handle',account:'@fixture.handle',label:'TikTok · Tài khoản QA · @fixture.handle'});
 const configured={...channel,remoteName:'',name:'Tài khoản QA @fixture.handle',profileUrl:''};
 assert.equal(connectionIdentity(configured,'TikTok').label,'TikTok · Tài khoản QA · @fixture.handle');
 assert.equal(connectionProfileURL(configured),'https://www.tiktok.com/@fixture.handle');
 assert.equal(connectionIdentity({...channel,profileUrl:'',expectedAccount:channel.accountId},'TikTok').account,'');
});
