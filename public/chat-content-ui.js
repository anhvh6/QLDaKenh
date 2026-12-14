import {messageLinks} from './chat-text-content.js';
import {safeLink} from './inbox-model.js';

// Image load and error events do not bubble. Capture them for messages added by Chat renders.
function finishChatImage(event){
 const img=event.target;
 if(!img.matches?.('.chat-image-loading > img'))return;
 const link=img.parentElement;
 link.classList.remove('chat-image-loading');
 if(event.type==='error'){
  link.classList.add('chat-image-unavailable');
  link.textContent='Ảnh không tải được — mở liên kết gốc';
 }
}
document.addEventListener('load',finishChatImage,true);
document.addEventListener('error',finishChatImage,true);

const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const previews=new Map(),groupChecked=new Set();let observer;
export function linkPreviewSlots(m){return messageLinks(m).map(url=>{const key=m.id+':'+url,data=previews.get(key);return `<div class="chat-link-preview" data-link-preview="${e(key)}" data-message-id="${e(m.id)}" data-url="${e(url)}">${previewHTML(data||{url,title:new URL(url).hostname})}</div>`;}).join('');}
const previewHTML=p=>`<a href="${e(safeLink(p.url))}" target="_blank" rel="noopener noreferrer">${safeLink(p.image)?`<img src="${e(p.image)}" alt="${e(p.title)}" loading="lazy" referrerpolicy="no-referrer">`:''}<span><strong>${e(p.title)}</strong>${p.description?`<small>${e(p.description)}</small>`:''}<small>${e(p.site||'')}</small></span></a>`;
export function enhanceChatContent(H,c){observer?.disconnect();observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;const el=entry.target,key=el.dataset.linkPreview;observer.unobserve(el);if(previews.has(key))continue;previews.set(key,null);H.api('/chat/messages/'+encodeURIComponent(el.dataset.messageId)+'/link-preview',{method:'POST',body:{url:el.dataset.url}}).then(data=>{previews.set(key,data);const target=document.querySelector('[data-link-preview="'+CSS.escape(key)+'"]');if(target){target.innerHTML=previewHTML(data);target.querySelector('img')?.addEventListener('error',event=>event.target.hidden=true,{once:true});}}).catch(()=>{});}},{root:document.querySelector('.chat-messages'),rootMargin:'100px'});for(const el of document.querySelectorAll('[data-link-preview]'))observer.observe(el);
if(c.threadType===1&&!c.group?.members?.length&&!groupChecked.has(c.id)&&H.state.messages.some(m=>m.conversationId===c.id&&/(^|\s)@/.test(m.text||''))){groupChecked.add(c.id);const ch=H.state.connections.find(ch=>ch.id===c.connectionId);if(ch?.provider==='zalo_personal'&&ch.mode==='api')H.api('/chat/conversations/'+c.id+'/group',{method:'POST',body:{}}).then(result=>{Object.assign(c,result);if(document.querySelector('#reply-form')?.dataset.id===c.id)H.render();}).catch(()=>{});}}
document.addEventListener('click',ev=>{const img=ev.target.closest('.chat-messages .chat-attachment img,.chat-messages .chat-sticker,.chat-media-grid img');if(!img)return;const src=safeLink(img.currentSrc||img.src);if(!src)return;ev.preventDefault();ev.stopImmediatePropagation();document.querySelector('.chat-image-viewer')?.remove();const dialog=document.createElement('dialog');dialog.className='chat-image-viewer';dialog.setAttribute('aria-label','Xem ảnh toàn màn hình');dialog.innerHTML='<button type="button" aria-label="Đóng ảnh">×</button><img src="'+e(src)+'" alt="'+e(img.alt||'Ảnh')+'" referrerpolicy="no-referrer">';document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();},true);
