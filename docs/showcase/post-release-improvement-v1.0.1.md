# Báo Cáo Cải Tiến Dựa Trên Bằng Chứng Thực Tế — Release v1.0.1 (Assignment 3 — Mục 4.4)

Tài liệu này chứng minh quy trình cải tiến sản phẩm khép kín dựa trên bằng chứng từ kiểm thử thiết bị Android thật (`[A3-13]`) và dữ liệu giám sát Sentry (`[A3-14]`) ghi nhận tại [`docs/qa/README.md`](../qa/README.md) và [`docs/qa/android-expo-2026-12-24.md`](../qa/android-expo-2026-12-24.md).

---

## 1. Bằng chứng phát hiện vấn đề từ `[A3-13]` & `[A3-14]`

Trong đợt kiểm thử thực tế ngày **24/12/2026** trên điện thoại Android qua Expo Go và đối chiếu sự kiện trên Sentry (`quickattend-mobile`), nhóm phát hiện **3 vấn đề tác động cao** trực tiếp đến trải nghiệm vận hành lớp học thật:

| Mã bằng chứng | Nguồn phát hiện | Hiện tượng thực tế (Trước cải tiến) | Tác động tới người dùng |
| :--- | :--- | :--- | :--- |
| **Issue #73** *(Test 03 — KHÔNG ĐẠT)* | `docs/qa/android-expo-2026-12-24.md` (Đợt 4) | Khi Giảng viên mở phiên 10 phút và khóa màn hình Android ~60 giây, đồng hồ chỉ tụt từ `09:15` xuống `09:12` (lệch ~1 phút) do `useCountdown` trừ 1 giây mỗi tick `setInterval`. | Giảng viên tưởng phiên vẫn còn giờ trong khi máy chủ đã đóng phiên -> sinh viên điểm danh bị báo `SESSION_CLOSED`. |
| **Issue #74** *(Test 04 — KHÔNG ĐẠT)* | `docs/qa/android-expo-2026-12-24.md` (Đợt 5) | Khi Android buộc dừng (force-stop) ứng dụng lúc phiên còn `09:57`, mở lại ứng dụng bị đẩy về màn hình chọn vai trò (`app/index.tsx`), mất trạng thái phiên vì `sessionStore` chỉ lưu trong RAM. | Giảng viên mất quyền theo dõi lớp đang điểm danh hoặc bấm mở trùng gây lỗi `409 ACTIVE_SESSION_CONFLICT`. |
| **UX Drop-off 25% & Lệch dữ liệu Guest** | `docs/qa/android-expo-2026-12-24.md` (Đợt 1 & Đợt 2, Sentry `guest_checkin_dropped` 1/4 lượt & `gps_result=denied`) | Thẻ chính màn hình Sinh viên ghi `A2–301 (09:30–11:30)` nhưng Bottom Sheet lại ghi `A201 (07:30–09:50)`; khi bị từ chối quyền GPS chưa có nút mở nhanh Cài đặt; khi đứng ngoài vùng GPS chưa báo số mét lệch và chưa có nút Thử lại 1 chạm. | Sinh viên hoang mang tưởng nhầm ca học (hủy bỏ giữa chừng) hoặc bị kẹt luồng khi cần bật lại GPS / di chuyển vào lớp. |

---

## 2. Triển khai cải tiến trên mã nguồn (Release `v1.0.1`)

### Cải tiến 1 — Đồng hồ đếm ngược neo theo mốc thời gian thực (`endsAt`) & `AppState` (Khắc phục `#73`)
- **Mã nguồn:** [`apps/mobile/src/hooks/useRealtimeCountdown.ts`](../../apps/mobile/src/hooks/useRealtimeCountdown.ts), tích hợp vào [`apps/mobile/app/(host)/session.tsx`](../../apps/mobile/app/(host)/session.tsx).
- **Cơ chế mới:**
  - Neo đồng hồ theo mốc `session.endsAt` (ISO timestamp do máy chủ PostgreSQL cấp) thay vì đếm lùi biến `secondsLeft - 1`.
  - Lắng nghe sự kiện `AppState.addEventListener("change", ...)`: ngay khi điện thoại mở khóa (`nextState === "active"`), đồng hồ tính lại chính xác `Math.ceil((targetMs - Date.now()) / 1000)` và tự đồng bộ lại trạng thái phiên từ API (kể cả khi phiên đã hết hạn trong lúc khóa máy).

### Cải tiến 2 — Lưu phiên đăng nhập bền vững & Tự khôi phục phiên Giảng viên sau buộc dừng (Khắc phục `#74`)
- **Mã nguồn:** [`apps/mobile/src/stores/sessionStore.ts`](../../apps/mobile/src/stores/sessionStore.ts), [`apps/mobile/app/index.tsx`](../../apps/mobile/app/index.tsx), [`apps/mobile/app/(host)/index.tsx`](../../apps/mobile/app/(host)/index.tsx).
- **Cơ chế mới:**
  - Lưu JWT token vào `expo-secure-store` (native) / `AsyncStorage` (fallback web) và thông tin vai trò + `activeSessionId` vào `AsyncStorage`.
  - Khi khởi động lại app sau force-stop, `app/index.tsx` gọi `hydrateSession()` -> xác thực `GET /api/v1/auth/me` -> với `ROLE_HOST`, truy vấn `GET /api/v1/sessions/active`. Nếu có phiên đang chạy trên DB, app tự điều hướng thẳng về màn hình `/(host)/session` đúng mã phiên, sĩ số và `endsAt` mà không tạo phiên trùng.
  - Trên `HostDashboardScreen`, hiển thị thêm banner nổi bật **"PHIÊN ĐANG MỞ — Theo dõi ngay"** và xử lý lỗi `409 ACTIVE_SESSION_CONFLICT` bằng hộp thoại quay lại phiên cũ trong 1 chạm.

### Cải tiến 3 — Đồng bộ dữ liệu phiên thật + Phản hồi GPS/Offline 4 trạng thái & Phím tắt Mở Cài đặt
- **Mã nguồn:** [`apps/mobile/app/(guest)/index.tsx`](../../apps/mobile/app/(guest)/index.tsx), [`apps/mobile/src/components/FeedbackBottomSheet.tsx`](../../apps/mobile/src/components/FeedbackBottomSheet.tsx), [`apps/mobile/app/(host)/create-template.tsx`](../../apps/mobile/app/(host)/create-template.tsx).
- **Cơ chế mới:**
  - Hợp nhất 1 nguồn dữ liệu duy nhất từ `GET /api/v1/sessions/active` cho cả thẻ chính, Verification Sheet và `FeedbackBottomSheet`; đồng bộ cờ `alreadyCheckedIn` từ DB nên reload app không còn reset nút điểm danh.
  - Khi GPS bị từ chối quyền, hộp thoại cảnh báo cung cấp trực tiếp nút **"Mở Cài đặt"** (`Linking.openSettings()`).
  - Khi sinh viên đứng ngoài vùng GPS, `FeedbackBottomSheet` hiển thị rõ **khoảng cách tính bằng mét** + mức vượt bán kính và nút **"Thử lại"** 1 chạm.
  - Cập nhật phiên bản phát hành trong [`apps/mobile/app.json`](../../apps/mobile/app.json) lên **`1.0.1`**.

---

## 3. Bảng kiểm chứng Trước / Sau cải tiến (Dành cho kiểm thử Android thật & Báo cáo)

| Tiêu chí kiểm chứng | Trước cải tiến (v0.1.0 / 24/12/2026) | Sau cải tiến (v1.0.1) | Trạng thái kỳ vọng trên Android thật |
| :--- | :--- | :--- | :--- |
| **Test 03 — Khóa màn hình 60 giây (`#73`)** | Đồng hồ đứng yên khi khóa máy (`09:15` → `09:12` sau 60s khóa, lệch ~57s). | Đồng hồ neo theo `session.endsAt` & tự tính lại ngay khi `AppState === "active"` (`09:15` → `08:15`, sai số ≤ 1s). | **Đạt** (Chụp ảnh trước/sau khóa 60s đối chiếu giờ hệ thống). |
| **Test 04 — Buộc dừng rồi mở lại (`#74`)** | Bị đẩy về màn hình chọn vai trò, mất phiên `09:57`. | Tự đọc SecureStore/AsyncStorage + gọi `GET /api/v1/sessions/active` và mở lại đúng màn hình phiên đang chạy, không tạo phiên trùng. | **Đạt** (Chụp ảnh trước force-stop và sau khi mở lại app). |
| **Luồng Sinh viên từ chối GPS / Ngoài vùng** | Thẻ và sheet lệch tên phòng (`A2-301` vs `A201`); không có nút Mở Cài đặt; chưa có Bottom Sheet khoảng cách + Thử lại. | 100% khớp thông tin phiên thật từ DB; nút **Mở Cài đặt** trực tiếp; `FeedbackBottomSheet` hiện khoảng cách mét + nút **Thử lại** và trạng thái **Offline Queue** đồng bộ thật qua `/api/v1/attendance/sync-offline`. | **Đạt** (Chụp ảnh Trước/Sau đưa vào Mục 4.4 báo cáo). |

---

## 4. Quy trình tạo Pull Request & Đóng gói APK Release `v1.0.1`

1. **Tạo nhánh & Pull Request liên kết Issue bằng chứng:**
   ```sh
   git checkout -b fix/a3-v1.0.1-realtime-ui-and-session-recovery
   git add apps/mobile docs/showcase
   git commit -m "feat(mobile): wire realtime auth/session/checkin APIs, 4-state feedback sheet, A0 poster and fix #73 #74 [v1.0.1]"
   git push -u origin fix/a3-v1.0.1-realtime-ui-and-session-recovery
   ```
   Trong mô tả PR, ghi rõ: `Closes #73, Closes #74` và dẫn chiếu [`docs/qa/android-expo-2026-12-24.md`](../qa/android-expo-2026-12-24.md).
2. **Đóng gói APK bản cập nhật `v1.0.1` (EAS Build):**
   ```sh
   cd apps/mobile
   # Đảm bảo EXPO_PUBLIC_API_URL=https://quickattend-api.onrender.com/api trong eas.json hoặc Expo Dashboard
   npx eas-cli build -p android --profile preview
   ```
3. **Phát hành GitHub Release `v1.0.1`:**
   - Upload file `.apk` bản `v1.0.1` và file `docs/showcase/QuickAttend-Poster-A0.pdf` lên GitHub Release tag `v1.0.1`.
   - Cập nhật link tải APK mới trên Landing Page (nếu đổi URL, chạy lại `node docs/showcase/build-poster.mjs --apk-url="<URL_MOI>"` để cập nhật mã QR trên Poster A0).
