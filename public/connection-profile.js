function tiktokHandle(c){
 const names=[c.name,c.remoteName].map(value=>String(value||'').trim());
 const saved=[c.handle,c.expectedAccount].map(value=>String(value||'').trim()).find(value=>/^@?[\w.]+$/.test(value)&&value!==String(c.accountId||''));
 let profileHandle='';
 try{
  const url=new URL(c.profileUrl);
  if(['www.tiktok.com','tiktok.com'].includes(url.hostname))profileHandle=url.pathname.match(/^\/@([\w.]+)\/?$/)?.[1]||'';
 }catch{}
 const handle=saved||profileHandle||names.map(name=>name.match(/(?:^|\s)@([\w.]+)$/)?.[1]).find(Boolean);
 return handle?'@'+handle.replace(/^@/,''):'';
}

export function connectionProfileURL(c){
 try{const u=new URL(c.profileUrl);if(u.protocol==='https:')return u.href;}catch{}
 const id=String(c.accountId||'').trim(),account=String(c.expectedAccount||c.handle||'').replace(/^@/,'').trim();
 const handle=account||id;
 if(c.provider==='facebook'&&/^\d+$/.test(id))return 'https://www.facebook.com/profile.php?id='+id;
 if(c.provider==='youtube'&&/^UC[\w-]+$/.test(id))return 'https://www.youtube.com/channel/'+encodeURIComponent(id);
 if(c.provider==='bluesky'&&handle)return 'https://bsky.app/profile/'+encodeURIComponent(handle);
 if(c.provider==='mastodon'&&handle){const [name,host='mastodon.social']=handle.split('@');if(/^[a-z0-9.-]+$/i.test(host))return 'https://'+host+'/@'+encodeURIComponent(name);}
 if(c.provider==='instagram'&&account)return 'https://www.instagram.com/'+encodeURIComponent(account)+'/';
 if(c.provider==='threads'&&account)return 'https://www.threads.com/@'+encodeURIComponent(account);
 if(c.provider==='tiktok'){
  return 'https://www.tiktok.com/'+tiktokHandle(c);
 }
 if(c.provider==='x'&&account)return 'https://x.com/'+encodeURIComponent(account);
 if(c.provider==='tumblr'&&handle)return 'https://www.tumblr.com/'+encodeURIComponent(handle);
 if(c.provider==='reddit'&&account)return 'https://www.reddit.com/user/'+encodeURIComponent(account.replace(/^u\//,''))+'/';
 return ({facebook:'https://www.facebook.com/',instagram:'https://www.instagram.com/',threads:'https://www.threads.com/',youtube:'https://www.youtube.com/',x:'https://x.com/',blogger:'https://www.blogger.com/',devto:'https://dev.to/',zalo_personal:'https://chat.zalo.me/',zalo:'https://oa.zalo.me/',google_drive:'https://drive.google.com/',meta_business:'https://business.facebook.com/',google_business:'https://business.google.com/'})[c.provider]||'';
}

export function connectionIdentity(c, platform){
 const savedName=String(c.name||'').trim(),remoteName=String(c.remoteName||'').trim();
 const handle=c.provider==='tiktok'?tiktokHandle(c):String(c.expectedAccount||'').trim()||String(c.handle||'').trim()||[savedName,remoteName].find(name=>name.startsWith('@'))||'';
 const isSpecific=name=>name&&![platform,c.provider].some(label=>name.toLowerCase()===String(label||'').toLowerCase());
 const names=c.provider==='tiktok'?[remoteName,savedName].map(name=>name.replace(/\s+@[\w.]+$/,'')):[savedName,remoteName];
 const name=names.find(name=>isSpecific(name)&&(c.provider!=='tiktok'||name!==handle))||handle||savedName||remoteName||platform;
 const account=handle||(c.provider==='tiktok'?'':String(c.accountId||'').trim());
 return {name,handle,account,label:[platform,name===platform?'':name,account===name?'':account].filter(Boolean).join(' · ')};
}
