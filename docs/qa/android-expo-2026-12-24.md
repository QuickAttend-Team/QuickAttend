# QuickAttend · Kiểm tra trên Android qua Expo Go ngày 24/12/2026

**Đợt 1** · 17:02:00–17:04:59 giờ Việt Nam (UTC+7), tương ứng 10:02:00–10:04:59 UTC. Nhánh `codex/64-65-monitoring-qa`, Expo SDK 52. Ghi nhận cho [#64](https://github.com/QuickAttend-Team/QuickAttend/issues/64) và [#65](https://github.com/QuickAttend-Team/QuickAttend/issues/65).

Đã đối chiếu 6 ảnh Android do người thử cung cấp với Sentry CLI và log Metro. Ảnh gốc có tọa độ, email, tên và mã sinh viên nên không kèm trong kho mã. Các liên kết Sentry cần quyền xem project. Khi mở liên kết, chọn khoảng thời gian trên để loại các lượt thử Web trước đó.

**Điều kiện thử.** Người thử xác nhận đã chủ động bấm Restart vài lần giữa các ảnh. Các ảnh ghi lại nhiều lượt thử riêng. Chưa xác định chính xác thời điểm từng lần Restart. Màn hình Guest khởi tạo lại `hasAttended` bằng `false` khi nạp lại nên nút điểm danh có thể được bật lại. Chưa thể kết luận về khả năng khôi phục phiên, chặn điểm danh trùng hoặc xử lý khi Android buộc dừng ứng dụng.

## Sự kiện ghi nhận trong 3 phút

| Sự kiện trong quickattend-mobile | Số lượt | Thời điểm (UTC+7) | Ý nghĩa |
| --- | ---: | --- | --- |
| [gps_result](https://quickattend.sentry.io/issues/7916301483/) | 1 | 17:02:08 | `success` khi lấy tọa độ cho mẫu. Chưa kiểm tra vị trí sinh viên. |
| [host_session_started](https://quickattend.sentry.io/issues/7916300144/) | 1 | 17:02:19 | Mở phiên mô phỏng. |
| [guest_checkin_attempted](https://quickattend.sentry.io/issues/7916303346/) | 4 | 17:02:44, 17:02:54, 17:03:37, 17:04:04 | Mở hộp xác nhận. |
| [guest_checkin_dropped](https://quickattend.sentry.io/issues/7916303491/) | 1 | 17:02:51 | `cancelled` do người thử hủy. |
| [guest_checkin_completed](https://quickattend.sentry.io/issues/7916303577/) | 3 | 17:02:57, 17:03:42, 17:04:11 | Cả 3 có `mode:demo`. |
| [app_started](https://quickattend.sentry.io/issues/7916291198/) | 6 | 17:02:34, 17:02:37, 17:03:15, 17:03:17, 17:03:57, 17:03:59 | Có thao tác Restart thủ công trong đợt thử. Không dùng số này để đếm phiên độc lập hoặc suy ra số lần crash. |
| [js_error](https://quickattend.sentry.io/issues/7916299460/) | 3 | 17:02:35, 17:03:16, 17:03:57 | Chưa xác định nguyên nhân từng lỗi. |

Tỷ lệ hoàn tất thao tác demo là **3/4 (75%)**, hủy **1/4 (25%)**. Mẫu gồm lượt thao tác, không đại diện cho 4 người dùng. Không có sự kiện `js_crash`, `delegation_created` hoặc `api_request` trong khung giờ này. Không có cơ sở kết luận tỷ lệ thành công của API điểm danh.

Sentry ghi nhận SDK `sentry.javascript.react-native` ở cả ba lượt hoàn tất. Trường platform là `other` và không có tên hệ điều hành. Việc xác định thiết bị Android dựa trên ảnh và log Metro. Chưa thể tách thiết bị chỉ bằng dữ liệu Sentry.

## Đối chiếu ma trận Android

| Ca | Ảnh theo thứ tự gửi | Thực tế | Cần xác minh tiếp |
| --- | --- | --- | --- |
| 05 · US03 | 5 | Mẫu hiển thị bán kính 50 m và tọa độ thiết bị. | Lưu, mở lại, kiểm tra 20 m và 100 m. |
| 07 · US04, 11 · US06 | 4 | Màn hình phiên đang mở có đồng hồ và sĩ số mẫu. | Đối chiếu với máy thứ hai và API thật. |
| 09 · US05 | 6 | Có thẻ ca được ủy quyền trong dữ liệu mẫu. | Thực hiện bàn giao thật, xác nhận phía người nhận và thu hồi. |
| 12 · US07, 17 · US08 | 1–3 | Có hộp xác nhận, thông báo thành công và nút bị khóa sau khi hoàn tất. | Kiểm tra GPS, liên kết thiết bị, lưu server và chặn điểm danh trùng. |
| 20 · #64 | 1–5 | Sentry nhận sự kiện tương tác, GPS và lỗi JS cùng thời điểm thử. | Thử lại với APK độc lập có gắn DSN và API thật. |

## Vấn đề cần kiểm tra

1. **Dữ liệu mẫu không nhất quán trong mã nguồn.** Trong [màn hình Guest](../../apps/mobile/app/(guest)/index.tsx), thẻ sinh viên ghi cố định A2–301, 09:30–11:30. Hộp xác nhận ghi cố định A201, 07:30–09:50. Chênh lệch này có sẵn trong mã, chưa có bằng chứng Restart làm đổi ca. Khi tích hợp API, dùng chung dữ liệu phiên cho cả hai vị trí và thông báo thành công.
2. **Kết quả xác thực mẫu.** Thông tin thiết bị, Bluetooth và tỷ lệ khớp khuôn mặt trong hộp xác nhận là dữ liệu tĩnh. Không dùng làm bằng chứng xác thực thật.
3. **Lỗi JS khi thử.** Metro có cảnh báo `SplashModule.internalMaybeHideAsync is not a function`. Sentry đã loại nội dung exception để bảo vệ dữ liệu, chưa thể quy cả ba lỗi cho cảnh báo này. Thử mở lại ứng dụng và đối chiếu từng mốc giờ.

## Đợt 2 · 17:19–17:20 (UTC+7) · Từ chối quyền vị trí

**Test 01 · Đạt phần cảnh báo và ghi nhận từ chối quyền** trên Expo Go, màn hình tạo mẫu của giảng viên (một phần ca 06, US03).

| Thời điểm | Bằng chứng | Kết quả |
| --- | --- | --- |
| 17:19 | [Quyền vị trí của Expo Go](evidence/2026-12-24/gps-permission-denied.png) | Android đang chọn “Không cho phép”. |
| 17:20 | [Cảnh báo trong QuickAttend](evidence/2026-12-24/gps-warning.png) | Khi yêu cầu lấy vị trí, ứng dụng hiện “Lỗi vị trí” và hướng dẫn cấp quyền trong cài đặt. |
| 17:20:50 | [Sentry gps_result](https://quickattend.sentry.io/issues/7916301483/) · ID `0e1eb8c97603493da6de90b6045912ac` | Ghi nhận `result=denied`, `level=info`. |

Sentry không ghi nhận `js_crash` trong khoảng này. Hai sự kiện `js_error` lúc 17:20:04 và 17:20:33 xảy ra trước sự kiện từ chối quyền. Chưa xác định nguyên nhân. Cần thử lấy lại vị trí sau khi cấp quyền và kiểm tra riêng luồng sinh viên.

## Đợt 3 · 17:23–17:24 (UTC+7) · Điểm danh khi mất mạng

**Test 02 · Đạt phần nhận biết mất mạng, lưu tạm và xử lý hàng đợi mô phỏng** trên Expo Go. Phần đồng bộ với máy chủ của ca 15 (US07) còn chờ tích hợp API.

| Thời điểm | Bằng chứng | Quan sát |
| --- | --- | --- |
| 17:23 | [Chế độ máy bay](evidence/2026-12-24/offline-detected.png) | Ứng dụng hiện “Chế độ ngoại tuyến” và cho phép bắt đầu điểm danh. |
| 17:23 | [Xác nhận lưu tạm](evidence/2026-12-24/offline-queued.png) | Sau khi xác nhận, ứng dụng hiện “Đã lưu tạm ngoại tuyến”. |
| 17:24 | [Kết nối lại Wi-Fi](evidence/2026-12-24/offline-sync-demo.png) | Giao diện báo “Đồng bộ thành công!” cho 1 bản ghi. |
| 17:24:09 | [Sentry offline_sync](https://quickattend.sentry.io/issues/7916326011/) · ID `f4a84d71bdc04a0b91bb33147097f8cb` | Một lượt có `mode=demo`, `result=success`. |

Tên và mã sinh viên trên ảnh là dữ liệu mẫu cố định của màn hình Guest. [Hook mạng](../../apps/mobile/src/hooks/useNetworkSync.ts) gọi [hàng đợi](../../apps/mobile/src/services/offlineQueue.ts) không kèm hàm gửi. Ứng dụng giả lập thành công sau 600 ms rồi loại bản ghi khỏi hàng đợi. Thông báo “đã tự động gửi” có thể gây hiểu nhầm. Khi có API, cần kiểm tra bản ghi còn sau khi khởi động lại lúc mất mạng, chỉ xóa sau khi máy chủ xác nhận và không tạo trùng khi kết nối lại lần hai.

Sentry không ghi nhận `api_request`, `guest_checkin_attempted`, `guest_checkin_queued` hoặc `js_crash` trong khung giờ trên. Không suy ra số lần thử ngoại tuyến từ Sentry vì sự kiện có thể mất khi thiết bị ngắt mạng. Có một [js_error](https://quickattend.sentry.io/issues/7916299460/) lúc 17:23:25, chưa xác định nguyên nhân.

## Đợt 4 · 17:29–17:30 (UTC+7) · Khóa màn hình trong phiên

**Test 03 · KHÔNG ĐẠT · [#73](https://github.com/QuickAttend-Team/QuickAttend/issues/73)** trên Expo Go, luồng giảng viên, phần khóa màn hình của ca 08 (US04). Theo người thử, đồng hồ đứng yên khi khóa máy và chỉ giảm 3 giây trong khoảng từ khi mở khóa đến khi chụp ảnh thứ hai.

| Thời điểm | Minh chứng | Đồng hồ còn lại |
| --- | --- | --- |
| 17:29 | [Trước khi khóa](evidence/2026-12-24/countdown-before-lock.png) | 09:15 |
| 17:30 | [Sau khi mở khóa và chụp ảnh](evidence/2026-12-24/countdown-after-unlock.png) | 09:12 |

**Cách tái hiện.** Mở phiên 10 phút, chụp thời gian còn lại, khóa màn hình khoảng 60 giây rồi mở khóa và quan sát đồng hồ. Không bấm Restart hay gia hạn.

**Mong đợi.** Nếu khóa đúng 60 giây từ mốc 09:15, đồng hồ phải còn khoảng 08:15 khi mở khóa và 08:12 sau 3 giây thao tác. Độ lệch ước tính khoảng một phút. Giờ hệ thống trên ảnh chỉ hiển thị đến phút nên không thể suy ra thời gian khóa chính xác từ ảnh.

**Ảnh hưởng và hướng xử lý.** Giảng viên có thể thấy thời gian còn lại dài hơn thực tế. [useCountdown](../../apps/mobile/src/hooks/useCountdown.ts) trừ một giây mỗi lần hàm hẹn giờ chạy, không tính bù khoảng thời gian bị gián đoạn. Theo dõi trong [#59](https://github.com/QuickAttend-Team/QuickAttend/issues/59). Khi ứng dụng trở lại trạng thái hoạt động, tính lại theo mốc kết thúc phiên và kiểm tra cả trường hợp phiên đã hết hạn trong lúc khóa. Sentry không ghi nhận sự kiện mở ứng dụng mới, `js_error` hay `js_crash` trong hai phút này.

## Đợt 5 · 17:33–17:34 (UTC+7) · Buộc dừng rồi mở lại

**Test 04 · KHÔNG ĐẠT · [#74](https://github.com/QuickAttend-Team/QuickAttend/issues/74)** tiêu chí tự khôi phục phiên giảng viên trên Expo Go (ca 08, US04).

| Thời điểm | Minh chứng | Kết quả |
| --- | --- | --- |
| 17:33 | [Trước khi buộc dừng](evidence/2026-12-24/session-before-force-stop.png) | Màn hình phiên đang mở, còn 09:57. |
| 17:34 | [Sau khi mở lại QuickAttend](evidence/2026-12-24/home-after-force-stop.png) | Ứng dụng hiện màn hình chọn vai trò, không tự quay lại phiên đang mở. |

**Đối chiếu Sentry.** [Mở phiên demo](https://quickattend.sentry.io/issues/7916300144/) lúc 17:33:15, sau đó có hai sự kiện [app_started](https://quickattend.sentry.io/issues/7916291198/) lúc 17:34:08 và 17:34:10. Số sự kiện không xác định số lần buộc dừng. Có [js_error](https://quickattend.sentry.io/issues/7916299460/) lúc 17:33:09 và 17:34:08, chưa xác định nguyên nhân. Không ghi nhận `js_crash` trong hai phút này.

**Chẩn đoán và kiểm tra lại.** [Store phiên](../../apps/mobile/src/stores/sessionStore.ts) chỉ giữ trạng thái trong bộ nhớ và khởi tạo `activeSessionId` bằng `null`. [Màn hình khởi động](../../apps/mobile/app/index.tsx) chưa tìm lại phiên đang hoạt động. Sau khi mobile [#59](https://github.com/QuickAttend-Team/QuickAttend/issues/59) kết nối với API [#56](https://github.com/QuickAttend-Team/QuickAttend/issues/56), thử lại trên APK bằng tài khoản giảng viên đã đăng nhập. Đối chiếu mã phiên, `endsAt` và `remainingSeconds` với `GET /api/v1/sessions/active`. Kiểm tra không tạo phiên trùng và không khôi phục phiên đã hết hạn. Lần thử này chưa xác minh trạng thái dữ liệu trên máy chủ.

Các ca kiểm thử APK độc lập trong [ma trận](test-plan.md) vẫn cần chạy trên bản phát hành.
