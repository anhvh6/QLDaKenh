# API vận hành Muse AI

Dùng đường dẫn `/api/operator/v1` trên cùng origin với ứng dụng. Chủ hệ thống mở **Cài đặt → Kết nối AI/Muse → Tạo khóa**, chọn scope và hạn dùng rồi sao chép khóa. Khóa mới mặc định chọn các scope `:read`. Máy chủ lưu hash của khóa. Khóa hiện một lần khi tạo hoặc xoay. Xoay khóa giữ các scope, áp dụng hạn đã chọn và thu hồi khóa cũ ngay. Các thao tác quản lý khóa, bao gồm xem nhật ký toàn hệ thống, cần phiên web của chủ hệ thống. Thu hồi chặn yêu cầu mới và hủy mã xác nhận hồ sơ đang chờ. Thao tác đã gửi ra nền tảng có thể vẫn hoàn tất.

Gửi `Authorization: Bearer <khóa Muse>` cho mọi yêu cầu vào API phiên bản này. Mỗi khóa có 60 yêu cầu theo từng phút UTC. Khi nhận `429`, chờ theo `Retry-After` trước khi thử lại. Mỗi yêu cầu có bản ghi gồm mã khóa nếu xác định được, scope, phương thức, mẫu đường dẫn, mã đối tượng nếu có, kết quả, mã HTTP, thời điểm và thời lượng. Nhật ký chỉ chứa metadata yêu cầu.

## Đọc dữ liệu

Mọi danh sách trả `{ "items": [...], "nextCursor": "..." }`. Mặc định 25 mục, tối đa 100. Gửi lại cùng bộ lọc với `cursor` nhận được ở trang trước. `nextCursor: null` báo hết danh sách. Hội thoại và bình luận ưu tiên tương tác gần nhất. Tin nhắn trả mới trước. Lịch ưu tiên mốc lên lịch mới nhất. Dữ liệu đang được cập nhật có thể thay đổi giữa các trang.

| GET | Scope | Bộ lọc hoặc dữ liệu |
| --- | --- | --- |
| `/health` | `system:read` | Trạng thái API và giờ máy chủ |
| `/overview` | `system:read` | Tên workspace, múi giờ và số lượng theo scope đọc tương ứng |
| `/channels`, `/channels/{id}` | `channels:read` | `status`, `q`. Trạng thái và khả năng theo kênh |
| `/conversations`, `/conversations/{id}` | `inbox:read` | `channelId`, `unread=true/false`, `status`, `q`. Tìm theo tên khách hoặc nội dung gần nhất |
| `/conversations/{id}/messages` | `inbox:read` | Tin nhắn, `headMessageId` và `conversationVersion` |
| `/comments`, `/comments/{id}` | `comments:read` | `channelId`, `q` tìm không dấu, `tab` gồm `pending` (chưa trả lời), `unread`, `all`, `own`, `resolved`, `open` |
| `/comments/{id}/messages` | `comments:read` | Bình luận và tin trả lời trong luồng |
| `/contents`, `/contents/{id}` | `content:read` | `channelId`, `status`, `q` |
| `/calendar` | `content:read` | `channelId`, `status`, `from`, `to` theo ISO UTC |
| `/customers`, `/customers/{id}` | `customers:read` | `q` tìm tên hoặc SĐT tại kho CRM cục bộ |
| `/orders`, `/orders/{id}` | `orders:read` | `customerId`, `channelId`, `status`, `q` tìm mã đơn, tên hoặc SĐT |
| `/products` | `orders:read` | `q` tìm tên hoặc SKU. Giá niêm yết, sản phẩm đang bán và tồn khả dụng |
| `/learners` | `learners:read` | `customerId`, `status`, `q`. Trạng thái, thời hạn và cờ có phác đồ từ CRM và bản đồng bộ QL Phác đồ. `sourceReady` và `sourceUpdatedAt` mô tả nguồn từ xa |
| `/templates` | `inbox:read` | `q`. Mẫu trả lời đang bật |
| `/conversation-tags` | `inbox:read` | `q`. Thẻ đang dùng cho hội thoại và bình luận |
| `/notifications` | `system:read` | Tối đa 300 thông báo gần nhất từ luồng hiện có. Tiêu đề hiện theo scope của phân hệ. Nội dung chat và bình luận cần scope đọc tương ứng. Thông báo ngoài scope chỉ trả metadata |
| `/automation` | `automation:read` | `q`. Tóm tắt quy tắc tự động hóa cục bộ |
| `/audit` | `system:read` | Nhật ký của khóa đang dùng |

Thông tin kênh gồm tên, nhà cung cấp, trạng thái và khả năng. Kết quả API dùng các trường nghiệp vụ đã chọn. Tệp đính kèm trả mã tài nguyên và metadata hiện có. Để gửi media, dùng ID tệp có sẵn và đúng phạm vi chat hoặc đăng bài.

## Ghi dữ liệu

Mọi `POST`, `PATCH`, `DELETE` yêu cầu `Idempotency-Key` duy nhất cho mỗi thao tác, tối đa 128 ký tự từ chữ, số, dấu chấm, gạch dưới hoặc gạch ngang. Khi thử lại cùng thao tác, gửi cùng khóa và cùng payload. Nếu đã có kết quả, API trả bản đã lưu với `Idempotency-Replayed: true` trong 24 giờ. Sau đó mã thao tác đã dùng vẫn bị chặn. Nếu mã bị dùng với payload khác hoặc thao tác đang xử lý, API trả `409`. Gặp `code: result_unknown` hoặc kết nối bị gián đoạn sau khi gửi, đọc lại trạng thái và đối soát trên kênh trước khi dùng một mã thao tác mới.

| Phương thức và đường dẫn | Scope | JSON |
| --- | --- | --- |
| `POST /conversations/{id}/messages` | `inbox:reply` | `version`, `headMessageId` (có thể là `null`), `text` và/hoặc `assetIds` |
| `POST /conversations/{id}/tags` | `inbox:reply` | `changes: [{name, selected}]` |
| `POST /comments/{id}/replies` | `comments:reply` | `version`, `text` và/hoặc `assetIds` |
| `POST /comments/{id}/tags` | `comments:moderate` | `changes: [{name, selected}]` |
| `POST /comments/{id}/resolve` | `comments:moderate` | `version`. Đánh dấu đã xử lý và đã đọc |
| `POST /comment-messages/{id}/like` | `comments:moderate` | `like: true/false` |
| `POST /comment-messages/{id}/hide` | `comments:moderate` | `hidden: true/false`. Hỗ trợ Facebook Page và Instagram |
| `DELETE /comment-messages/{id}` | `comments:moderate` | Body rỗng. Hỗ trợ Facebook/Instagram |
| `POST /contents`, `PATCH /contents/{id}` | `content:publish` | `title`, `caption`, `type` (`text/image/video/audio`), `channels`, `assets`. PATCH cần `version` |
| `POST /contents/{id}/preflight` | `content:publish` | `version` và `immediate: true` hoặc `scheduleAt`. Trả lỗi kiểm tra, cảnh báo và `reviewToken` |
| `POST /contents/{id}/schedule` | `content:publish` | `version`, `scheduleAt`, `warningAcknowledgement` khi có cảnh báo |
| `POST /contents/{id}/publish` | `content:publish` | `version`, `warningAcknowledgement` khi có cảnh báo. Đưa bài vào hàng đợi đăng ngay |
| `POST /customers/preview` | `customers:write` | `customerId` khi sửa, bỏ trống khi tạo. `changes` gồm `name`, `phone`, `email`, `address`, `note` |
| `POST /customers/apply` | `customers:write` | `confirmationToken` |
| `POST /orders` | `orders:write` | `customerId`, `items: [{productId, quantity}]`, tùy chọn `conversationId`, `receiverName`, `phone`, `address`, `email`, `note` |
| `PATCH /orders/{id}` | `orders:write` | `version` và thông tin cần sửa trên đơn nháp. Chỉ đổi hàng/số lượng khi đơn chưa có điều chỉnh tiền hay thanh toán |
| `POST /channels/{id}/sync` | `channels:read` | `target: "inbox"` hoặc `"comments"`. Đọc dữ liệu từ một kênh về hệ thống |

Đối với gửi tin nhắn, đọc đuôi hội thoại ngay trước khi gửi. Chép `conversationVersion` vào `version` và dùng đúng `headMessageId`. Nếu nhân viên hoặc khách vừa gửi một tin mới, đọc lại hội thoại rồi đánh giá nội dung. Nếu đuôi đã có tin đi giống nội dung và tệp định gửi hoặc tin đó đang chờ đối soát, API chặn gửi trùng.

Các thao tác kiểm duyệt theo tin sử dụng ID dòng do `GET /comments/{id}/messages` trả về. Các thao tác theo luồng dùng ID do `GET /comments` trả về. Xem `capabilities` trước khi gửi, kiểm duyệt, đồng bộ hoặc đăng. Facebook Page dùng trường `is_hidden`. Instagram dùng tham số `hide` và cần token người dùng đã được cấp quyền quản lý bình luận. [Tài liệu Facebook Page](https://developers.facebook.com/docs/graph-api/reference/comment/), [tài liệu Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-comment).

Luồng đăng bài dùng hàng đợi xuất bản hiện có. Lịch cần cách hiện tại tối thiểu 10 phút. Khi có cảnh báo, chuyển kết quả preflight cho người vận hành xem trước khi gửi `reviewToken` qua `warningAcknowledgement`. Sau khi chấp nhận vào hàng đợi, đọc `/calendar` để xem trạng thái từng kênh. Với bài sao chép cần media, API có thể trả `preparing: true` và `jobId` khi kho Google Drive của chủ khóa đã kết nối. Theo dõi `preparation.status` trên `/contents/{id}` trước khi xem lịch xuất bản. Kênh chỉ hỗ trợ đăng thủ công phải đăng trong công cụ của nền tảng.

Luồng khách hàng yêu cầu cho chủ shop xem `before` và `after` rồi xác nhận tại Muse trước khi gọi apply. Mã hết hạn sau 5 phút, gắn với khóa đã tạo và chỉ áp dụng một lần. Nếu hồ sơ đã đổi, tạo preview mới rồi xin duyệt lại. So sánh số điện thoại trước khi tạo hồ sơ. Ghi chú thay thế giá trị `note`; khi cần bổ sung, giữ phần nội dung cũ trong giá trị mới.

Đơn mới dùng đơn giá từ danh mục và ở trạng thái nháp. Với cùng hội thoại, API kiểm tra đơn nháp hiện có trước khi tạo. API chỉ ghi trong hệ thống đơn hiện tại. Chủ shop dùng quy trình xử lý đơn hiện có để xác nhận, tạo vận đơn hoặc đẩy sang POS. Muse cần hỏi người có thẩm quyền cho giá, ưu đãi, chính sách, hoàn tiền, quyền truy cập, gộp hoặc xóa khách và các thay đổi cấu hình kênh. Quyền OAuth, khóa hệ thống, xác nhận tiền và hoàn tiền nằm ngoài API operator.

## Ví dụ curl

```sh
BASE='https://example.invalid/api/operator/v1'
# Cấp MUSE_API_KEY qua biến môi trường của trình quản lý bí mật.
curl -fsS -H "Authorization: Bearer ${MUSE_API_KEY}" \
  "${BASE}/comments?tab=pending&limit=20"

curl -fsS -X POST -H "Authorization: Bearer ${MUSE_API_KEY}" \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: example-preview-001' \
  -d '{"customerId":"customer_example","changes":{"note":"Khách xin gọi lại chiều thứ Ba."}}' \
  "${BASE}/customers/preview"
```

Sau khi người vận hành đã duyệt, thay `TOKEN_TỪ_PREVIEW` bằng mã vừa nhận và gửi:

```sh
curl -fsS -X POST -H "Authorization: Bearer ${MUSE_API_KEY}" \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: example-apply-001' \
  -d '{"confirmationToken":"TOKEN_TỪ_PREVIEW"}' \
  "${BASE}/customers/apply"
```

| HTTP | Ý nghĩa |
| --- | --- |
| `400` | Tham số hoặc JSON sai, thiếu Idempotency-Key |
| `401` | Thiếu khóa, khóa sai, đã thu hồi hoặc hết hạn |
| `403` | Thiếu scope hoặc đối tượng media thuộc kênh/hội thoại khác |
| `404` | Không tìm thấy tuyến hoặc đối tượng |
| `405` | Sai phương thức |
| `409` | Dữ liệu đã thay đổi, mã xác nhận hết hiệu lực, trùng yêu cầu hoặc trạng thái cần đối soát |
| `422` | Kênh hoặc đối tượng chưa hỗ trợ thao tác |
| `429` | Quá giới hạn yêu cầu của khóa |
| `502` | Kênh gặp lỗi. Kiểm tra kết nối và quyền kênh ở Cài đặt |
