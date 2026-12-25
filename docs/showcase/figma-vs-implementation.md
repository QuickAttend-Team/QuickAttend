# Bảng Đối Chiếu Thiết Kế Figma (Assignment 2) vs. Bản Triển Khai Cuối Cùng (Assignment 3 — Mục 2.3 & 4.1)

Tài liệu này tổng hợp các khác biệt quan trọng giữa bản mẫu thiết kế Figma ở **Assignment 2** và ứng dụng thực tế **QuickAttend v1.0.1** ở **Assignment 3**, kèm lý do kỹ thuật/UX từ Usability Testing và kiểm thử Android thật (`docs/qa/android-expo-2026-12-24.md`), đồng thời liệt kê bộ ảnh chụp màn hình cần chuẩn bị cho báo cáo cuối kỳ.

---

## 1. Bảng giải thích các khác biệt đáng kể giữa Figma (A2) và Bản triển khai cuối cùng (A3)

| STT | Màn hình / Luồng | Thiết kế Figma (Assignment 2) | Bản triển khai cuối cùng (Assignment 3 — v1.0.1) | Lý do thay đổi (Usability Testing & Thực tế kỹ thuật) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Đăng nhập & Đăng ký (`(auth)/login.tsx`, `(auth)/register.tsx`)** | Chỉ có 1 form Đăng nhập đơn giản, không có nút hiện/ẩn mật khẩu rõ ràng và chưa tách riêng luồng đăng ký Host/Guest. | Bổ sung màn hình **Đăng ký 2 vai trò** (Giảng viên `.edu`/`.edu.vn` & Sinh viên tự động hiển thị thẻ **Hardware UUID**), mật khẩu ẩn mặc định (`secureTextEntry`) kèm **nút con mắt bật/tắt**, và **lỗi validate inline** ngay dưới từng trường nhập. | Kết quả Usability Testing cho thấy người dùng mới dễ nhầm giữa đăng ký GV và SV, đồng thời hay gõ sai mật khẩu dài trên di động khi không có nút xem trước mật khẩu. |
| 2 | **Tiêu đề môn học & Responsive (`(host)/index.tsx`, `(host)/session.tsx`)** | Tiêu đề môn học đặt 1 dòng cố định (`numberOfLines={1}`), một số badge nằm ngang dễ đè chữ trên màn hình nhỏ 360dp. | Cho phép tiêu đề môn học tự động xuống tối đa 2 dòng (`numberOfLines={2}`, `flexShrink: 1`) và dùng `flexWrap: "wrap"` cho các hàng pill/badge. | Tránh cắt cụt tên môn học tiếng Việt dài (ví dụ: *"Phát triển Ứng dụng Di động - CO3043"*) trên các dòng điện thoại Android màn hình hẹp. |
| 3 | **Màn hình Phiên đang mở của Giảng viên (`(host)/session.tsx`)** | Chỉ hiện số lượng tổng hợp và danh sách mẫu ngắn (`RECENT_STUDENTS`, nút xem danh sách vắng cố định). | Kết nối dữ liệu thật từ `GET /api/v1/sessions/:id/attendances` (polling 4 giây + pull-to-refresh); bổ sung **3 bộ lọc & nhãn trạng thái màu sắc** (`VALID` xanh lá, `FLAGGED` cam, `REJECTED` đỏ) và khối **Cảnh báo Heartbeat** (pin yếu / mạng yếu) từ máy sinh viên. | Đáp ứng yêu cầu nghiệp vụ US06 & chống gian lận thực tế: giảng viên cần phân biệt tức thì sinh viên hợp lệ, sinh viên tín hiệu GPS yếu cần đối soát, sinh viên ngoài vùng bị từ chối, và sinh viên sắp sập nguồn. |
| 4 | **Xác thực điểm danh Sinh viên (`(guest)/index.tsx`)** | Mô phỏng đồng thời cả Bluetooth Beacon lẫn Sinh trắc khuôn mặt 99.4% trên UI tĩnh; thời gian/phòng giữa thẻ chính và Bottom Sheet bị lệch. | Đồng bộ **1 nguồn dữ liệu duy nhất** từ `GET /api/v1/sessions/active`; thay các dòng mô phỏng tĩnh bằng trạng thái **GPS Geofencing thật** (kèm sai số ±m), **Hardware UUID thật** của máy và **Trạng thái mạng Online/Offline**; thêm ô tìm theo **Mã phiên 6 số** và nút **Gửi Heartbeat**. | Loại bỏ dữ liệu giả không nhất quán đã ghi nhận trong đợt QA Android (`docs/qa/android-expo-2026-12-24.md`), giúp sinh viên nắm đúng trạng thái thực tế của thiết bị trước khi bấm xác nhận. |
| 5 | **Phản hồi sau điểm danh (`FeedbackBottomSheet.tsx`)** | Thiết kế ban đầu chỉ tập trung vào 3 trạng thái cơ bản (Thành công, Ngoài phạm vi, Sai thiết bị), chưa có nút thử lại trực tiếp và thiếu trạng thái Offline Queue. | Hoàn thiện **đủ 4 trạng thái thực tế**: (1) **Thành công** (tích xanh, môn, phòng, giờ, khoảng cách mét + nhãn `FLAGGED` nếu GPS yếu), (2) **Ngoài vùng GPS** (hiển thị khoảng cách lệch bằng mét + nút **Thử lại** 1 chạm), (3) **Sai thiết bị** (thẻ khóa Hardware UUID), (4) **Đã lưu ngoại tuyến** (số bản ghi chờ trong Offline Queue). | Giảm tỷ lệ rớt luồng (drop-off) khi sinh viên đứng sát mép phòng học hoặc rớt Wi-Fi trong giảng đường kín; sinh viên có thể bấm **Thử lại** ngay mà không cần đóng mở lại luồng. |
| 6 | **Trạng thái hệ thống toàn app (`AppStateViews.tsx`)** | Figma chỉ minh họa trạng thái có sẵn dữ liệu (Happy Path). | Bổ sung đồng nhất trên toàn ứng dụng: **Skeleton Loading**, **Empty State** (GV chưa có mẫu ca / chưa có SV điểm danh / SV chưa thấy phiên mở), **Error State** (kèm nút Thử lại), và **Offline Banner** hiển thị trạng thái mất mạng & số bản ghi chờ đồng bộ. | Đảm bảo không xuất hiện màn hình trắng hoặc giao diện treo khi mạng chập chờn hoặc người dùng mới lần đầu đăng nhập. |
| 7 | **Khôi phục phiên & Đồng hồ đếm ngược (`useRealtimeCountdown.ts`, `sessionStore.ts`)** | Chưa thiết kế luồng quay lại phiên khi buộc dừng app hoặc khóa màn hình. | Neo đồng hồ theo mốc `endsAt` thực từ máy chủ + lắng nghe `AppState` khi mở khóa máy (`#73`); lưu token bền vững và tự động khôi phục phiên đang chạy của GV khi mở lại app (`#74`), kèm banner **"Phiên đang mở — Theo dõi ngay"**. | Khắc phục trực tiếp 2 lỗi nghiêm trọng phát hiện trong đợt kiểm thử Android thật ngày 24/12/2026 (`#73`, `#74`). |

---

## 2. Danh mục Bộ ảnh Chụp Màn hình Ứng dụng Thật theo Luồng chính (Cho Báo cáo Mục 2.3 & 4.1)

Khi chụp màn hình trên thiết bị Android thật kết nối Database Production (`https://quickattend-api.onrender.com/api`), chụp theo đúng 8 nhóm ảnh sau để đưa vào báo cáo và slide bảo vệ:

| Mã ảnh | Luồng nghiệp vụ | Thao tác chụp trên Android thật | Điểm cần thấy rõ trên ảnh |
| :---: | :--- | :--- | :--- |
| `01-auth-login-register.png` | US01 & US02 — Xác thực | Mở màn hình Đăng nhập (test lỗi inline + nút mắt mật khẩu) và màn hình Đăng ký tab Sinh viên (hiện thẻ Hardware UUID tự động) & tab Giảng viên (`.edu.vn`). | Validate inline rõ, mật khẩu ẩn kèm nút con mắt, thẻ Hardware UUID. |
| `02-host-dashboard-templates.png` | US03 — Mẫu ca học & Empty State | Chụp màn hình Quản lý điểm danh (1 ảnh Empty State tài khoản GV mới + 1 ảnh đã có mẫu `CO3043 - H6-602` không bị cắt chữ). | Tên môn học đầy đủ 2 dòng, chip phòng/GPS/thời lượng, nút `Bắt đầu ngay`. |
| `03-host-session-live.png` | US04 & US06 — Phiên thời gian thực | GV bấm mở phiên -> SV trên máy thứ 2 bấm điểm danh -> chụp màn hình GV tự cập nhật tên SV, sĩ số, trạng thái `VALID` / `FLAGGED` / `REJECTED`. | Mã phiên 6 số thật, đồng hồ đếm ngược, danh sách SV thật từ DB. |
| `04-host-heartbeat-delegation.png` | US05 & Heartbeat | SV bấm nút báo pin yếu/mạng yếu -> GV thấy thẻ **Cảnh báo Heartbeat** màu cam + ảnh modal **Bàn giao quyền** nhập email `.edu.vn`. | Khối cảnh báo Heartbeat rõ ràng và xác nhận bàn giao thật. |
| `05-guest-one-tap-success.png` | US07 & US08 — Điểm danh thành công | SV mở app thấy ca học thật -> bấm `ĐIỂM DANH NGAY` -> xác nhận -> hiện `FeedbackBottomSheet` trạng thái **Thành công (Tích xanh)**. | Môn học, phòng học, giờ chính xác đến giây, khoảng cách GPS tính bằng mét. |
| `06-guest-out-of-bounds-retry.png` | US08 — Ngoài vùng GPS | SV đứng ngoài bán kính phòng học (hoặc mẫu tọa độ khác vị trí hiện tại) -> xác nhận -> hiện `FeedbackBottomSheet` **Ngoài vùng GPS**. | Hiển thị rõ số mét lệch ngoài bán kính + nút **Thử lại** nổi bật. |
| `07-guest-device-mismatch.png` | US02 & US08 — Khóa Hardware UUID | Đăng nhập tài khoản SV đã liên kết máy A trên máy B (ví dụ `nhan.nguyen@hcmut.edu.vn`) -> hệ thống chặn và hiện cảnh báo sai thiết bị. | Thông báo khóa phần cứng 1 máy / 1 SV rõ ràng. |
| `08-guest-offline-queue-sync.png` | US07 — Ngoại tuyến & Tự đồng bộ | Bật Chế độ máy bay -> hiện **Offline Banner** -> bấm điểm danh -> hiện `FeedbackBottomSheet` **Đã lưu ngoại tuyến** -> bật lại Wi-Fi -> thông báo đồng bộ thành công lên DB. | Không mất dữ liệu khi mất mạng; bản ghi xuất hiện trên máy GV với nhãn `Offline Sync`. |

---

## 3. Xuất & Công khai Product Showcase Poster khổ A0 (`841mm × 1189mm`)

- **File PDF thành phẩm:** [`docs/showcase/QuickAttend-Poster-A0.pdf`](./QuickAttend-Poster-A0.pdf) (đúng chuẩn kích thước khổ A0: `841mm × 1189mm`, 1 trang duy nhất, nhúng đầy đủ font tiếng Việt Plus Jakarta Sans và QR Code chuẩn ISO/IEC 18004).
- **File mã nguồn HTML:** [`docs/showcase/poster-a0.html`](./poster-a0.html)
- **Tái tạo lại PDF khi đổi link Landing Page / APK mới:**
  ```sh
  node docs/showcase/build-poster.mjs --apk-url="https://github.com/QuickAttend-Team/QuickAttend/releases/tag/v1.0.1"
  ```
- **Kiểm tra công khai bằng trình duyệt ẩn danh:**
  1. Tải file `docs/showcase/QuickAttend-Poster-A0.pdf` lên **GitHub Release v1.0.1** (hoặc Google Drive ở chế độ *"Bất kỳ ai có đường liên kết đều có thể xem"*).
  2. Mở đường link trực tiếp trong **cửa sổ ẩn danh (Incognito)** để xác nhận không yêu cầu đăng nhập và hiển thị sắc nét toàn trang A0.
  3. Dùng camera điện thoại quét trực tiếp mã QR ở góc dưới bên phải Poster để xác nhận mở đúng Landing Page / trang tải APK.
