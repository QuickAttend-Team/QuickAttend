# Sentry cho QuickAttend · [#64](https://github.com/QuickAttend-Team/QuickAttend/issues/64)

## Cấu hình

Tạo hai project Sentry riêng cho React Native và Node. Để trống DSN khi phát triển cục bộ nếu không muốn gửi dữ liệu.

| Tệp cục bộ | Biến | Giá trị |
| --- | --- | --- |
| `apps/api/.env` | `SENTRY_DSN` | DSN project Node |
| `apps/mobile/.env` | `EXPO_PUBLIC_SENTRY_DSN` | DSN công khai của project React Native |
| `apps/mobile/.env` | `EXPO_PUBLIC_API_URL` | URL API mà điện thoại truy cập được, kết thúc bằng `/api` |

Chạy `pnpm install --frozen-lockfile` từ thư mục gốc. Đặt `JWT_SECRET` riêng cho API (ít nhất 16 ký tự), rồi khởi động lại API bằng `pnpm dev:api`. Chạy `pnpm dev:mobile` trong terminal khác. Expo đóng gói biến công khai vào ứng dụng nên phải dựng lại bản APK khi đổi DSN. Không đặt token quản trị hay khóa bí mật vào biến `EXPO_PUBLIC_*`. Không cần tải source map hay chạy Sentry CLI cho cấu hình này.

Khi đổi DSN, làm mới cache Metro. Ví dụ kiểm tra bundle Android từ thư mục gốc bằng `pnpm --filter @quickattend/mobile exec expo export --clear --platform android --output-dir dist/qa-android`. Bundle Hermes chỉ kiểm tra khả năng đóng gói mã JavaScript, chưa thay thế bước cài APK trên máy thật.

## Đọc số liệu

Với bản mobile đã cập nhật, lọc `client` theo `expo_go_android`, `expo_go_ios`, `android`, `ios`, `web` hoặc `other`. Nhãn `android` có thể gồm bản phát triển, nên ghi thêm mã build của APK trong biên bản. Với ngoại lệ JS, `error_kind` phân loại cục bộ thành `splash_hide_unavailable`, `splash_prevent_unavailable` hoặc `other`. Chỉ gửi nhãn cố định. Sự kiện cũ thiếu nhãn này chưa đủ để kết luận nguyên nhân.

Lọc theo tag `metric` và đếm **event**, không đếm nhóm lỗi. Dùng cùng khoảng thời gian và cùng bản thử. Tách `mode:demo` khỏi `mode:live`. Tỷ lệ có mẫu số bằng 0 được ghi là chưa có dữ liệu. Chỉ số đo lượt thao tác, không suy ra số người dùng duy nhất.

| Chỉ số | Cách tính và phạm vi |
| --- | --- |
| Mở phiên | `host_session_started` với `mode:live` sau khi API xác nhận mở phiên. Loại các lượt xem trước `mode:demo`. Khôi phục phiên cũ không tính là mở mới. |
| Điểm danh | `guest_checkin_completed` / `guest_checkin_attempted` cho luồng một chạm. Bắt đầu khi mở hộp xác nhận, hoàn tất khi API phản hồi thành công. `guest_checkin_queued` chỉ là lưu tạm. |
| Rời luồng | `guest_checkin_dropped` với `result:cancelled` khi dùng nút đóng hoặc Back và `result:failed` khi có lỗi. Tắt hẳn ứng dụng có thể không gửi được sự kiện. |
| Bàn giao | `delegation_created` khi mobile nhận phản hồi API thành công. `delegation_fallback` là nhánh mô phỏng khi gọi API thất bại. |
| GPS | `gps_result` theo `result` gồm `success`, `denied`, `gps_error`, `mocked`. Lỗi lấy vị trí / tổng số lần gọi GPS. Hiện màn hình tạo mẫu dùng GPS thật. |
| Đồng bộ | Đếm `offline_sync` theo lượt gửi từng bản ghi, kể cả thử lại. Với `mode:live`, `SYNCED` và `ALREADY_CHECKED_IN` tính là thành công. Bị từ chối, lỗi gửi hoặc thiếu xác nhận đều tính là `failed`. Tỷ lệ lỗi bằng số lượt `failed` chia tổng lượt gửi. |
| Độ ổn định JS | `js_crash` / `app_started` là ước lượng số lỗi JS nghiêm trọng trên mỗi lần khởi động. `js_error` cho các ngoại lệ khác. Không bao gồm crash native, ANR hay force-stop. |
| HTTP | `api_request` cho phản hồi đã hoàn tất, trừ health và OPTIONS. Đếm `status:4xx` và `status:5xx` riêng trên tổng. Xem `extra.duration_ms` để tính trung vị và p95 thời gian xử lý phía server. |
| Xác minh vị trí | Lọc `operation:checkin` cho `/api/attendance/verify` hoặc `/api/v1/attendance/check-in`. Đếm `result:outside` trên số lượt xác minh. `OUTSIDE_GEOFENCE` và `MOCK_LOCATION_DETECTED` được ánh xạ ở bộ xử lý lỗi API. |
| Đồng bộ phía API | Lọc `operation:sync` cho `/api/v1/attendance/sync-offline`. Đếm theo yêu cầu HTTP. Một yêu cầu có thể chứa nhiều bản ghi. |

Các route điểm danh và đồng bộ hiện có trong [API](../../apps/api/src/modules/attendance/attendance.routes.ts). Đối chiếu phản hồi HTTP với kết quả nghiệp vụ vì một lô HTTP 200 vẫn có thể chứa bản ghi bị từ chối. Lượt ngoại tuyến và sự kiện trước crash có thể mất do không có bộ đệm native. Kiểm tra giới hạn số event của dự án trước đợt thử.

Trước khi nghiệm thu APK, kiểm tra `EXPO_PUBLIC_SENTRY_DSN` trong môi trường build và `SENTRY_DSN` trên máy chủ chạy API. Tệp `.env` cục bộ không xác nhận cấu hình của bản phát hành. Không đưa giá trị thật vào Git hoặc báo cáo.

## Kiểm tra

1. Chạy `pnpm test`. Test HTTP dùng chính SDK Node gửi tới cổng ngẫu nhiên trên loopback. Kiểm tra độ trễ, mã trạng thái, loại bỏ thông tin riêng tư và thử phân loại check-in bằng route giả lập riêng của test.
2. Trên APK có DSN, mở ứng dụng, tạo mẫu và từ chối quyền GPS. Cấp lại quyền và thử lại. Mở phiên, thực hiện bàn giao với email thử nghiệm. Mở hộp điểm danh, hủy một lần rồi xác nhận một lần.
3. Trên dashboard mobile đối chiếu số lần mở, kết quả GPS, bàn giao và hủy với thao tác. Trên API đối chiếu `operation:delegation` với phản hồi 2xx và 4xx từ một yêu cầu không hợp lệ. Kiểm tra chi tiết event không có tham số URL, header, nội dung request, thông báo lỗi gốc, email, mã thiết bị hay GPS. Bật lọc IP phía project trước khi thu thập dữ liệu người dùng.
4. Lưu ảnh đã che dữ liệu và đường dẫn event theo mã ca kiểm thử trong [ma trận](test-plan.md). Xem [bằng chứng cục bộ](test-results.md) và [kết quả Android qua Expo Go đối chiếu với Sentry](android-expo-2026-12-24.md).

Hai SDK dùng cùng bộ lọc `safeEvent`. Chỉ giữ tên sự kiện và tag trong danh sách cho phép, thời gian, mã sự kiện kỹ thuật, mức lỗi và độ trễ. Tắt native, breadcrumb và tự động theo dõi phiên để tránh báo cáo ngoài bộ lọc JS. Việc này giới hạn khả năng chẩn đoán chi tiết.
