# Viettel Post

## Kết nối tài khoản

Cài đặt → Đơn vị vận chuyển → Kết nối Viettel Post. Chọn đúng cách kết nối: token tạo ở Quản lý token trên viettelpost.vn được đổi qua `POST /v2/user/LoginVTP` với body `{token}`; token API shop đã đổi được dùng trực tiếp; token Partner cùng tài khoản shop được đổi qua `ownerconnect`; hoặc đăng nhập Partner rồi đổi sang shop. Với cách token website/token shop, các ô tài khoản được bỏ qua để tránh thông tin tự điền gây đổi token sai luồng. Hệ thống kiểm tra qua `listInventory` trước khi lưu; mật khẩu và mã website không được giữ lại. Chỉ token API đã đổi và token webhook được lưu mã hóa AES-256-GCM trong bảng `secrets` bằng khóa riêng trên VPS. Lỗi xác thực hiển thị tên bước xảy ra (LoginVTP, đăng nhập Partner, ownerconnect hoặc listInventory) và ẩn các thông tin bí mật.

Chọn môi trường thật hoặc sandbox và chọn kho gửi. Sandbox cần tài khoản thử nghiệm Viettel Post cấp; không dùng tài khoản thật thay cho tài khoản sandbox. Kho gửi phải có tên, điện thoại, địa chỉ đầy đủ. Đăng nhập sẵn trên website Viettel Post không đồng nghĩa hệ thống được quyền API; cần bước kết nối này.

## Gửi đơn

Tạo đơn ở mục Đơn hàng, trong chat hoặc từ hồ sơ học viên. Với hàng vật lý, chọn tài khoản Viettel Post, nhập địa chỉ và kích thước kiện để xem cước dự kiến. Hệ thống lưu đơn và thông tin kiện trong QLDaKenh. Với địa chỉ ba cấp, hệ thống dùng `getPriceAll` để liệt kê dịch vụ và `getPrice` để kiểm tra cước cho dịch vụ đã chọn. Với địa chỉ hai cấp, xem cước từ `getPriceAllNlp`. Cước dự kiến của hãng không tự thay đổi phí shop đã ghi cho khách.

Trong chi tiết đơn, quản lý ghi nhận chuyển khoản thực nhận và mã giao dịch. Khi sổ thanh toán đủ tổng tiền đơn bằng chuyển khoản, chọn **Tạo vận đơn Viettel Post**. Hãng nhận `ORDER_PAYMENT=1` khi shop chi trả cước hoặc phí ship đã được ghi trong số tiền khách chuyển, và `4` khi khách trả cước cho hãng lúc nhận. COD tiền hàng luôn bằng 0. Đơn khóa học/dịch vụ tiếp tục quy trình xác nhận riêng.

Máy chủ giữ tồn, ghi yêu cầu và gọi `createOrder` với mã tham chiếu của đơn và `CHECK_UNIQUE=true`. Nếu mất phản hồi, dùng webhook hoặc **Xác minh vận đơn** trên bản ghi đã lưu để đối soát. Nếu hãng từ chối rõ ràng, sửa thông tin và gửi lại từ cùng đơn.

Các kết nối, đơn và dữ liệu đồng bộ Pancake POS cũ vẫn lưu để tra cứu lịch sử. QLDaKenh đã dừng gửi, nhận webhook và chạy đồng bộ POS. Đơn từng gửi POS cần đối soát trước khi chuyển sang Viettel Post.

## Duyệt tin nhắn báo mã vận đơn

Với đơn có hội thoại riêng của khách, sau khi hãng cấp mã, QLDaKenh mở bản xem trước gồm người nhận, kênh chat, mã đơn và mã vận đơn. Có thể mở lại bằng **Duyệt tin báo khách** trong chi tiết đơn. Chọn **Duyệt và gửi cho khách** để gửi mẫu trực tiếp vào hội thoại. Máy chủ kiểm tra lại quyền, nội dung và hội thoại khi gửi và lưu kết quả theo đơn và mã vận đơn. Vận đơn sandbox hiển thị bản xem trước. Nếu lần gửi chưa rõ kết quả, kiểm tra hội thoại trước khi thao tác tiếp.

## Nhận trạng thái

Nút Webhook nhận trạng thái trong kết nối cung cấp URL HTTPS:

`/api/shipping/webhooks/viettelpost/{accountId}`

và token riêng. Cấu hình tại Partner Viettel Post và hoàn tất đăng ký/duyệt webhook theo tài khoản. Chấp nhận mẫu `{ DATA: {...}, TOKEN: "..." }`, hoặc token trong Authorization (có thể có tiền tố Bearer). Không dùng token API tài khoản làm token webhook. API nhận webhook không cần phiên đăng nhập của nhân viên và không đi qua CSRF của giao diện; bắt buộc kiểm tra token trước khi lưu.

Lưu trạng thái nguyên gốc, tên trạng thái, ngày giờ, địa điểm, nhân viên giao, cước, COD, dự kiến giao, bằng chứng và toàn bộ DATA. Chống callback trùng và ngược thời gian. Callback về trước kết quả tạo đơn được lưu rồi áp dụng khi có mã vận đơn. Các mã chưa nhận diện vẫn được giữ nguyên, không đoán trạng thái nội bộ.

Trạng thái nhận hàng trừ tồn kho một lần. Giao thành công không tự ghi nhận thanh toán. Hoàn hàng không tự nhập lại tồn; nhân viên cần kiểm tra hàng và lập phiếu nhận hoàn. Yêu cầu hủy chỉ gửi yêu cầu tới hãng; hàng giữ chỉ giải phóng khi nhận trạng thái hủy. Nhãn A6 được lấy qua `printing-code`, có hạn khoảng một giờ. Trang quản lý tự cập nhật các thay đổi mỗi 10 giây khi không đang nhập/làm việc trong modal.

## Kiểm tra đồng bộ và dữ liệu lịch sử

Cài đặt → Đơn vị vận chuyển → Kiểm tra đồng bộ hiển thị kết nối, kho gửi, số yêu cầu gửi đơn, số callback xác thực, callback chưa gắn với đơn và lần nhận gần nhất. Chỉ chủ hệ thống được đọc báo cáo này; không trả token. Kết nối thành công chỉ xác nhận quyền API lấy kho, chưa xác nhận webhook đã đăng ký tại hãng.

Chưa có API lấy danh sách vận đơn lịch sử được xác minh trong bộ tài liệu chính thức đã đọc. Bản hiện tại **chưa nhập vận đơn cũ tạo trên website/app Viettel Post**. Không suy diễn mã SKU, giá bán, thanh toán hay biến động kho từ callback vận chuyển. Để triển khai nhập lịch sử cần tài liệu API lấy danh sách/chi tiết được hãng cấp, hoặc file xuất dữ liệu gốc để xác định trường và quy tắc đối chiếu, tránh tạo trùng hoặc trừ tồn lần hai.

Trang Đơn hàng tách bộ lọc trạng thái nội bộ, vận chuyển và thanh toán; khoảng ngày dùng múi giờ Việt Nam. Trang Sản phẩm thêm bộ lọc danh mục, loại hàng, đang bán/ngừng bán/hết hàng/sắp hết hàng, sắp xếp và xuất CSV theo bộ lọc. Hết hàng/sắp hết hàng chỉ áp dụng hàng vật lý; dịch vụ/khóa học không giới hạn bởi tồn kho.

## Nơi lưu dữ liệu

CSDL nghiệp vụ của ứng dụng là SQLite trên VPS (`data/hub.sqlite`). Dữ liệu học viên/phác đồ ở Supabase được giữ theo cấu trúc hiện tại. Tích hợp này không cần sửa bảng học viên của Supabase.

Migration tự chạy khi khởi động: `docs/shipping-storage.sqlite.sql` (version 3).

| Nơi lưu | Thông tin |
| --- | --- |
| records / shipping_accounts | Nhà cung cấp, tên tài khoản, môi trường, kho gửi, danh sách kho, trạng thái kết nối, phiên bản |
| secrets / carrier:{id} | Token API và token webhook mã hóa; không có mật khẩu |
| records / orders | Tên người nhận, điện thoại, địa chỉ, tài khoản vận chuyển, dịch vụ, kiện, trạng thái vận chuyển, shipmentId |
| records / shipments | Mã hãng, mã tham chiếu, accountId, COD, cước/chi tiết phí, kho/người nhận, mã/tên trạng thái hãng, nhân viên giao, vị trí, bằng chứng, lịch sử, dấu đã trừ tồn |
| shipping_requests | Payload tạo đơn, tham chiếu duy nhất/tài khoản, trạng thái gửi, kết quả/lỗi, thời gian |
| shipping_events | Callback đã xác thực, payload, trạng thái, ngày hãng/ngày nhận, cờ áp dụng; khóa chống trùng |
| shipping_order_details, shipping_account_details | View dữ liệu nghiệp vụ để đọc/đối soát |
| stock, payments, returns, audit | Giữ/trừ/nhập tồn, tiền thực nhận, kiểm hàng hoàn, nhật ký |

Sao lưu toàn bộ SQLite cùng `encryption.key` và uploads theo quy trình hiện tại. Không xuất token vào JSON hoặc log. Không sửa/truy vấn trực tiếp bảng secrets bằng màn hình nhân viên.

## Tài liệu chính thức dùng đối chiếu

- https://partner2.viettelpost.vn/document/environment-parameter
- https://partner2.viettelpost.vn/document/get-token-account
- https://partner2.viettelpost.vn/document/get-list-service-by-address-detail
- https://partner2.viettelpost.vn/document/create-by-detail-address
- https://partner2.viettelpost.vn/document/webhook-sample
- https://partner2.viettelpost.vn/document/follow-status-order
- https://partner2.viettelpost.vn/document/update-bill-of-lading-status
- https://partner2.viettelpost.vn/document/sync-end-status

## Xác minh

Chạy `npm run check`, `npm run test` và `npm run test:shipping-ui`. Bộ kiểm thử Viettel Post dùng phản hồi hãng giả lập và bộ kiểm thử tin báo vận đơn dùng bộ gửi tin giả lập.
