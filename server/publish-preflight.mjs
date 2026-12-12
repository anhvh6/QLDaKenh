import {reviewedTikTokChoice} from './tiktok-review.mjs';
import {platformTextIssues} from '../public/platform-text-rules.js';
import {reupText} from '../public/reup-text.js';
import {tiktokPublishBlock} from './tiktok-publish-policy.mjs';
import {createHash} from 'node:crypto';
import {reviewPublishText,reviewRulesVersion} from './publish-content-review.mjs';
import {formatHint,formatLabels} from '../public/composer-format.js';
import {copySourceBlock} from './copy-history.mjs';
import { all, get } from './store.mjs';
import { providers } from './connectors.mjs';
import { assertChannel } from './taophacdo.mjs';
import {copyPlanHandoffReady} from './copy-plan-guard.mjs';

// Read-only: validate every destination before any copy download or publication is queued.
export function publicationPreflight(user, content, input = {}, { prepared = false, sourceMedia = null, checkHistory = true } = {}) {
  const issues = [],warnings=[],reviewed=[], add = (channel, message, code='') => {const issue={channelId:channel?.id||'',channel:channel?.remoteName||channel?.name||'Bài viết',message,...(code?{code}:{})};if(!issues.some(i=>i.channelId===issue.channelId&&(code?i.code===code:i.message===message)))issues.push(issue);};
  if (!content) return { ok: false, issues: [{ channel: 'Bài viết', message: 'Không tìm thấy nội dung.' }] };
  const channels = [...new Set(content.channels || [])];
  if (!channels.length) add(null, 'Chọn ít nhất một kênh.');
  if (!String(content.caption || '').trim()&&!['video','image'].includes(content.type)) add(null, 'Nhập nội dung bài đăng.');
  if (!input.immediate && (!Number.isFinite(Date.parse(input.scheduleAt)) || Date.parse(input.scheduleAt) < Date.now() + (prepared ? 0 : 600000)) && !(prepared&&copyPlanHandoffReady(content,input.scheduleAt))) add(null, prepared ? 'Lịch đăng đã qua trong lúc tải. Chọn lại giờ đăng.' : 'Lịch đăng cần cách hiện tại tối thiểu 10 phút.');
  const source = content.sourceCopyId && !content.copyReady ? get('copy_posts', content.sourceCopyId) : null;
  const media = sourceMedia || (source ? source.media || [] : (content.assets || []).map(id => get('assets', id)).filter(a => a && a.active !== false));
  const publications = checkHistory ? all('publications').filter(p => p.contentId === content.id) : [];
  for (const id of channels) {
    const ch = get('connections', id);
    if (!ch) { add(null, 'Kênh đã bị xóa. Hãy chọn lại kênh đăng.'); continue; }
    try { assertChannel(user, id); } catch (error) { add(ch, error.message); continue; }
    const historyBlock=checkHistory?copySourceBlock(content,id):'';if(historyBlock)add(ch,historyBlock,'publication_history');
    const variant = content.variants?.[id] || {}, type = variant.type || content.type;
    const {caption,title}=reupText(content,ch.provider,variant);
    reviewed.push({channelId:id,provider:ch.provider,title,caption,type,media:content.sourceCopyId?{sourceCopyId:content.sourceCopyId}:{assets:content.assets||[],mediaUrl:variant.mediaUrl||content.mediaUrl||''}});
    if(ch.provider!=='tiktok'||input.tiktok?.[id]?.mode!=='inbox')warnings.push(...reviewPublishText({provider:ch.provider,title,caption,reup:!!(content.sourceCopyId||content.sourceVideoKey||content.sourceURL||content.copyPlanId)}).map(w=>({...w,channelId:id,channel:ch.remoteName||ch.name||providers[ch.provider]?.label||ch.provider})));
    const api = ['youtube', 'tiktok'].includes(ch.provider) && ch.status === 'connected' || ch.mode === 'api';
    if (ch.status === 'disconnected' || api && ch.status !== 'connected') add(ch, 'Kênh chưa kết nối thành công.');
    if (!historyBlock&&publications.some(p => p.connectionId === id && ['published', 'demo_published', 'manually_confirmed'].includes(p.status))) add(ch, 'Bài đã đăng trên kênh này. Bỏ chọn kênh để tránh đăng trùng.','publication_history');
    if (!historyBlock&&publications.some(p => p.connectionId===id&&['dispatching', 'processing', 'awaiting_tiktok', 'awaiting_manual', 'unknown'].includes(p.status))) add(ch, 'Bài đang được xử lý hoặc chờ đối soát; chưa thể đăng lại.','publication_history');
    if (type !== 'text' && !media.some(m => m.type === type) && !(variant.mediaUrl || content.mediaUrl)) add(ch, `Thiếu media phù hợp với định dạng ${type}.`);
    if (!api) continue;
    if(ch.provider==='tiktok'&&ch.mode!=='demo'){
      const tiktok=reviewedTikTokChoice(user,content,ch,input);
      if(tiktok.error)add(ch,tiktok.error,'tiktok_review');
      if(!input.tiktok?.[id]){
        const block=tiktokPublishBlock(ch,variant.visibility||content.visibility||'public');
        if(block)add(ch,block,'tiktok_public_access');
      }
      if(tiktok.settings?.mode==='inbox')continue;
    }
    const provider = providers[ch.provider];
    if(ch.provider==='bluesky'&&(variant.visibility||input.visibility||content.visibility)==='private')add(ch,'Bluesky không hỗ trợ bài riêng tư. Chọn công khai trước khi đăng.');
    if (!provider?.publish || !provider.formats.includes(type)) add(ch,formatHint(ch.provider,type)||`API của kênh chưa hỗ trợ định dạng ${formatLabels[type]||type}. Chọn định dạng hoặc kênh khác.`,'post_format');
    if(['mastodon','bluesky','tumblr'].includes(ch.provider)&&type!=='text'){
      const files=media.filter(m=>m.type===type);if(files.length!==1)add(ch,'Kênh này cần đúng một file media đính kèm; không chỉ đường dẫn.');
      if(files.some(m=>Number(m.size)>100*1024*1024))add(ch,'Media vượt giới hạn 100 MB của cổng này.');
    }
    for(const issue of platformTextIssues(ch.provider,{title,caption}))add(ch,issue.message,'text_'+issue.field);
    const limits = { threads: 500, instagram: 2200, x: 280, tiktok: 2200 };
    // TikTok's limit uses UTF-16; Threads counts Unicode code points.
    const count = ch.provider === 'tiktok' || ch.provider === 'x' ? caption.length : Array.from(caption).length;
    if (limits[ch.provider] && count > limits[ch.provider]) add(ch, `Nội dung ${count}/${limits[ch.provider]} ký tự, vượt ${count - limits[ch.provider]} ký tự. Rút gọn nội dung.`, 'text_caption');
    if (ch.provider === 'youtube') {
      if (Array.from(title).length > 100) add(ch, `Tiêu đề ${Array.from(title).length}/100 ký tự. Cần rút gọn tiêu đề.`, 'text_title');
      const bytes = Buffer.byteLength(caption, 'utf8');
      if (bytes > 5000) add(ch, `Mô tả ${bytes}/5000 byte UTF-8. Cần rút gọn nội dung.`, 'text_caption');
      if (/[<>]/.test(title + caption)) add(ch, 'Tiêu đề và mô tả YouTube không được chứa dấu < hoặc >.', 'text_caption');
    }
    const album = type!=='text'&&(!!source || content.copyReady);
    if (album && media.length > 1 && !['facebook', 'instagram', 'threads'].includes(ch.provider)) add(ch, 'Kênh này chưa hỗ trợ tự động đăng nhiều media trong một bài.');
    if (album && media.length > 1 && ch.provider === 'facebook' && media.some(m => m.type !== 'image')) add(ch, 'Facebook API chỉ hỗ trợ album ảnh; không thể đăng album có video trong hệ thống.');
    const url = variant.mediaUrl || content.mediaUrl;
    if (type !== 'text' && url && !['youtube', 'tiktok'].includes(ch.provider) && !/^https:\/\//i.test(url)) add(ch, 'Media cần đường dẫn HTTPS công khai.');
    if (['youtube', 'tiktok'].includes(ch.provider) && !source && !media.some(m => m.type === 'video')) add(ch, 'Cần đính kèm file video để hệ thống tải lên kênh này.');
  }
  if(input.advisoryRules===true)for(let n=issues.length-1;n>=0;n--){const issue=issues[n];if(issue.code?.startsWith('text_')||issue.code==='post_format'){issues.splice(n,1);warnings.push({...issue,field:issue.code==='post_format'?'type':issue.code.slice(5)});}}
  const reviewToken=createHash('sha256').update(JSON.stringify({rules:reviewRulesVersion,contentId:content.id,reviewed,warnings})).digest('hex');
  return { ok: issues.length === 0, issues,warnings,reviewToken,rulesVersion:reviewRulesVersion,requiresAcknowledgement:warnings.length>0&&input.warningAcknowledgement!==reviewToken };
}

export function assertPublicationPreflight(user, content, input, options) {
  const result = publicationPreflight(user, content, input, options);
  if (!result.ok) throw Object.assign(new Error(result.issues.map(i => `${i.channel}: ${i.message}`).join('\n')), { status: 400 });
  if((input.reviewWarnings===true||input.advisoryRules===true)&&result.requiresAcknowledgement)throw Object.assign(new Error('Có cảnh báo nội dung cần xác nhận. Kiểm tra lại bài viết rồi chọn quay lại sửa hoặc vẫn tiếp tục đăng.'),{status:409});
  return result;
}
