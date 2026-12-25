# Báo cáo kiểm thử và giám sát QuickAttend

**Thử nghiệm người dùng** · [Kịch bản cho 3 người](68-kich-ban.md) · [Phiếu phản hồi](68-phan-hoi.md) · [Phân tích sơ bộ và bảng tổng hợp](69-danh-gia.md)

**Milestone 3 · 24–25/12/2026 · Expo Go SDK 52 · UTC+7**

**[Điểm danh GPS và kiểm tra lại sau #82](geofence-2026-12-25.md)** · Hai phiên trên Expo Go cho kết quả đúng khi đứng ngoài và trong vùng. 82/82 kiểm thử API và mobile cùng 9/9 kịch bản PostgreSQL đạt cục bộ. Chờ kiểm tra lại trên máy chủ đã triển khai và APK độc lập.

**[Kiểm tra lại ngày 25/12](retest-2026-12-25.md)** · Người thử xác nhận **#73 và #74 đều đạt trên điện thoại Android qua Expo Go**. [72/72 kiểm thử cục bộ đạt](test-results-2026-12-25.md), gồm 55 ca API và 17 ca mobile. Còn chờ nghiệm thu APK độc lập.

## Đợt đầu ngày 24/12

| Hạng mục | Kết quả đã xác minh | Còn cần kiểm tra |
| --- | --- | --- |
| [#64 · Sentry](https://github.com/QuickAttend-Team/QuickAttend/issues/64) | Hai project nhận sự kiện từ mobile và API. Đã đo lượt điểm danh demo, kết quả GPS và thời gian xử lý HTTP. | Xác minh lại sự kiện từ bản APK độc lập với API thật. |
| [#65 · Tự động](https://github.com/QuickAttend-Team/QuickAttend/issues/65) | [Log kiểm thử](test-results.md) ghi 47 đạt, 0 lỗi, 0 bỏ qua. Typecheck, build và lint đều đạt cục bộ. | Kiểm tra GitHub Actions trên PR và tải artifact `qa-test-results`. Chưa kiểm thử tích hợp với PostgreSQL thật. |
| [#65 · Thiết bị](https://github.com/QuickAttend-Team/QuickAttend/issues/65) | Đã thử luồng giảng viên và sinh viên trên Expo Go. Hai lỗi cần kiểm tra lại sau sửa. | Chạy [20 ca US01–US08 và giám sát](test-plan.md) trên APK. Đo độ trôi GPS trong nhà ở đợt thực địa. |

Lần thử điện thoại dùng mã nền `ccd434b` với thay đổi giám sát cục bộ. Sau khi tích hợp [PR #72](https://github.com/QuickAttend-Team/QuickAttend/pull/72) ở `47ae7bf`, nhóm chạy lại kiểm thử tự động. Kết quả trên điện thoại chưa bao gồm lần tích hợp này.

## Kết quả trên điện thoại

Mã Test thuộc đợt Expo Go. Cột “Ca APK” dẫn chiếu sang ma trận phát hành. Xem [nhật ký từng đợt, ảnh và sự kiện Sentry](android-expo-2026-12-24.md).

| Test | Ca APK | Mong đợi | Quan sát và đánh giá |
| --- | --- | --- | --- |
| 01 · Từ chối GPS | 06 | Hướng dẫn cấp lại quyền | **Đạt phần cảnh báo.** Màn hình tạo mẫu báo lỗi vị trí, Sentry ghi `denied`. Cần thử cấp lại quyền. |
| 02 · Mất mạng | 15 | Lưu tạm và gửi đúng một lần khi có mạng | **Đạt một phần.** Giao diện báo đồng bộ 1 bản ghi sau khi bật Wi-Fi. Hàng đợi dùng `mode:demo`, chưa xác nhận lưu trên máy chủ. |
| 03 · Khóa máy khoảng 60 giây | 08 | Đồng hồ tính cả thời gian khóa | **Không đạt · [#73](https://github.com/QuickAttend-Team/QuickAttend/issues/73).** Từ 09:15 xuống 09:12. Ba giây là thời gian chụp ảnh sau mở khóa. |
| 04 · Buộc dừng | 08 | Tự trở lại đúng phiên còn hiệu lực | **Không đạt · [#74](https://github.com/QuickAttend-Team/QuickAttend/issues/74).** Trước khi dừng còn 09:57, mở lại hiện màn hình chọn vai trò. Chưa xác minh trạng thái phiên trên máy chủ. |
| 05 · Độ trôi GPS | 19 | So sánh vị trí đo với điểm chuẩn | **Tạm hoãn.** Chưa có dữ liệu thực địa. |

## Minh chứng Sentry

Từ **17:02:00 đến 17:04:59**, có 4 lượt mở hộp điểm danh, 3 lượt hoàn tất demo (75%) và 1 lượt hủy (25%). Người thử đã khởi động lại ứng dụng nhiều lần. Các tỷ lệ này chỉ mô tả thao tác trong đợt thử. Chưa đo số người dùng riêng biệt hay tỷ lệ điểm danh thành công trên máy chủ.

| Nhóm | Ảnh dashboard | Cách đọc |
| --- | --- | --- |
| Điểm danh | [Bắt đầu](evidence/2026-12-24/sentry-checkin-attempted.png) · [Hoàn tất](evidence/2026-12-24/sentry-checkin-completed.png) · [Hủy](evidence/2026-12-24/sentry-checkin-cancelled.png) | Một lượt đóng hộp xác nhận có `result:cancelled`. |
| Giảng viên | [Mở phiên](evidence/2026-12-24/sentry-host-session.png) · [GPS](evidence/2026-12-24/sentry-gps-success.png) | Trong ba phút có 1 lần mở phiên demo và 1 lần lấy vị trí thành công ở màn hình tạo mẫu. |
| Độ ổn định | [Lỗi JavaScript](evidence/2026-12-24/sentry-js-error.png) | Trong ba phút có 3 `js_error` chưa rõ nguyên nhân, không ghi nhận `js_crash`. |
| API · đợt thử riêng | [Tổng quan](evidence/2026-12-24/sentry-api-overview.png) · [Chi tiết bàn giao](evidence/2026-12-24/sentry-api-delegation.png) | Có yêu cầu thử thành công và lỗi 500 chủ động. Thời gian 17 ms thuộc một phản hồi 2xx của nghiệp vụ bàn giao. Chưa có số đo độ trễ điểm danh. |

Ảnh dashboard hiển thị tổng tích lũy ở các khoảng thời gian khác nhau. Để đối chiếu, lọc theo giờ trong nhật ký và áp dụng [quy tắc tính chỉ số, phân biệt demo và cấu hình Sentry](monitoring.md). Các liên kết Sentry yêu cầu quyền xem dự án.
