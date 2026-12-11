// Implemented connector operations. The current token may grant a subset.
export const socialOperations={
 facebook:{publish:true,chat:true,comments:true,reply:true,like:true,metrics:true,update:true,delete:true},
 instagram:{publish:true,chat:true,comments:true,reply:true,like:true,metrics:true,delete:true},
 threads:{publish:true,comments:true,reply:true,share:true,metrics:true,delete:true},
 youtube:{publish:true,comments:true,reply:true,metrics:true,update:true,delete:true},
 x:{publish:true,comments:true,reply:true,share:true,metrics:true,delete:true},
 blogger:{publish:true,comments:true,update:true,delete:true},
 devto:{publish:true,comments:true,update:true,delete:true},
 mastodon:{publish:true,chat:true,comments:true,reply:true,like:true,share:true,delete:true},
 bluesky:{publish:true,chat:true,comments:true,reply:true,like:true,share:true,delete:true},
 tumblr:{publish:true,comments:true,delete:true},
 reddit:{publish:true,comments:true,reply:true,like:true,metrics:true,delete:true},
 tiktok:{publish:true},
 zalo:{chat:true},zalo_personal:{chat:true}
};
export function socialCan(provider,operation){return socialOperations[provider]?.[operation]===true;}
export const socialOperationLabels={
 publish:'Đăng bài',chat:'Chat',comments:'Đọc bình luận',reply:'Trả lời',like:'Like bình luận',
 share:'Chia sẻ',metrics:'Số liệu bài viết',update:'Sửa bài',delete:'Xóa bài'
};
export const socialOperationNotes={
 facebook:{metrics:'Số Like, bình luận và chia sẻ do Meta trả về.'},
 instagram:{metrics:'Số Like và bình luận. Insights cần quyền riêng.'},
 youtube:{metrics:'Lượt xem, Like và bình luận. YouTube Analytics cần quyền riêng.'},
 x:{metrics:'Chỉ số công khai, cần credits API.'},
 bluesky:{chat:'Mật khẩu ứng dụng cần quyền truy cập tin nhắn trực tiếp.'},
 reddit:{delete:'Cần quyền OAuth edit. Kênh cũ cần kết nối lại để cấp quyền.'},
 tumblr:{comments:'Đọc thông báo phản hồi.'},
 devto:{delete:'Hủy xuất bản.'}
};
