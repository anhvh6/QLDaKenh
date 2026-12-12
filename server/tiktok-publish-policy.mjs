export const tiktokUnauditedMessage='Ứng dụng TikTok chưa được duyệt đăng công khai. Chế độ Sandbox chỉ cho đăng thử khi tài khoản TikTok ở chế độ riêng tư và video chọn “Chỉ mình tôi”. Giữ tài khoản công khai thì cần hoàn tất xét duyệt Production trước; hệ thống không tự đổi quyền riêng tư.';
export function tiktokPublishBlock(channel,visibility,env=process.env){
 if(channel?.provider==='tiktok'&&channel.mode!=='demo'&&String(env.TIKTOK_CLIENT_KEY||'').startsWith('sb')&&visibility!=='private')return tiktokUnauditedMessage;
 return '';
}
export function tiktokProviderMessage(code){
 if(code==='spam_risk_too_many_pending_share')return 'TikTok giới hạn 5 nháp đang chờ trong 24 giờ. Mở Hộp thư TikTok để xử lý nháp hoặc thử lại sau.';
 if(code==='scope_not_authorized')return 'TikTok chưa cấp quyền cho thao tác này. Kiểm tra quyền video.upload hoặc video.publish rồi kết nối lại.';
 if(['unaudited_client_can_only_post_to_private_accounts','unaudited_client_can_only_post_to_private_account'].includes(String(code)))return tiktokUnauditedMessage;
 return '';
}

export const tiktokPrivacyLevels = ['PUBLIC_TO_EVERYONE','MUTUAL_FOLLOW_FRIENDS','FOLLOWER_OF_CREATOR','SELF_ONLY'];

export function validateTikTokChoice(channel, choice, review) {
 if (!choice || !['direct','inbox'].includes(choice.mode) || choice.confirmed !== true)
  return 'Cần xem trước và xác nhận gửi video TikTok.';
 if (choice.mode === 'inbox')
  return review.inbox ? '' : 'Kết nối lại TikTok và cấp quyền video.upload để gửi nháp.';
 const {creator,duration} = review;
 if (!creator?.nickname || !creator.privacy.length || !creator.maxDuration)
  return 'TikTok chưa cho phép đăng trực tiếp trên tài khoản này.';
 if (!tiktokPrivacyLevels.includes(choice.privacy) || !creator.privacy.includes(choice.privacy))
  return 'Chọn quyền riêng tư trong các tùy chọn TikTok trả về cho tài khoản.';
 const blocked = tiktokPublishBlock(channel,choice.privacy==='SELF_ONLY'?'private':'public');
 if (blocked) return blocked;
 if (duration > creator.maxDuration) return 'Video dài hơn giới hạn '+creator.maxDuration+' giây của tài khoản TikTok.';
 for (const key of ['comment','duet','stitch']) {
  if (choice[key] === true && (creator[key+'Disabled'] || choice.privacy==='SELF_ONLY' && key!=='comment'))
   return 'Tùy chọn tương tác không phù hợp với cài đặt tài khoản hoặc quyền riêng tư TikTok.';
 }
 if (['comment','duet','stitch','brandContent','brandOrganic','aigc'].some(key=>typeof choice[key]!=='boolean'))
  return 'Cần xác nhận đầy đủ cài đặt đăng TikTok.';
 if (choice.brandContent && choice.privacy==='SELF_ONLY') return 'Nội dung quảng bá thương hiệu bên thứ ba không thể đặt “Chỉ mình tôi”.';
 return '';
}
