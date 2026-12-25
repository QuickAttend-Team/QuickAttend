# Khai Báo Hỗ Trợ Của AI & Đóng Góp Sinh Viên (`AI_ASSISTANCE.md`)

Tài liệu này công khai minh bạch mức độ sử dụng công cụ AI trong quá trình hiện thực hóa mã nguồn, kiểm thử và tài liệu kỹ thuật của dự án **QuickAttend** (Môn học **CO3043 — Phát triển Ứng dụng Di động**, Nhóm **Tứ Trụ**, Trường Đại học Bách Khoa — ĐHQG TP.HCM), tuân thủ **Mục 5.1 & 5.3** của yêu cầu Assignment 3.

---

## 1. Thang Phân Loại Mức Độ Tham Gia Của AI

| Mức độ | Tên gọi | Ý nghĩa áp dụng trong dự án |
| :---: | :--- | :--- |
| **L0** | Independent Work | Sinh viên hoàn thành độc lập hoàn toàn, không dùng AI tạo nội dung hay quyết định kỹ thuật. |
| **L1** | AI-Assisted Work | Sinh viên tự thực hiện công việc chính; AI chỉ hỗ trợ giải thích lỗi, gợi ý cải thiện, rà soát code hoặc chỉnh sửa văn phong. |
| **L2** | AI-Generated with Substantial Student Contributions | AI hỗ trợ sinh một phần khung mã nguồn/boilerplate ban đầu theo đặc tả của nhóm; sinh viên trực tiếp chỉnh sửa nghiệp vụ, tích hợp hệ thống, gỡ lỗi và kiểm chứng thực tế. |
| **L3** | Predominantly AI-Generated Work | *(Không sử dụng trong dự án — mọi module đều được sinh viên làm chủ kiến trúc, chỉnh sửa và tự kiểm chứng).* |

---

## 2. Nguyên Tắc Phân Định Đóng Góp Của Nhóm

- **Hoàn toàn do sinh viên thực hiện (`L0`):**
  - Xác định bài toán thực tế tại giảng đường đại học, khảo sát và phỏng vấn người dùng (Assignment 1).
  - Hình thành ý tưởng sản phẩm **QuickAttend** (điểm danh 1 chạm + GPS Geofencing + khóa Hardware UUID + bàn giao quyền dạy thay tạm thời) và chốt phạm vi 8 User Stories (`US01–US08`).
  - Lựa chọn kiến trúc pnpm Monorepo, thiết kế lược đồ 9 bảng PostgreSQL, luồng nghiệp vụ Host/Guest và hệ thống thiết kế giao diện Figma (Assignment 2).
  - Thiết lập tổ chức GitHub, phân công nhiệm vụ trên GitHub Project Board, review & merge Pull Request, giải quyết xung đột Git.
  - Cấu hình và vận hành hạ tầng thực tế: Neon PostgreSQL (Singapore), Render Cloud Backend, Vercel Landing Page, Expo EAS Build APK, Sentry Projects.
  - Thực hiện kiểm thử thực địa trên thiết bị Android thật (Expo Go & APK) và tổ chức đánh giá với người dùng ngoài nhóm.
- **Có sự hỗ trợ của công cụ AI (`L1` / `L2`):**
  - Nhóm sử dụng các công cụ AI hỗ trợ lập trình (Antigravity / Gemini, Codex, ChatGPT) chủ yếu ở khâu **triển khai mã nguồn từ đặc tả có sẵn**, **viết khung unit/integration test**, **hỗ trợ rà soát lỗi biên (debugging)** và **chuẩn hóa trình bày tài liệu**.
  - Mọi đoạn mã đều được thành viên phụ trách đọc hiểu, chỉnh sửa khớp với `@quickattend/contracts` và xác minh qua CI + kiểm thử thiết bị thật trước khi merge vào `main`.

---

## 3. Chi Tiết Đóng Góp Theo Từng Module / Thành Phần Mã Nguồn

| Module / Đường dẫn | Mức độ & Công cụ | Phần AI hỗ trợ | Phần Sinh viên tự thực hiện & kiểm chứng | Phụ trách chính | Bằng chứng Commit / PR |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **Khởi tạo Monorepo, Thiết kế Kiến trúc & Schema CSDL**<br>`pnpm-workspace.yaml`, `apps/api/prisma/schema.prisma`, `docs/architecture.md`, `docs/user_stories.md` | **L0** *(Độc lập)* | Không dùng AI quyết định kiến trúc hay lược đồ nghiệp vụ. | Tự phân tích yêu cầu từ A1–A2, thiết kế 9 bảng PostgreSQL (`User`, `DeviceBinding`, `AttendanceTemplate`, `AttendanceSession`, `AttendanceRecord`, `SessionDelegation`, ...), cấu trúc Monorepo và phân chia 5 domain module. | Nguyễn Hồng Thiện Nhân (`@ThienNhan0906`) | `90f6547`, `53e2416` |
| **Shared Contracts (Validation & Types)**<br>`packages/contracts/src/index.ts`, `sessionRecovery.ts` | **L1**<br>*(Gemini / Codex)* | Gợi ý quy tắc Zod validation đồng bộ giữa Mobile & API và hỗ trợ tách helper `sessionRecovery` tương thích `rootDir`. | Tự định nghĩa hợp đồng JSON cho US01–US08, chuẩn hóa ràng buộc email `.edu`/`.edu.vn`, bán kính `20/50/100m`, chạy `pnpm typecheck` & `pnpm build` xác nhận đồng bộ 2 phía. | Nguyễn Hồng Thiện Nhân, Lâm Chí Nguyên | `c419b70`, `e8edbdd` (PR `#72`, `#80`) |
| **Backend Core APIs (Auth, Templates, Sessions)**<br>`apps/api/src/modules/identity/`, `templates/`, `sessions/`, `src/server/authMiddleware.ts` | **L2**<br>*(Gemini)* | Hỗ trợ sinh khung route/service Express 5 & truy vấn Prisma theo đặc tả endpoint của nhóm. | Thiết kế luồng phân quyền `ROLE_HOST`/`ROLE_GUEST`, chạy migration & seed trực tiếp lên Neon PostgreSQL, xử lý chặn mở phiên trùng (`409`), tự đóng phiên hết hạn, kiểm chứng qua API tests & CI. | Nguyễn Hồng Thiện Nhân (`@ThienNhan0906`) | `c419b70`, `47ae7bf` (PR `#72`) |
| **Backend Delegation, Attendance, Offline Sync & Rate Limit**<br>`apps/api/src/modules/delegation/`, `attendance/`, `src/server/rateLimit.ts` | **L2**<br>*(Gemini)* | Hỗ trợ triển khai chuyển đổi Delegation từ RAM sang Prisma, viết hàm kiểm tra SLA `clientTimestamp` và cấu hình `rate-limiter-flexible`. | Thiết kế logic bàn giao có thời hạn & thu hồi quyền, xác minh chống điểm danh trùng/ngoài vùng/gửi muộn, chạy migration lần 2 lên Neon DB và kiểm chứng 100% test pass. | Nguyễn Hồng Thiện Nhân (`@ThienNhan0906`) | `63d09b5`, `e249710` (PR `#76`) |
| **Geofencing Engine & Hardware Binding Core**<br>`apps/api/src/lib/geofence.ts`, `deviceBinding.ts` | **L1**<br>*(Codex / Gemini)* | Hỗ trợ rà soát biên làm tròn khoảng cách Haversine và thứ tự kiểm tra `OUTSIDE_GEOFENCE` vs `GPS_LOW_ACCURACY`. | Tự thiết kế cơ chế Privacy-First (không lưu tọa độ thô), chống Fake GPS (`isMocked`), ràng buộc 1 máy / 1 SV, viết bộ unit & PostgreSQL integration test kiểm chứng ranh giới 20m/50m/100m và sai số thực địa. | Nguyễn Huỳnh Tấn Phát (`@phatmmp`), Nguyễn Hồng Thiện Nhân | `3b63546`, `1b4ae4a`, `b25c0e6`, `c5d699a` (PR `#55`, `#75`, `#82`) |
| **Triển khai Cloud & CI/CD (Backend + APK Build)**<br>`render.yaml`, `.github/workflows/ci.yml`, `.github/workflows/build-android-apk.yml`, `README.md` | **L1**<br>*(Gemini)* | Gợi ý cấu trúc Render Blueprint và bổ sung bước `prisma generate`, `lint`, `expo export` & kiểm tra `EXPO_PUBLIC_SENTRY_DSN` vào GitHub Actions. | Tự cấu hình dự án Neon PostgreSQL, kết nối Render Blueprint, nạp biến môi trường bí mật (`DATABASE_URL`, `JWT_SECRET`, `SENTRY_DSN`, `EXPO_PUBLIC_SENTRY_DSN`), tự xử lý autolinking APK & trực tiếp kiểm tra `/api/health`, `/api/health/db` từ mạng ngoài. | Nguyễn Hồng Thiện Nhân (`@ThienNhan0906`) | `65b7a79`, `20ed17d`, `a6aca93`, `38e4a19` (PR `#77`) |
| **Mobile Core Flows, Offline Queue, QR Camera & APK Config**<br>`apps/mobile/app/(host)/`, `(guest)/scan.tsx`, `src/services/pendingSessionClose.ts`, `app.json`, `eas.json` | **L2**<br>*(Gemini / ChatGPT)* | Hỗ trợ sinh mã màn hình React Native theo thiết kế Figma A2, tích hợp `expo-camera`, `pendingSessionClose` và cấu hình `eas.json`. | Tự định nghĩa luồng điều hướng Expo Router, kiểm tra tương thích Android 13 (API 33), xử lý khôi phục phiên sau force-stop (`#74`), sửa tra cứu mã phiên 6 số, bàn giao dạy thay & quyền GPS/Camera, build & kiểm thử APK trên máy thật. | Lâm Chí Nguyên (`@nieinsaneliterally`), Nguyễn Hồng Thiện Nhân | `8199284`, `097efac`, `751761a`, `12fd1f4` (PR `#79`, `#80`, `#84`) |
| **Mobile Auth UI, Realtime Session, 4-State Feedback & Countdown**<br>`apps/mobile/app/(auth)/`, `src/services/realtimeApi.ts`, `src/stores/sessionStore.ts`, `src/hooks/useRealtimeCountdown.ts`, `src/components/FeedbackBottomSheet.tsx`, `AppStateViews.tsx` | **L2**<br>*(Gemini / ChatGPT)* | Hỗ trợ chuyển đổi mock UI sang kết nối REST API thật, sinh khung `FeedbackBottomSheet` 4 trạng thái và `useRealtimeCountdown`. | Tự thiết kế Figma Design System (A2), cân chỉnh responsive tiếng Việt, đối chiếu 100% trạng thái Loading/Empty/Error/Offline, sửa lỗi đồng hồ khi khóa màn hình (`#73`) và kiểm thử đồng bộ giữa 2 thiết bị thật. | Ngô Võ Gia Minh (`@MinhGiaVoNgo`) | `1f57741`, `19d8879`, `f6490af`, `7c942e9` (PR `#78`) |
| **Product Showcase Poster A0 & Landing Page**<br>`docs/showcase/`, `quickattend-landing3.vercel.app` | **L1**<br>*(Gemini / ChatGPT)* | Hỗ trợ script HTML-to-PDF (`build-poster.mjs`) xuất chuẩn kích thước A0 kèm QR code và căn chỉnh bố cục web Landing Page. | Tự lựa chọn thông điệp truyền thông, đối chiếu khác biệt Figma vs A3, cập nhật ảnh ứng dụng thật, gắn link tải APK & triển khai công khai lên Vercel, tự kiểm tra ẩn danh & quét QR. | Ngô Võ Gia Minh, Lâm Chí Nguyên | `d82d760` (PR `#78`) |
| **Application Monitoring (Sentry) & Automated QA Suite**<br>`apps/api/src/lib/monitoring.ts`, `apps/mobile/src/services/monitoring.ts`, `apps/api/tests/`, `apps/mobile/tests/`, `docs/qa/` | **L1–L2**<br>*(Codex)* | Hỗ trợ sinh khung bộ test hồi quy Vitest (26 tests), integration test PostgreSQL trong Docker (9 kịch bản) và bộ lọc PII `safeEvent`. | Tự lập kế hoạch kiểm thử 20 ca, trực tiếp chạy test trên điện thoại Android thật qua Expo Go & APK, phát hiện & mở issue thật (`#73`, `#74`, lỗi `alreadyCheckedIn` sau `REJECTED`), phân tích log Sentry APK và kiểm chứng sau sửa. | Nguyễn Huỳnh Tấn Phát (`@phatmmp`) | `1b4ae4a`, `37a15b7`, `86bf42f`, `757a6d2`, `f8de4d5` (PR `#75`, `#81`, `#83`, `#85`) |
| **Kiểm thử Người dùng Thực tế & Đánh giá Sản phẩm**<br>`docs/qa/68-kich-ban.md`, `68-ket-qua.md`, `69-danh-gia.md` | **L0** *(Độc lập)* | Không dùng AI tạo phản hồi hay dữ liệu người dùng. | Trực tiếp phát hành APK cho 03 người tham gia thử nghiệm thực tế (`U1–U3`), thu thập 12 điểm đánh giá qua biểu mẫu ẩn danh, đối chiếu với Sentry APK và tự tổng hợp 4 đề xuất cải tiến ưu tiên. | Nguyễn Huỳnh Tấn Phát (`@phatmmp`) cùng nhóm | `f8de4d5` (PR `#85`) & Drive bằng chứng |
| **Tài liệu & Báo cáo Cuối kỳ (`TuTru_report.pdf`)** | **L1**<br>*(Gemini)* | Hỗ trợ rà soát cấu trúc mục lục theo đề, chuẩn hóa bảng biểu và biên tập văn phong. | Toàn nhóm cung cấp dữ liệu thực tế từ hệ thống, tự kiểm chứng lại toàn bộ số liệu, kiến trúc, 10 đường link nộp bài và chịu trách nhiệm về tính chính xác của báo cáo. | Nguyễn Hồng Thiện Nhân cùng cả nhóm | Issue `#71` (`A3-16`) |

---

## 4. Quy Trình Kiểm Chứng Của Sinh Viên Đối Với Mã Có AI Hỗ Trợ

Mọi đóng góp mã nguồn có sự hỗ trợ ở mức `L1` hoặc `L2` đều bắt buộc vượt qua **4 vòng kiểm chứng độc lập** do thành viên nhóm thực hiện trước khi phát hành:

1. **Kiểm tra tĩnh & chuẩn kiểu dữ liệu:** `pnpm --filter @quickattend/api lint`, `pnpm typecheck` trên toàn bộ 3 workspace (`@quickattend/contracts`, `@quickattend/api`, `@quickattend/mobile`) và `pnpm build`.
2. **Kiểm thử tự động trên GitHub Actions CI (`.github/workflows/ci.yml`):**
   - Bộ Unit Tests độc lập: **56/56 ca API** (`node:test`) và **26/26 ca Mobile** (`vitest`) — tổng **82/82 ca đạt**.
   - Bộ Integration Tests với PostgreSQL 16 thật trong Docker: **9/9 kịch bản nghiệp vụ E2E đạt** (liên kết thiết bị, khôi phục phiên, từ chối ngoài vùng/Fake GPS, từ chối ngoài vùng kể cả khi sai số GPS lớn 150m sau PR `#82`, thử lại sau từ chối, chống trùng, đồng bộ ngoại tuyến, bàn giao/thu hồi, lọc dữ liệu riêng tư Sentry).
   - Kiểm tra đóng gói bundle Android Hermes (`expo export --platform android`) và build APK phát hành trên GitHub Actions (`build-android-apk.yml`, run `51796954465`).
3. **Review Pull Request chéo giữa các thành viên:** Toàn bộ PR (`#55`, `#72`, `#75`, `#76`, `#77`, `#78`, `#79`, `#80`, `#81`, `#82`, `#83`, `#84`, `#85`) đều được kiểm tra diff và xử lý xung đột trên nhánh riêng trước khi merge vào `main`.
4. **Kiểm chứng thực tế trên thiết bị Android & Cloud Production:** Chạy trực tiếp trên điện thoại Android kết nối Render (`https://quickattend-api.onrender.com/api`) và Neon PostgreSQL để xác minh đồng hồ khóa máy (`#73`), khôi phục sau buộc dừng (`#74`), đo độ lệch GPS trong/ngoài vùng và đối chiếu sự kiện Sentry.
