# Kế hoạch kiểm thử Android · [#65](https://github.com/QuickAttend-Team/QuickAttend/issues/65)

**Trạng thái** · [47/47 test tự động đạt trên máy phát triển](test-results.md). [Báo cáo Expo Go trên điện thoại thật](README.md) ghi nhận hai lỗi. Còn chờ GitHub Actions và kiểm thử APK độc lập trước khi xác nhận phát hành.

## Phạm vi và cách chạy

Đối chiếu [US01–US08](../user_stories.md), [thiết kế API](../architecture.md) và [chỉ số Sentry](monitoring.md). Từ thư mục gốc, dùng Node 24+ và pnpm 12.18.0. Prisma cần `DATABASE_URL` hợp lệ để sinh client. Không cần migrate, reset hoặc kết nối cơ sở dữ liệu cho bộ test này.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm typecheck
pnpm build
pnpm lint
pnpm test
```

| Phạm vi tự động | Bằng chứng trong `apps/api/tests` | Giới hạn |
| --- | --- | --- |
| Tài khoản, thiết bị | `identity.test.ts`, `authMiddleware.test.ts`, `deviceBinding.test.ts` | Định dạng dữ liệu, xác thực JWT, phân quyền và luật liên kết. Chưa kiểm tra OTP thật. |
| Mẫu, phiên | `templates.test.ts`, `sessionContracts.test.ts`, `sessions.test.ts` | Schema, thời gian, quyền quản lý và tổng hợp sĩ số. Chưa thử ghi và đọc lại từ PostgreSQL. |
| HTTP sau PR #72 | `http.test.ts` | Kiểm tra 401 khi thiếu xác thực ở `/api/v1/auth/me`, `/api/v1/templates` và `/api/v1/sessions/active`. |
| Bàn giao | `delegation.test.ts`, `http.test.ts` | HTTP Express thật, lưu trong bộ nhớ. Chưa kiểm tra hai thiết bị đồng thời. |
| Điểm danh và GPS | `attendance.test.ts`, `geofence.test.ts` | Schema, dữ liệu đồng bộ, thuật toán, mã thiết bị. Chưa có API ghi nhận điểm danh. |
| Giám sát | `monitoring.test.ts`, `http.test.ts` | Lọc dữ liệu, HTTP và SDK Node gửi sự kiện tới localhost. Route thử cho check-in và sync chỉ tồn tại trong test. |

## Xác minh đóng gói cục bộ

Đã chạy thành công các lệnh trên ở Windows với Node 26.13.0. Đã xuất bundle Hermes Android bằng Expo với DSN thử nghiệm trên loopback sau khi làm mới cache. Kiểm tra bundle có DSN thử, tên sự kiện mở phiên, bắt đầu, hoàn tất và hủy điểm danh, bàn giao, GPS, đồng bộ và lỗi JS. Sau đó đã [đối chiếu ảnh Android qua Expo Go với sự kiện trên Sentry](android-expo-2026-12-24.md).

## Chuẩn bị đợt kiểm thử thật

- Ghi mã bản build, commit, thời gian, người thử, mẫu điện thoại và phiên bản Android. Dùng APK cùng phiên bản trên hai thiết bị, API thử nghiệm truy cập được, tài khoản giả H1/H2 và G1/G2.
- Cài mới, kiểm tra quyền ban đầu, tạo một phòng thử có tâm xác định và một mẫu với thời lượng 5 phút. Dùng Wi-Fi, dữ liệu di động và chế độ máy bay. Đo thời gian từ lúc chạm đến lúc có phản hồi.
- Với mỗi ca, ghi trạng thái Đạt / Lỗi / Bị chặn, kết quả quan sát, đường dẫn minh chứng và số issue nếu có. Lưu một bản ma trận riêng cho mỗi build. Chỉ đánh Đạt khi so khớp UI với dữ liệu phía máy chủ cho luồng cần lưu.
- Dùng tên tệp `<build>-<mã ca>-<lần thử>`. Che tên, email, mã sinh viên, UUID, tọa độ và token trước khi chia sẻ. Chỉ dùng ảnh hoặc video khi có sự đồng ý.

## Ma trận thực thi

Cột cuối ghi các hạn chế phát hiện khi đọc mã nguồn. Ma trận này dành cho APK độc lập. Kết quả chạy thử qua Expo Go được ghi riêng ở trên.

| Mã | Kịch bản và thao tác | Kết quả mong đợi | Thực tế | Vấn đề / bằng chứng |
| --- | --- | --- | --- | --- |
| 01 · US01 | H1 đăng ký email trường, kích hoạt OTP, đăng nhập lại | Có ROLE_HOST và quyền tạo mẫu | Chưa chạy | Kiểm tra tích hợp mobile với API tài khoản và OTP |
| 02 · US01 | Thử email ngoài trường, mật khẩu ngắn và OTP sai | Chỉ rõ lỗi, không cấp quyền | Chưa chạy | Chờ OTP |
| 03 · US02 | G1 đăng ký, mở lại app, đăng nhập ở máy thứ hai | Máy cũ giữ liên kết, máy mới bị chặn | Chưa chạy | Cần hai máy |
| 04 · US02 | G2 dùng thiết bị đã liên kết G1 | Không thể chiếm liên kết | Chưa chạy | Chờ lưu liên kết |
| 05 · US03 | Lấy GPS, lưu lần lượt mẫu 20/50/100 m, khởi động lại | Hiện đúng thẻ, tên phòng và cấu hình đã lưu | Chưa chạy | Store hiện ở bộ nhớ |
| 06 · US03 | Bỏ trống tên, nhập phòng sai, từ chối GPS rồi cấp lại | Không lưu dữ liệu lỗi, có hướng dẫn và cho thử lại | Chưa chạy | [Expo Go · Test 01](android-expo-2026-12-24.md) đã hiện cảnh báo từ chối quyền |
| 07 · US04 | Chạm mở mẫu 5 phút, nhấn nhanh hai lần | Một phiên duy nhất, đếm ngược đúng, G1 thấy phiên | Chưa chạy | Phiên demo |
| 08 · US04 | Khóa màn hình 60 giây, mở lại, buộc dừng rồi khởi động lại | Khôi phục đúng phiên và thời gian, không mở trùng | APK chưa chạy | Expo Go gặp lỗi [đồng hồ #73](https://github.com/QuickAttend-Team/QuickAttend/issues/73) và [khôi phục phiên #74](https://github.com/QuickAttend-Team/QuickAttend/issues/74) · [#59](https://github.com/QuickAttend-Team/QuickAttend/issues/59) |
| 09 · US05 | H1 giao mẫu cho H2, H2 mở phiên, H1 thu hồi | H2 nhận đúng ca, mất quyền sau thu hồi hoặc hết hạn | Chưa chạy | Cần hai máy |
| 10 · US05 | Tự bàn giao, dùng email sai, tắt API khi gửi | Không báo thành công khi API từ chối hoặc mất kết nối | Chưa chạy | Mobile có nhánh trả thành công giả |
| 11 · US06 | G1 trong vùng, G2 ngoài vùng, H1 theo dõi rồi đóng phiên | Đếm đúng, phân loại chính xác, chặn lượt sau khi đóng | Chưa chạy | Dashboard dùng danh sách mẫu |
| 12 · US07 | G1 trong vùng, GPS sẵn sàng, chạm điểm danh | Phản hồi dưới 3 giây, không cần quét QR, ghi đúng một lần | Chưa chạy | Đang dùng bộ đếm thời gian giả lập |
| 13 · US07 | Từ chối GPS, tắt định vị, bật lại và thử lại | Không báo có mặt khi thiếu GPS, cho khôi phục quyền | Chưa chạy | Màn hình guest chưa gọi lấy GPS thật |
| 14 · US07 | Từ chối Camera khi quét QR, trở về luồng GPS | Không crash, hướng dẫn cấp quyền, GPS vẫn dùng được | Chưa chạy | QR đang mô phỏng |
| 15 · US07 | Mất mạng lúc xác nhận, mở lại app, kết nối lại hai lần | Lưu đúng một bản, chỉ xóa sau khi server xác nhận | Chưa chạy | [Expo Go · Test 02](android-expo-2026-12-24.md) mới thử đồng bộ mô phỏng |
| 16 · US07 | Mất mạng lúc gửi, cho API trả lỗi rồi thử lại | Giữ bản lỗi, tăng số lần thử, không ghi trùng | Chưa chạy | Chờ API đồng bộ |
| 17 · US08 | Xác nhận đúng thiết bị rồi thử lại cùng ca | Hiện kết quả và giờ chính xác, không tăng sĩ số lần hai | Chưa chạy | Chờ lưu điểm danh |
| 18 · US08 | Ngoài bán kính, GPS giả hoặc thiết bị khác | Nêu đúng lý do, không ghi hợp lệ, cho thử lại | Chưa chạy | Chờ luồng xác minh |
| 19 · US07–08 | Đo tại tầng trệt, tầng cao và phòng kín, 5 lần mỗi nơi cho từng bán kính | Đối chiếu trong/ngoài với vị trí chuẩn, ghi độ lệch theo mét và số lần từ chối nhầm | Chưa chạy | Cần đi thực địa |
| 20 · #64 | Chạy các bước [xác minh dashboard](monitoring.md) | Có sự kiện tương tác và kỹ thuật, tách demo, không lộ dữ liệu cá nhân | Chưa chạy | [Đã nhận sự kiện Expo Go và API](README.md). Chờ APK có DSN |

## Lỗi phát hiện và tiêu chí phát hành

- Đã sửa cục bộ việc trả 500 thay vì 400 cho JSON hoặc dữ liệu bàn giao sai. Test HTTP kiểm tra lại cả hai trường hợp.
- Đã sửa việc làm tròn khoảng cách trước khi so với bán kính. Test kiểm tra điểm vượt 3 cm ở cả ba bán kính.
- Khi phát hiện lỗi trên máy, ghi lại bước tái hiện, kết quả mong đợi và thực tế, mức ảnh hưởng, build, bằng chứng đã che dữ liệu, link GitHub Issue và kết quả thử lại sau sửa.
- Chỉ xác nhận phát hành khi CI đạt, các luồng chính đã qua trên APK thật, không còn lỗi crash, mất dữ liệu hay chặn luồng chính. Đính kèm artifact `qa-test-results` từ CI cùng ma trận đã điền và bằng chứng đã ẩn danh.
