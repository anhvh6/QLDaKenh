# Rà soát QLDaKenh ngày 11/12/2026

Working tree tiếp tục từ HEAD `9b1ad21`, với 69 tệp thay đổi khi bắt đầu lượt rà soát. Kết quả dưới đây dựa trên mã nguồn và fixture cục bộ. Website, Android TWA, VPS và Supabase production chưa nhận bản này.

## Số liệu và giao diện

- Tổng quan, Hành trình học viên và QL Phác đồ đọc tổng hồ sơ từ `/api/overview/learners` kèm thời điểm đồng bộ. Hành trình ghi rõ số dòng trong danh sách là theo dữ liệu và quyền của tài khoản. Lỗi tải có nút thử lại. Worker Supabase thử lại theo chu kỳ và giữ kết quả thành công gần nhất khi nguồn tạm lỗi. Khi chuyên cần lỗi, Tổng quan hiển thị dấu gạch ngang cho lượt mở video.
- Cài đặt dùng snapshot gọn cho Chatbot AI thay cho tải toàn bộ dữ liệu workspace. Yêu cầu snapshot có timeout 12 giây. Danh sách thông báo hiển thị các mục gần đây cùng tổng chưa đọc của tài khoản.
- Báo cáo dùng thẻ lịch theo tháng, nhóm nguồn đơn, chuẩn tổng tiền đơn và COD riêng. Phần CSKH phân biệt Chat và Bình luận. Số lượt đăng lỗi theo kênh và số nội dung lỗi 48 giờ có phạm vi hiển thị riêng. Vận chuyển dùng trạng thái đơn đang giao từ cùng cách tính của Đơn hàng. Operator API dùng nhóm bình luận chờ trả lời như tab Bình luận. Lịch sắp tới trên Tổng quan dùng bộ lọc mặc định của Lịch.
- Chỉnh hiển thị giờ Chat, tên nền tảng và trạng thái chiến dịch, bảng Đơn hàng và Sản phẩm, tên bài trống ở Tổng quan, bộ lọc Đang bán và xuất CSV sản phẩm. Thư viện và Chat có nền chờ cho ảnh tải chậm.
- Hành trình hiển thị 50 dòng mỗi trang. Một lượt lập chỉ mục lịch sử chat, nhóm, khóa học và phác đồ phục vụ toàn bộ danh sách. Với 1.419 hồ sơ và 14.190 tin nhắn tổng hợp, bước tính kết quả giảm từ 996 ms xuống 15 ms trong một lần đo cục bộ, kết quả hai cách giống nhau. Đo snapshot riêng trên fixture 500 khách, 5.000 tin Chat và 40 bình luận cho kết quả khoảng 72 ms lượt đầu và 10 ms trung vị lượt sau ở Chat, 3 ms và 3 ms ở Bình luận. Đây là thời gian dựng và tuần tự hóa dữ liệu trong Node.

## Từ Chat đến phác đồ

- Sau khi thu đủ học phí, đơn khóa học mới có hàng đợi bàn giao và mốc mở bài 06:00 ngày hôm sau theo giờ Việt Nam. Khi cấu hình tự động hóa hợp lệ, worker chọn đợt video mới nhất của nhóm chuẩn, tạo phác đồ 60 ngày và cập nhật hành trình từ Đã đủ tiền sang Đang học sau khi publish. Nếu đơn bị giảm tiền trước khi publish rồi được thu đủ lại, lịch được tính lại.
- Chỉ gửi link tự động sau khi publish đúng phác đồ của lượt bàn giao và khớp hội thoại riêng qua SĐT hoặc Zalo ID. Có chốt lại dữ liệu ngay trước khi gửi, lưu kết quả và đưa ca trùng tên, sai nhận dạng hoặc kết quả gửi chưa rõ vào hàng đợi nhân viên. Thu tiền thay đổi phát sinh thông báo đối soát riêng.
- Gộp hồ sơ có xem trước, yêu cầu khớp SĐT chuẩn hóa hoặc Zalo ID trên cùng kênh, rồi duyệt với phiên bản hai hồ sơ. Trường hợp có dữ liệu học viên hoặc xung đột hành trình cần xử lý riêng.
- Đối soát biên lai dùng ảnh từ hội thoại của đơn, kiểm tra mã giao dịch và ảnh đã dùng. Tesseract cục bộ có thể điền số tiền được nhận diện. Máy chủ từ chối số tiền lệch, kể cả sửa lại ô nhập sau khi OCR đã ghi được kết quả. Nhân viên vẫn xác minh giao dịch thực tế trước khi ghi sổ.
- Luồng chăm sóc có danh sách duyệt nhắc gia hạn, lịch sử từng học viên, thống kê gia hạn theo ngày và bảo lưu hoặc mở lại. Gia hạn hiện ghi nhận số ngày và phí do nhân viên nhập. Bảo lưu lưu ngày hết hạn gốc và trả lại số ngày bảo lưu khi mở học.

## Tính năng tích hợp T4

- Proxy `attendance_logs` mở các cột theo danh sách cho phép. Hồ sơ có lịch sử và số ngày mở video. API ghi chuyên cần dùng ngày Việt Nam và giữ một dòng mỗi học viên mỗi ngày.
- Máy chủ QLDaKenh cấp mã ngẫu nhiên bốn số, hiệu lực 10 phút, tối đa năm lần thử cho học viên đã xác thực, gắn với đúng yêu cầu email hoặc thiết bị. Có audit cấp và dùng mã. Link học viên hiện mở `phacdo.com`, nên cần kiểm thử và nối client T4 của domain đó với luồng mã mới trước khi cấp mã cho học viên thật.
- Trong bản xem QLDaKenh, hai bundle dùng `/api/plan-video`. Máy chủ kiểm tra quyền xem và video thuộc phác đồ, rồi ký URL Bunny có hạn năm phút. Bản xem dành cho nhân viên bỏ qua ghi điểm danh. Nguồn token của viewer ngoài QLDaKenh thuộc T4.
- Một bản JavaScript và một CSS còn được tham chiếu trong `plan-ui/assets`. Script dựng management dọn bản `index-*` cũ sau khi build thành công. Đã kiểm tra adapter áp được lên revision T4 ghim và các bundle hiện tại tham chiếu endpoint Bunny mới. Chưa tái dựng Vite vì môi trường thiếu dependencies của checkout T4.

## Kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run build:app`, `npm run check`, `git diff --check` | Đạt. Manifest frontend `dc0426d8e885`. Kiểm tra được các tham chiếu tài nguyên từ HTML của app, Plan UI, Editor và Preview. |
| 20 file test trọng tâm trên bản cuối | 20 đạt. Có fixture Chat → đơn → cọc → đối soát → thu đủ → publish → gửi đúng một lần → hoàn tiền và cảnh báo, cùng test cấp mã, chuyên cần, Bunny, gộp khách, dashboard, báo cáo, lịch và thông báo. OCR được kiểm bằng bộ phân tích số tiền và xác minh số đã lưu phía server. Máy này thiếu Tesseract nên chưa nhận diện ảnh thật. |
| `npm test` trên working tree trước các bản sửa cuối | 181/197 file đạt, 16 lỗi. Đã tái hiện các lỗi môi trường `listen/connect EPERM` trên localhost và `spawnSync python3 EPERM`. Danh sách file lỗi bên dưới. |
| `scripts/test-fold-navigation.mjs` | Dừng khi máy chủ fixture bind 127.0.0.1:4481. Yêu cầu quyền chạy ngoài sandbox bị hệ thống phê duyệt tự động từ chối. Chưa có ảnh chụp hoặc kiểm tra điều hướng, chọn chat, composer, tràn trang hay bàn phím ở 390, 840, 1100 px và desktop. |
| Thông báo Android | Test logic thông báo client và Web Push đạt trong nhóm test trọng tâm. Chưa kiểm tra nhận push thật, mở đúng hội thoại từ thông báo và ứng dụng Android đã cài. |

Lần chạy lại toàn bộ với timeout 14 giây cho kết quả 180/197. Ngoài các file dưới đây, `dashboard-overview.test.mjs` lỗi trong lần chạy đồng thời và đạt khi chạy lại trong nhóm 20 file trên bản cuối.

16 file lỗi của lần chạy đầy đủ gồm `care`, `chat-performance`, `comments-performance`, `customer-context`, `data-load-http`, `drive-oauth-http`, `http-server-timing`, `integration`, `learner-profile`, `meta-chat-diagnostics`, `plan-bridge`, `product-catalog`, `social-extra`, `social-source-parser`, `threads-interactions` và `tiktok-copy-parser` trong `tests/`.

## Việc cần quyết trước khi phát hành

- Chốt nhóm video và tài khoản owner/manager xử lý tự động trong `PLAN_DEFAULT_VIDEO_GROUP` và `PLAN_AUTOMATION_USER_ID`. Chốt danh mục gói và giá nếu cần chọn gói có giá cố định. Bật `ORDER_RECEIPT_OCR=1` sau khi cài Tesseract có dữ liệu tiếng Việt và tiếng Anh, rồi kiểm trên ảnh fixture.
- Sau khi rà schema Supabase đích, chạy tay `supabase/migrations/20261211_learner_attendance.sql` và `supabase/migrations/20261211_learner_hold.sql`, rồi xác minh đọc ghi với dữ liệu thử. Bổ sung cấu hình Supabase, Bunny và mã học viên từ cấu hình riêng của môi trường. Chốt đường kết nối viewer `phacdo.com` để xác minh đổi email và thiết bị từ link thật.
- Đồng bộ master plan và báo cáo cohort/lợi nhuận bổ sung được hoãn theo thứ tự ưu tiên của brief. Chưa đo thời gian mở Chat hoặc Bình luận trong trình duyệt với dữ liệu live. Chưa xác nhận các số đếm production.
- Khi có lượt phát hành được duyệt, xác minh Vercel Ready, asset đang phục vụ, API VPS khỏe và Android TWA đã tải đúng asset. Hai migration trên chưa được chạy. Chưa commit, push hay deploy.

## Tệp thay đổi

- `.env.example`
- `integrations/plan-preview/vite.config.ts`
- `integrations/plan-workspace/management.vite.config.ts`
- `public/app.bundle.js`
- `public/app.bundle.meta.json`
- `public/app.js`
- `public/care.js`
- `public/communication-campaigns.js`
- `public/dashboard-model.js`
- `public/dashboard-overview.js`
- `public/inbox.css`
- `public/inbox.js`
- `public/index.html`
- `public/learner-cycle-model.js`
- `public/learner-profile-ui.js`
- `public/notification-feed.js`
- `public/plan-design.css`
- `public/plan-editor/index.html`
- `public/plan-preview/assets/index-DXyzWTUD.js`
- `public/plan-preview/index.html`
- `public/plan-ui/assets/index-BqpO-Dyy.js`
- `public/plan-ui/assets/index-ByJr8EjM.js`
- `public/plan-ui/assets/index-CKJaGkdK.js`
- `public/plan-ui/assets/index-ClA34PX_.js`
- `public/plan-ui/assets/index-CxyjTjNf.js`
- `public/plan-ui/assets/index-DYl4_cCD.js`
- `public/plan-ui/assets/index-Dcukp2LQ.js`
- `public/plan-ui/assets/index-DsAQgLL1.css`
- `public/plan-ui/assets/index-DunNFZrm.css`
- `public/plan-ui/index.html`
- `public/plan-ui/overview-entry.js`
- `public/plans.js`
- `public/products-management.js`
- `public/report-model.js`
- `public/state-request.js`
- `public/student-overview.js`
- `public/workspace-design.css`
- `scripts/apply-workspace-design.mjs`
- `scripts/build-plan-management.mjs`
- `scripts/build-plan-preview.mjs`
- `server/chatbot.mjs`
- `server/domain.mjs`
- `server/index.mjs`
- `server/learner-profile.mjs`
- `server/operator-data.mjs`
- `server/overview-cache.mjs`
- `server/overview-source.mjs`
- `server/overview-worker.mjs`
- `server/page-snapshots.mjs`
- `server/plan-bridge.mjs`
- `server/plan-proxy.mjs`
- `server/plan-publish.mjs`
- `server/supabase.mjs`
- `tests/dashboard-overview.test.mjs`
- `tests/student-overview.test.mjs`
- `docs/FULL-AUDIT-2026-12-11.md`
- `integrations/plan-workspace/plan-video-transform.mjs`
- `public/app-chunks/plans-H2RIAVJB.js`
- `public/plan-preview/assets/index-00b0f07df11b.js`
- `public/plan-ui/assets/index-fdd0d06bbd82.js`
- `server/customer-merge.mjs`
- `server/learner-automation.mjs`
- `server/order-receipt-ocr.mjs`
- `server/plan-fulfillment-rules.mjs`
- `server/plan-fulfillment.mjs`
- `server/plan-learner-actions.mjs`
- `server/plan-service-request.mjs`
- `server/plan-video.mjs`
- `supabase/migrations/20261211_learner_attendance.sql`
- `supabase/migrations/20261211_learner_hold.sql`
- `tests/plan-fulfillment.test.mjs`
- `tests/plan-learner-actions.test.mjs`
