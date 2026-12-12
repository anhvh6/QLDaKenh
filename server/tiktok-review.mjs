import {get,put} from './store.mjs';
import {fail,permission} from './domain.mjs';
import {tiktokReviewDetails} from './connectors.mjs';
import {assertChannel} from './taophacdo.mjs';
import {validateTikTokChoice} from './tiktok-publish-policy.mjs';

const reviewId = (user,content,channel) => JSON.stringify([user.id,content.id,channel.id]);

export async function prepareTikTokReview(user,content,channel,version,read=tiktokReviewDetails) {
 permission(user,'content');
 if (!content || content.version!==version) fail('Bài viết đã thay đổi. Mở lại để kiểm tra.',409);
 if (channel?.provider!=='tiktok'||channel.status!=='connected'||!content.channels.includes(channel.id))
  fail('Chọn kênh TikTok đã kết nối.');
 assertChannel(user,channel.id);
 const files=(content.assets||[]).map(id=>get('assets',id)).filter(a=>a?.active!==false&&a?.type==='video');
 if (files.length!==1||(content.variants?.[channel.id]?.type||content.type)!=='video') fail('Chọn đúng một video TikTok để xem trước.');
 if(files[0].connectionId)assertChannel(user,files[0].connectionId);
 const details=await read(channel,content);
 const current=get('connections',channel.id);
 if (get('contents',content.id)?.version!==version||current?.accountId!==channel.accountId||
     current.authSessionAt!==channel.authSessionAt||current.status!=='connected')
  fail('Bài viết hoặc kết nối TikTok đã thay đổi. Mở lại để kiểm tra.',409);
 put('tiktok_reviews',{id:reviewId(user,content,channel),contentVersion:version,accountId:channel.accountId,
   authSessionAt:channel.authSessionAt||'',expiresAt:Date.now()+20*60000,...details});
 return {...details,accountName:channel.remoteName||channel.name};
}

export function reviewedTikTokChoice(user,content,channel,input) {
 const choice=input.tiktok?.[channel.id];
 const review=get('tiktok_reviews',reviewId(user,content,channel));
 const asset=review&&get('assets',review.assetId);
 if (!review||review.contentVersion!==content.version||review.expiresAt<=Date.now()||
     review.accountId!==channel.accountId||review.authSessionAt!==(channel.authSessionAt||'')||
     !asset||asset.active===false||asset.version!==review.assetVersion||!content.assets.includes(asset.id))
  return {error:'Mở phần xem trước TikTok để kiểm tra video và tài khoản trước khi gửi.'};
 const error=validateTikTokChoice(channel,choice,review);
 if(error)return {error};
 const {mode,privacy,confirmed,comment,duet,stitch,brandContent,brandOrganic,aigc}=choice;
 return {settings:{mode,confirmed,...(mode==='direct'?{privacy,comment,duet,stitch,brandContent,brandOrganic,aigc}:{}),
  accountId:review.accountId,authSessionAt:review.authSessionAt,assetId:asset.id,assetVersion:asset.version}};
}
