import {reupText} from './reup-text.js';

const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const privacyLabels={PUBLIC_TO_EVERYONE:'Mọi người',MUTUAL_FOLLOW_FRIENDS:'Bạn bè theo dõi lẫn nhau',FOLLOWER_OF_CREATOR:'Người theo dõi',SELF_ONLY:'Chỉ mình tôi'};
const brandedPolicy='https://www.tiktok.com/legal/page/global/bc-policy/en';
const musicPolicy='https://www.tiktok.com/legal/page/global/music-usage-confirmation/en';
const policyLink=(url,label)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
const checkbox=(key,label,disabled=false)=>`<label><input type="checkbox" data-tiktok-key="${key}" ${disabled?'disabled':''}> ${label}</label>`;

function reviewHTML(content,channel,review) {
 const c=review.creator,caption=reupText(content,'tiktok',content.variants?.[channel.id]||{}).caption;
 const privacy=c?.privacy.filter(key=>privacyLabels[key])||[];
 const direct=!!(c?.nickname&&privacy.length&&c.maxDuration&&review.duration<=c.maxDuration);
 return `<fieldset class="tiktok-destination" data-tiktok-channel="${escape(channel.id)}">
 <legend>${escape(c?.nickname||review.accountName)}${c?.username?' · @'+escape(c.username):''}</legend>
 ${c?.avatar?`<img class="avatar" src="${escape(c.avatar)}" alt="" referrerpolicy="no-referrer">`:''}
 <video controls playsinline preload="metadata" src="${escape(review.videoUrl)}" aria-label="Xem trước video TikTok"></video>
 <div class="tiktok-modes" role="group" aria-label="Cách gửi video">
 <label><input type="radio" name="tiktok_mode_${escape(channel.id)}" value="direct" ${direct?'':'disabled'}> Đăng trực tiếp TikTok</label>
 <label><input type="radio" name="tiktok_mode_${escape(channel.id)}" value="inbox" ${review.inbox?'':'disabled'}> Gửi nháp TikTok</label></div>
 ${!review.inbox?'<p class="help-text">Cần kết nối lại và cấp quyền video.upload để gửi nháp.</p>':''}
 ${!direct?`<p class="help-text">${escape(review.creatorError||(c?.maxDuration&&review.duration>c.maxDuration?'Video vượt giới hạn '+c.maxDuration+' giây của tài khoản.':'TikTok chưa cung cấp cài đặt đăng trực tiếp.'))}</p>`:''}
 <p class="help-text" data-tiktok-inbox hidden>Chủ kênh mở thông báo trong Hộp thư TikTok để hoàn tất chỉnh sửa và đăng. TikTok giới hạn 5 nháp đang chờ trong 24 giờ.</p>
 <div data-tiktok-direct hidden>
 <label>Quyền riêng tư<select class="input" data-tiktok-privacy><option value="">Chọn quyền riêng tư</option>${privacy.map(key=>`<option value="${key}" ${review.sandbox&&key!=='SELF_ONLY'?'disabled':''}>${privacyLabels[key]}</option>`).join('')}</select></label>
 ${review.sandbox?'<p class="help-text">TikTok Sandbox chỉ cho phép “Chỉ mình tôi”.</p>':''}
 <div class="tiktok-options" role="group" aria-label="Cho phép tương tác">
 ${checkbox('comment','Bình luận',c?.commentDisabled)}${checkbox('duet','Duet',c?.duetDisabled)}${checkbox('stitch','Stitch',c?.stitchDisabled)}
 </div>
 ${checkbox('commercial','Khai báo nội dung thương mại')}
 <div class="tiktok-options" data-tiktok-commercial hidden>${checkbox('brandOrganic','Thương hiệu của bạn')}${checkbox('brandContent','Thương hiệu bên thứ ba')}</div>
 <p class="help-text" data-tiktok-disclosure hidden></p>
 <p class="help-text" data-tiktok-branded hidden>Nội dung quảng bá thương hiệu bên thứ ba cần quyền hiển thị ngoài “Chỉ mình tôi”.</p>
 ${checkbox('aigc','Video được tạo bằng AI')}
 <p class="tiktok-caption">${escape(caption)}</p>
 <p class="help-text">Có thể sửa chú thích trong ô nội dung bài viết. TikTok có thể cần vài phút để xử lý video.</p>
 </div>
 <p class="help-text">${policyLink('https://www.tiktok.com/community-guidelines','Nguyên tắc cộng đồng TikTok')} · ${policyLink(brandedPolicy,'Chính sách nội dung thương mại')}</p>
 <label><input type="checkbox" data-tiktok-key="confirmed"> Tôi có quyền chia sẻ video này, đồng ý gửi đến tài khoản đã chọn và chấp nhận ${policyLink(musicPolicy,'Điều khoản sử dụng âm nhạc TikTok')}<span data-tiktok-branded hidden> và ${policyLink(brandedPolicy,'Chính sách nội dung thương mại TikTok')}</span>.</label>
 </fieldset>`;
}

export function tiktokReviewUI(box,content,channels,reviews,submit) {
 box.innerHTML=`<section class="tiktok-review" tabindex="-1"><h3>Kiểm tra video TikTok</h3>${channels.map((ch,i)=>reviewHTML(content,ch,reviews[i])).join('')}
 <button type="button" class="btn primary" data-tiktok-submit disabled>Xác nhận gửi TikTok</button></section>`;
 for(const [i,field] of [...box.querySelectorAll('[data-tiktok-channel]')].entries()){
  const creator=reviews[i].creator;
  const get=key=>field.querySelector('[data-tiktok-key="'+key+'"]');
  const privacy=field.querySelector('[data-tiktok-privacy]');
  field.addEventListener('change',event=>{
   const mode=field.querySelector('input[type=radio]:checked')?.value;
   const commercial=get('commercial').checked, branded=commercial&&get('brandContent').checked;
   const disclosure=field.querySelector('[data-tiktok-disclosure]');
   disclosure.hidden=!(mode==='direct'&&commercial);
   disclosure.textContent=branded?'TikTok sẽ gắn nhãn “Quan hệ đối tác trả phí”.':get('brandOrganic').checked?
    'TikTok sẽ gắn nhãn “Nội dung quảng bá”.':'Chọn thương hiệu của bạn, thương hiệu bên thứ ba hoặc cả hai.';
   field.querySelector('[data-tiktok-inbox]').hidden=mode!=='inbox';
   field.querySelector('[data-tiktok-direct]').hidden=mode!=='direct';
   field.querySelector('[data-tiktok-commercial]').hidden=!commercial;
   for(const el of field.querySelectorAll('[data-tiktok-branded]'))el.hidden=!(mode==='direct'&&branded);
   const privateOption=privacy.querySelector('option[value=SELF_ONLY]');
   if(privateOption)privateOption.disabled=branded;
   if(branded&&privacy.value==='SELF_ONLY')privacy.value='';
   for(const key of ['duet','stitch']){
    get(key).disabled=creator?.[key+'Disabled']||privacy.value==='SELF_ONLY';
    if(get(key).disabled)get(key).checked=false;
   }
   if(event.target!==get('confirmed'))get('confirmed').checked=false;
   const modes=[...box.querySelectorAll('[data-tiktok-channel]')].map(row=>row.querySelector('input[type=radio]:checked')?.value);
   const button=box.querySelector('[data-tiktok-submit]');
   try{readTikTokReview(box);button.disabled=false;}catch{button.disabled=true;}
   button.textContent=modes.every(v=>v==='inbox')?'Xác nhận gửi nháp TikTok':modes.every(v=>v==='direct')?'Xác nhận đăng trực tiếp TikTok':'Xác nhận gửi TikTok';
  });
 }
 box.querySelector('[data-tiktok-submit]').onclick=submit;
 box.scrollIntoView({block:'nearest'});
 box.querySelector('section').focus({preventScroll:true});
}

export function readTikTokReview(box) {
 const result={};
 for(const field of box.querySelectorAll('[data-tiktok-channel]')){
  const read=key=>{const el=field.querySelector('[data-tiktok-key="'+key+'"]');return el.checked&&!el.disabled;};
  const mode=field.querySelector('input[type=radio]:checked')?.value, privacy=field.querySelector('[data-tiktok-privacy]').value;
  if(!mode)throw Error('Chọn đăng trực tiếp hoặc gửi nháp cho từng kênh TikTok.');
  if(mode==='direct'&&!privacy)throw Error('Chọn quyền riêng tư của video TikTok.');
  const commercial=read('commercial'),brandContent=commercial&&read('brandContent'),brandOrganic=commercial&&read('brandOrganic');
  if(mode==='direct'&&commercial&&!brandContent&&!brandOrganic)throw Error('Chọn loại nội dung thương mại.');
  if(!read('confirmed'))throw Error('Đánh dấu đồng ý gửi video cho từng tài khoản TikTok.');
  result[field.dataset.tiktokChannel]={mode,privacy,brandContent,brandOrganic,confirmed:true,
   comment:read('comment'),duet:read('duet'),stitch:read('stitch'),aigc:read('aigc')};
 }
 return result;
}
