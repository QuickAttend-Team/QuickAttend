import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..");

// Parse optional CLI flags (e.g. --apk-url=https://...)
const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [k, ...rest] = arg.replace(/^--/, "").split("=");
    return [k, rest.join("=")];
  })
);

const APK_LANDING_URL =
  args["apk-url"] || "https://github.com/QuickAttend-Team/QuickAttend/releases";
const API_HEALTH_URL =
  args["api-url"] || "https://quickattend-api.onrender.com/api/health";

// Locate qrcode-terminal's ISO/IEC 18004 QRCode vendor module
const pnpmDir = path.join(repoRoot, "node_modules", ".pnpm");
const qrPkgDir = fs
  .readdirSync(pnpmDir)
  .find((name) => name.startsWith("qrcode-terminal@"));
if (!qrPkgDir) {
  throw new Error("Could not find qrcode-terminal inside node_modules/.pnpm");
}
const qrVendorRoot = path.join(pnpmDir, qrPkgDir, "node_modules", "qrcode-terminal", "vendor", "QRCode");
const QRCode = require(path.join(qrVendorRoot, "index.js"));
const QRErrorCorrectLevel = require(path.join(qrVendorRoot, "QRErrorCorrectLevel.js"));

function generateQrSvg(text, sizePx = 220, fg = "#0F172A", bg = "#FFFFFF") {
  const qr = new QRCode(-1, QRErrorCorrectLevel.M);
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 3;
  const total = count + quiet * 2;
  const rects = [];
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) {
        rects.push(`<rect x="${col + quiet}" y="${row + quiet}" width="1" height="1" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">
    <rect width="${total}" height="${total}" fill="${bg}" rx="1.5" />
    <g fill="${fg}">${rects.join("")}</g>
  </svg>`;
}

// Locate local Plus Jakarta Sans TTF font files so Vietnamese diacritics render crisply offline
const fontPkgDir = fs
  .readdirSync(pnpmDir)
  .find((name) => name.startsWith("@expo-google-fonts+plus-jakarta-sans@"));
if (!fontPkgDir) {
  throw new Error("Could not find @expo-google-fonts/plus-jakarta-sans in node_modules/.pnpm");
}
const fontDir = path.join(
  pnpmDir,
  fontPkgDir,
  "node_modules",
  "@expo-google-fonts",
  "plus-jakarta-sans"
);

function fontFaceCss(weight, filename) {
  const fullPath = path.join(fontDir, filename);
  const b64 = fs.readFileSync(fullPath).toString("base64");
  return `@font-face {
    font-family: 'Plus Jakarta Sans';
    font-style: normal;
    font-weight: ${weight};
    src: url('data:font/ttf;base64,${b64}') format('truetype');
  }`;
}

const embeddedFontsCss = [
  fontFaceCss(400, "PlusJakartaSans_400Regular.ttf"),
  fontFaceCss(500, "PlusJakartaSans_500Medium.ttf"),
  fontFaceCss(600, "PlusJakartaSans_600SemiBold.ttf"),
  fontFaceCss(700, "PlusJakartaSans_700Bold.ttf"),
  fontFaceCss(800, "PlusJakartaSans_800ExtraBold.ttf"),
].join("\n");

const apkQrSvg = generateQrSvg(APK_LANDING_URL, 240, "#0F172A", "#FFFFFF");
const apiQrSvg = generateQrSvg(API_HEALTH_URL, 175, "#0F172A", "#FFFFFF");

const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>QuickAttend — Product Showcase Poster (A0)</title>
  <style>
    ${embeddedFontsCss}

    @page {
      size: 841mm 1189mm;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      width: 841mm;
      height: 1189mm;
      overflow: hidden;
      font-family: 'Plus Jakarta Sans', 'Segoe UI', sans-serif;
      background: #F8FAFC;
      color: #0F172A;
    }

    .poster {
      width: 841mm;
      height: 1189mm;
      display: flex;
      flex-direction: column;
      background: #F8FAFC;
      position: relative;
    }

    /* ================= HERO HEADER ================= */
    .hero {
      background: linear-gradient(135deg, #0B1120 0%, #111827 58%, #064E3B 100%);
      color: #FFFFFF;
      padding: 26mm 30mm 24mm;
      position: relative;
      overflow: hidden;
    }

    .hero::after {
      content: "";
      position: absolute;
      width: 260mm;
      height: 260mm;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(16, 185, 129, 0.24) 0%, rgba(16, 185, 129, 0) 70%);
      top: -70mm;
      right: -40mm;
      pointer-events: none;
    }

    .hero-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 14mm;
      position: relative;
      z-index: 2;
    }

    .brand-lockup {
      display: flex;
      align-items: center;
      gap: 6mm;
    }

    .brand-icon {
      width: 22mm;
      height: 22mm;
      border-radius: 50%;
      background: #10B981;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4mm 12mm rgba(16, 185, 129, 0.35);
    }

    .brand-name {
      font-size: 46pt;
      font-weight: 800;
      letter-spacing: -1.5pt;
      color: #FFFFFF;
    }

    .brand-name span {
      color: #10B981;
    }

    .course-pill {
      background: rgba(255, 255, 255, 0.1);
      border: 0.6mm solid rgba(255, 255, 255, 0.2);
      border-radius: 999px;
      padding: 4mm 10mm;
      font-size: 16pt;
      font-weight: 600;
      color: #D1FAE5;
      letter-spacing: 0.4pt;
    }

    .hero-main {
      position: relative;
      z-index: 2;
      max-width: 740mm;
    }

    .hero-headline {
      font-size: 74pt;
      font-weight: 800;
      line-height: 1.08;
      letter-spacing: -1.6pt;
      margin-bottom: 8mm;
    }

    .hero-headline .accent {
      color: #34D399;
    }

    .hero-slogan {
      font-size: 24pt;
      font-weight: 500;
      line-height: 1.45;
      color: #CBD5E1;
      margin-bottom: 16mm;
      max-width: 680mm;
    }

    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 9mm;
      position: relative;
      z-index: 2;
    }

    .kpi-card {
      background: rgba(255, 255, 255, 0.08);
      border: 0.5mm solid rgba(255, 255, 255, 0.15);
      border-radius: 8mm;
      padding: 9mm 10mm;
    }

    .kpi-value {
      font-size: 42pt;
      font-weight: 800;
      color: #34D399;
      line-height: 1.05;
      margin-bottom: 2.5mm;
    }

    .kpi-label {
      font-size: 15pt;
      font-weight: 600;
      color: #F8FAFC;
      margin-bottom: 1.5mm;
    }

    .kpi-sub {
      font-size: 12.5pt;
      color: #94A3B8;
    }

    /* ================= BODY ================= */
    .body {
      flex: 1;
      padding: 22mm 30mm 20mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 18mm;
    }

    .section-tag {
      display: inline-flex;
      align-items: center;
      gap: 3mm;
      font-size: 14pt;
      font-weight: 800;
      letter-spacing: 1.6pt;
      text-transform: uppercase;
      color: #059669;
      margin-bottom: 3.5mm;
    }

    .section-tag .dot {
      width: 3.5mm;
      height: 3.5mm;
      border-radius: 50%;
      background: #10B981;
    }

    .section-title {
      font-size: 36pt;
      font-weight: 800;
      color: #0F172A;
      letter-spacing: -0.6pt;
      margin-bottom: 8mm;
    }

    /* --- Problem & Solution 2-column Row --- */
    .problem-solution-grid {
      display: grid;
      grid-template-columns: 1fr 1.35fr;
      gap: 14mm;
    }

    .panel {
      background: #FFFFFF;
      border-radius: 10mm;
      padding: 13mm 14mm;
      border: 0.6mm solid #E2E8F0;
      box-shadow: 0 3mm 10mm rgba(15, 23, 42, 0.04);
    }

    .pain-list {
      display: flex;
      flex-direction: column;
      gap: 7mm;
    }

    .pain-item {
      display: flex;
      gap: 6mm;
      align-items: flex-start;
      background: #FEF2F2;
      border: 0.5mm solid #FECACA;
      border-radius: 6mm;
      padding: 7mm 8mm;
    }

    .pain-num {
      width: 13mm;
      height: 13mm;
      border-radius: 50%;
      background: #EF4444;
      color: #FFFFFF;
      font-size: 18pt;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .pain-title {
      font-size: 18pt;
      font-weight: 700;
      color: #991B1B;
      margin-bottom: 1.8mm;
    }

    .pain-desc {
      font-size: 14pt;
      line-height: 1.45;
      color: #7F1D1D;
    }

    .solution-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 7mm;
    }

    .sol-card {
      background: #F8FAFC;
      border: 0.5mm solid #E2E8F0;
      border-radius: 7mm;
      padding: 8mm 9mm;
      display: flex;
      flex-direction: column;
      gap: 3mm;
    }

    .sol-badge {
      display: inline-flex;
      align-items: center;
      width: fit-content;
      padding: 2.2mm 5.5mm;
      border-radius: 999px;
      background: #DCFCE7;
      color: #065F46;
      font-size: 12.5pt;
      font-weight: 800;
    }

    .sol-title {
      font-size: 18.5pt;
      font-weight: 800;
      color: #0F172A;
    }

    .sol-desc {
      font-size: 13.8pt;
      line-height: 1.45;
      color: #475569;
    }

    /* --- App Screens Showcase (4 Phone Mockups) --- */
    .showcase-panel {
      background: #FFFFFF;
      border-radius: 10mm;
      padding: 13mm 14mm 15mm;
      border: 0.6mm solid #E2E8F0;
      box-shadow: 0 3mm 10mm rgba(15, 23, 42, 0.04);
    }

    .showcase-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-bottom: 10mm;
    }

    .showcase-sub {
      font-size: 15pt;
      color: #64748B;
      font-weight: 500;
    }

    .phones-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 11mm;
      align-items: start;
    }

    .phone-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 5mm;
    }

    .phone-frame {
      width: 100%;
      height: 318mm;
      background: #0F172A;
      border-radius: 14mm;
      padding: 3.5mm;
      box-shadow: 0 8mm 20mm rgba(15, 23, 42, 0.18);
      display: flex;
      flex-direction: column;
    }

    .phone-screen {
      flex: 1;
      background: #F8FAFC;
      border-radius: 11mm;
      padding: 7mm 6.5mm;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      position: relative;
    }

    .phone-notch {
      width: 32mm;
      height: 3.8mm;
      border-radius: 999px;
      background: #0F172A;
      margin: 0 auto 5mm;
    }

    .phone-caption-title {
      font-size: 17pt;
      font-weight: 800;
      color: #0F172A;
      text-align: center;
    }

    .phone-caption-sub {
      font-size: 13pt;
      color: #64748B;
      text-align: center;
      line-height: 1.35;
    }

    /* Inside Phone Mini UI Components */
    .ui-logo {
      font-size: 15pt;
      font-weight: 800;
      color: #0F172A;
      margin-bottom: 4mm;
    }
    .ui-logo span { color: #10B981; }

    .ui-h1 {
      font-size: 16pt;
      font-weight: 800;
      color: #0F172A;
      margin-bottom: 2.5mm;
    }
    .ui-sub {
      font-size: 10.5pt;
      color: #64748B;
      margin-bottom: 5mm;
      line-height: 1.35;
    }

    .ui-card {
      background: #FFFFFF;
      border-radius: 5.5mm;
      padding: 5mm;
      border: 0.4mm solid #E2E8F0;
      margin-bottom: 4mm;
    }

    .ui-dark-card {
      background: #111827;
      color: #FFFFFF;
      border-radius: 6.5mm;
      padding: 6mm;
      margin-bottom: 4.5mm;
    }

    .ui-input {
      background: #F8FAFC;
      border: 0.4mm solid #CBD5E1;
      border-radius: 3.5mm;
      padding: 3.5mm 4mm;
      font-size: 10.5pt;
      color: #0F172A;
      margin-bottom: 3.5mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .ui-label {
      font-size: 8.5pt;
      font-weight: 700;
      color: #64748B;
      letter-spacing: 0.5pt;
      margin-bottom: 1.5mm;
    }

    .ui-btn-dark {
      background: #111827;
      color: #FFFFFF;
      border-radius: 999px;
      padding: 4mm;
      text-align: center;
      font-size: 11pt;
      font-weight: 800;
      margin-top: 2mm;
    }

    .ui-btn-white {
      background: #FFFFFF;
      color: #111827;
      border-radius: 999px;
      padding: 4.5mm;
      text-align: center;
      font-size: 11.5pt;
      font-weight: 800;
      margin-top: 5mm;
    }

    .ui-pill-green {
      display: inline-block;
      background: #DCFCE7;
      color: #15803D;
      font-size: 9pt;
      font-weight: 800;
      padding: 1.5mm 3.5mm;
      border-radius: 999px;
    }

    .ui-pill-orange {
      display: inline-block;
      background: #FFEDD5;
      color: #C2410C;
      font-size: 9pt;
      font-weight: 800;
      padding: 1.5mm 3.5mm;
      border-radius: 999px;
    }

    .ui-pill-red {
      display: inline-block;
      background: #FEE2E2;
      color: #DC2626;
      font-size: 9pt;
      font-weight: 800;
      padding: 1.5mm 3.5mm;
      border-radius: 999px;
    }

    .ui-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 2.8mm 0;
      border-bottom: 0.3mm solid #F1F5F9;
      font-size: 10pt;
    }

    .ui-row:last-child { border-bottom: none; }

    .ui-hb-box {
      background: #FFF7ED;
      border: 0.4mm solid #FDBA74;
      border-radius: 4.5mm;
      padding: 3.5mm 4.5mm;
      margin-bottom: 3.5mm;
      font-size: 9.5pt;
      color: #9A3412;
    }

    .ui-sheet {
      margin-top: auto;
      background: #FFFFFF;
      border-radius: 7mm;
      padding: 6mm 5.5mm;
      border: 0.5mm solid #E2E8F0;
      box-shadow: 0 -4mm 12mm rgba(15, 23, 42, 0.12);
      text-align: center;
    }

    .ui-check-circle {
      width: 18mm;
      height: 18mm;
      border-radius: 50%;
      background: #DCFCE7;
      color: #10B981;
      font-size: 26pt;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 3.5mm;
    }

    .ui-mini-states {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3mm;
      margin-top: 4mm;
    }

    .ui-mini-chip {
      border-radius: 4mm;
      padding: 3mm 3.5mm;
      font-size: 9pt;
      font-weight: 700;
      text-align: left;
      line-height: 1.3;
    }

    /* --- Highlights & Validation Strip --- */
    .results-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10mm;
    }

    .result-card {
      background: #FFFFFF;
      border-radius: 8mm;
      padding: 13mm 12mm;
      border: 0.6mm solid #E2E8F0;
      border-top: 2.4mm solid #10B981;
    }

    .result-num {
      font-size: 32pt;
      font-weight: 800;
      color: #0F172A;
      margin-bottom: 2mm;
    }

    .result-title {
      font-size: 16pt;
      font-weight: 700;
      color: #059669;
      margin-bottom: 2.5mm;
    }

    .result-desc {
      font-size: 13pt;
      line-height: 1.45;
      color: #475569;
    }

    /* ================= FOOTER & QR CTA ================= */
    .footer {
      margin: 0 30mm 22mm;
      background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%);
      color: #FFFFFF;
      border-radius: 12mm;
      padding: 16mm 20mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16mm;
    }

    .footer-left {
      flex: 1;
    }

    .footer-cta-tag {
      display: inline-block;
      background: rgba(16, 185, 129, 0.2);
      color: #34D399;
      font-size: 13pt;
      font-weight: 800;
      padding: 2.5mm 6mm;
      border-radius: 999px;
      letter-spacing: 0.8pt;
      margin-bottom: 5mm;
    }

    .footer-title {
      font-size: 34pt;
      font-weight: 800;
      line-height: 1.15;
      margin-bottom: 5mm;
    }

    .footer-desc {
      font-size: 15.5pt;
      color: #CBD5E1;
      line-height: 1.45;
      margin-bottom: 9mm;
      max-width: 390mm;
    }

    .team-meta {
      border-top: 0.4mm solid rgba(255, 255, 255, 0.16);
      padding-top: 6mm;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3mm 12mm;
      font-size: 13pt;
      color: #94A3B8;
    }

    .team-meta strong {
      color: #F8FAFC;
    }

    .qr-group {
      display: flex;
      gap: 12mm;
      align-items: center;
    }

    .qr-card {
      background: #FFFFFF;
      color: #0F172A;
      border-radius: 9mm;
      padding: 7mm;
      text-align: center;
      box-shadow: 0 6mm 16mm rgba(0, 0, 0, 0.25);
    }

    .qr-card-title {
      font-size: 14pt;
      font-weight: 800;
      color: #0F172A;
      margin-top: 3mm;
    }

    .qr-card-url {
      font-size: 9.5pt;
      font-weight: 600;
      color: #059669;
      margin-top: 1.5mm;
      white-space: nowrap;
    }
  </style>
</head>
<body>
  <div class="poster">
    <!-- HERO -->
    <header class="hero">
      <div class="hero-top">
        <div class="brand-lockup">
          <div class="brand-icon">
            <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="13" r="8"></circle>
              <path d="M12 9v4l2.5 1.5"></path>
              <path d="M9 2h6"></path>
            </svg>
          </div>
          <div class="brand-name">quickattend<span>.</span></div>
        </div>
        <div class="course-pill">CO3043 • Phát triển Ứng dụng Mobile • ĐH Bách Khoa TP.HCM (HCMUT)</div>
      </div>

      <div class="hero-main">
        <h1 class="hero-headline">
          Điểm danh <span class="accent">1 chạm</span>.<br />
          Chống gian lận tuyệt đối.
        </h1>
        <p class="hero-slogan">
          Hệ thống điểm danh di động thế hệ mới tối ưu cho giảng đường đại học: kết hợp
          <strong>GPS Geofencing</strong>, <strong>Khóa phần cứng Hardware UUID</strong>,
          <strong>Bàn giao quyền dạy thay tức thì</strong> và <strong>Hàng đợi Ngoại tuyến</strong>.
        </p>
      </div>

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-value">&lt; 3 giây</div>
          <div class="kpi-label">Thao tác sinh viên</div>
          <div class="kpi-sub">1 chạm xác thực GPS + Thiết bị</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">&lt; 5 giây</div>
          <div class="kpi-label">Giảng viên mở phiên</div>
          <div class="kpi-sub">Từ mẫu ca học đã cấu hình sẵn</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">1 máy / 1 SV</div>
          <div class="kpi-label">Khóa Hardware UUID</div>
          <div class="kpi-sub">Chặn điểm danh hộ &amp; đăng nhập chéo</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">Offline-First</div>
          <div class="kpi-label">Không rớt điểm danh</div>
          <div class="kpi-sub">Tự động đồng bộ khi có Wi-Fi / 4G</div>
        </div>
      </div>
    </header>

    <!-- MAIN CONTENT -->
    <main class="body">
      <!-- PROBLEM & SOLUTION -->
      <section class="problem-solution-grid">
        <div class="panel">
          <div class="section-tag"><span class="dot"></span> 01 • Bài toán thực tế</div>
          <h2 class="section-title">Vì sao điểm danh truyền thống chưa hiệu quả?</h2>
          <div class="pain-list">
            <div class="pain-item">
              <div class="pain-num">1</div>
              <div>
                <div class="pain-title">Lãng phí 3–5 phút đầu mỗi tiết học</div>
                <div class="pain-desc">Giảng viên phải đọc tên, chuyền giấy hoặc thiết lập lại phòng học, thời gian và form điểm danh mỗi buổi.</div>
              </div>
            </div>
            <div class="pain-item">
              <div class="pain-num">2</div>
              <div>
                <div class="pain-title">Dễ gian lận điểm danh hộ từ xa</div>
                <div class="pain-desc">QR code tĩnh và Google Form dễ bị chụp ảnh gửi vào nhóm chat; sinh viên vắng mặt vẫn gửi form từ ký túc xá.</div>
              </div>
            </div>
            <div class="pain-item">
              <div class="pain-num">3</div>
              <div>
                <div class="pain-title">Bất tiện khi dạy thay hoặc rớt mạng</div>
                <div class="pain-desc">Cấp quyền LMS cho trợ giảng rất chậm và rủi ro; phòng học tầng hầm dễ mất sóng làm thất lạc kết quả điểm danh.</div>
              </div>
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="section-tag"><span class="dot"></span> 02 • Giải pháp QuickAttend</div>
          <h2 class="section-title">4 trụ cột công nghệ bảo mật &amp; siêu tốc</h2>
          <div class="solution-grid">
            <div class="sol-card">
              <span class="sol-badge">One-Tap Launch &amp; Check-in</span>
              <div class="sol-title">Mở phiên &amp; Điểm danh 1 chạm</div>
              <div class="sol-desc">Giảng viên lưu mẫu môn học + phòng + bán kính GPS dùng cả học kỳ. Bấm 1 chạm phát phiên thực, sinh viên bấm 1 nút xác nhận ngay.</div>
            </div>
            <div class="sol-card">
              <span class="sol-badge">GPS Geofencing + Privacy-First</span>
              <div class="sol-title">Định vị Haversine 20m / 50m / 100m</div>
              <div class="sol-desc">Tự động đo khoảng cách tới tâm phòng học, phát hiện Fake GPS/Mock Location. Không lưu tọa độ thô của sinh viên để bảo vệ quyền riêng tư.</div>
            </div>
            <div class="sol-card">
              <span class="sol-badge">Hardware UUID Binding</span>
              <div class="sol-title">Khóa định danh phần cứng 1–1</div>
              <div class="sol-desc">Gắn chặt tài khoản sinh viên với mã phần cứng điện thoại khi đăng ký. Tự động từ chối nếu mượn máy hoặc dùng thiết bị lạ.</div>
            </div>
            <div class="sol-card">
              <span class="sol-badge">Temporary Handover &amp; Offline Sync</span>
              <div class="sol-title">Bàn giao dạy thay &amp; Hàng đợi Ngoại tuyến</div>
              <div class="sol-desc">Ủy quyền ca học qua email .edu/.edu.vn có thời hạn, thu hồi 1 chạm. Khi mất mạng, dữ liệu lưu cục bộ và tự động gửi lên server khi có sóng.</div>
            </div>
          </div>
        </div>
      </section>

      <!-- APP SCREENS SHOWCASE -->
      <section class="showcase-panel">
        <div class="showcase-header">
          <div>
            <div class="section-tag"><span class="dot"></span> 03 • Trải nghiệm ứng dụng thực tế</div>
            <h2 class="section-title" style="margin-bottom: 0;">Giao diện tối giản — Rõ trạng thái — Dễ dùng ngay lần đầu</h2>
          </div>
          <div class="showcase-sub">Bản triển khai thực tế v1.0.1 (Expo SDK 52 + PostgreSQL Cloud)</div>
        </div>

        <div class="phones-row">
          <!-- Screen 1: Auth & Register -->
          <div class="phone-col">
            <div class="phone-frame">
              <div class="phone-screen">
                <div class="phone-notch"></div>
                <div class="ui-logo">quickattend<span>.</span></div>
                <div class="ui-h1">Đăng ký tài khoản</div>
                <div class="ui-sub">Phân quyền tự động theo vai trò &amp; gắn khóa phần cứng thiết bị.</div>

                <div style="display:flex;background:#E2E8F0;border-radius:999px;padding:1.5mm;margin-bottom:4mm;">
                  <div style="flex:1;background:#111827;color:#FFF;border-radius:999px;text-align:center;padding:2.5mm;font-size:9.5pt;font-weight:800;">Sinh viên</div>
                  <div style="flex:1;color:#64748B;text-align:center;padding:2.5mm;font-size:9.5pt;font-weight:700;">Giảng viên (.edu)</div>
                </div>

                <div class="ui-card">
                  <div class="ui-label">HỌ VÀ TÊN</div>
                  <div class="ui-input">Ngô Võ Gia Minh</div>
                  <div class="ui-label">EMAIL SINH VIÊN</div>
                  <div class="ui-input">minh.ngo@hcmut.edu.vn</div>
                  <div class="ui-label">MẬT KHẨU (ẨN MẶC ĐỊNH)</div>
                  <div class="ui-input"><span>••••••••••••</span><span style="color:#64748B;font-weight:700;">👁</span></div>
                  <div style="background:#ECFDF5;border:0.4mm solid #A7F3D0;border-radius:3.5mm;padding:3.5mm;margin-bottom:3mm;">
                    <div style="font-size:9pt;font-weight:800;color:#065F46;">🔒 Hardware UUID Tự động</div>
                    <div style="font-size:8.5pt;color:#047857;margin-top:1mm;">ANDROID • a84f2c•••9b1e</div>
                  </div>
                  <div class="ui-btn-dark">ĐĂNG KÝ &amp; LIÊN KẾT THIẾT BỊ</div>
                </div>
              </div>
            </div>
            <div class="phone-caption-title">1. Xác thực &amp; Khóa UUID</div>
            <div class="phone-caption-sub">Đăng ký GV (.edu.vn) &amp; SV tự gắn phần cứng, ẩn mật khẩu kèm validate inline</div>
          </div>

          <!-- Screen 2: Host Realtime Session -->
          <div class="phone-col">
            <div class="phone-frame">
              <div class="phone-screen">
                <div class="phone-notch"></div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3.5mm;">
                  <div style="font-size:12pt;font-weight:800;">Phiên điểm danh đang mở</div>
                  <span class="ui-pill-green">● Live</span>
                </div>

                <div class="ui-dark-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <div>
                      <div style="font-size:8pt;color:#94A3B8;font-weight:700;">MÃ PHIÊN THỰC</div>
                      <div style="font-size:21pt;font-weight:800;letter-spacing:1.5pt;">892 401</div>
                    </div>
                    <div style="text-align:right;">
                      <div style="font-size:8pt;color:#94A3B8;">CÒN LẠI</div>
                      <div style="font-size:15pt;font-weight:800;color:#34D399;">14:32</div>
                    </div>
                  </div>
                </div>

                <div class="ui-hb-box">
                  <strong>⚡ Heartbeat (1):</strong> Trần Minh K. • Pin 15% • Mạng yếu
                </div>

                <div class="ui-card" style="flex:1;margin-bottom:0;">
                  <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:3mm;">
                    <div style="font-size:15pt;font-weight:800;">48 <span style="font-size:9.5pt;color:#64748B;font-weight:500;">hợp lệ</span></div>
                    <div style="font-size:12pt;font-weight:800;color:#10B981;">92%</div>
                  </div>
                  <div style="display:flex;gap:2mm;margin-bottom:3.5mm;flex-wrap:wrap;">
                    <span class="ui-pill-green">VALID: 48</span>
                    <span class="ui-pill-orange">FLAGGED: 3</span>
                    <span class="ui-pill-red">REJECTED: 1</span>
                  </div>
                  <div class="ui-row">
                    <div><strong>Nguyễn H. Thiện Nhân</strong><div style="font-size:8.5pt;color:#64748B;">GPS ~8m • 07:32:10</div></div>
                    <span class="ui-pill-green">Hợp lệ</span>
                  </div>
                  <div class="ui-row">
                    <div><strong>Lâm Chí Nguyên</strong><div style="font-size:8.5pt;color:#64748B;">GPS yếu • Offline Sync</div></div>
                    <span class="ui-pill-orange">Cảnh báo</span>
                  </div>
                  <div class="ui-row">
                    <div><strong>Phạm Văn C</strong><div style="font-size:8.5pt;color:#64748B;">GPS ~86m • Ngoài vùng</div></div>
                    <span class="ui-pill-red">Từ chối</span>
                  </div>
                </div>
              </div>
            </div>
            <div class="phone-caption-title">2. Theo dõi Phiên Thời gian thực</div>
            <div class="phone-caption-sub">Polling live DB, phân loại VALID/FLAGGED/REJECTED &amp; cảnh báo Heartbeat</div>
          </div>

          <!-- Screen 3: Guest One-Tap Check-in -->
          <div class="phone-col">
            <div class="phone-frame">
              <div class="phone-screen">
                <div class="phone-notch"></div>
                <div class="ui-logo">quickattend<span>.</span></div>
                <div style="font-size:8.5pt;font-weight:700;color:#64748B;">THỨ SÁU, 25 THÁNG 12</div>
                <div class="ui-h1" style="margin-bottom:3mm;">Xin chào, Thiện Nhân</div>
                <div style="display:flex;gap:2.5mm;margin-bottom:5mm;">
                  <span style="background:#FFF;border:0.3mm solid #E2E8F0;padding:1.8mm 3.5mm;border-radius:999px;font-size:8.5pt;font-weight:700;">nhan.nguyen@hcmut...</span>
                  <span class="ui-pill-green">UUID OK</span>
                </div>

                <div class="ui-dark-card" style="padding:7.5mm 6mm;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span style="font-size:8.5pt;font-weight:800;color:#34D399;">CA HỌC ĐANG MỞ • #892401</span>
                    <span style="background:rgba(16,185,129,0.2);color:#34D399;padding:1mm 3mm;border-radius:999px;font-size:8.5pt;font-weight:800;">GPS 50m</span>
                  </div>
                  <div style="font-size:15pt;font-weight:800;line-height:1.3;margin-top:3.5mm;">Phát triển Ứng dụng Di động - CO3043</div>
                  <div style="font-size:9.5pt;color:#CBD5E1;margin-top:3mm;">Phòng H6-602 • GV: TS. Hoàng Lê Hải Thanh</div>
                  <div style="font-size:9pt;color:#94A3B8;margin-top:1.5mm;">Thời gian phiên: 07:30 — 07:45</div>
                  <div class="ui-btn-white">ĐIỂM DANH NGAY →</div>
                </div>

                <div style="background:#ECFDF5;color:#059669;border-radius:999px;padding:3mm 4mm;text-align:center;font-size:9.5pt;font-weight:700;margin-bottom:3.5mm;">
                  GPS sẵn sàng (sai số ±6m)
                </div>

                <div style="background:#FFF7ED;border:0.4mm solid #FED7AA;color:#C2410C;border-radius:999px;padding:2.8mm 4mm;text-align:center;font-size:9pt;font-weight:700;">
                  ⚡ Báo tín hiệu pin yếu / mạng yếu
                </div>
              </div>
            </div>
            <div class="phone-caption-title">3. Điểm danh 1 chạm (Guest)</div>
            <div class="phone-caption-sub">Tự nhận diện phiên đang mở, đo GPS ngầm &amp; hỗ trợ gửi Heartbeat khẩn cấp</div>
          </div>

          <!-- Screen 4: 4-State Feedback Bottom Sheet -->
          <div class="phone-col">
            <div class="phone-frame">
              <div class="phone-screen" style="background:#E2E8F0;">
                <div class="phone-notch"></div>
                <div style="font-size:9.5pt;font-weight:800;color:#334155;text-align:center;margin-bottom:3mm;">
                  4 TRẠNG THÁI PHẢN HỒI THỰC TẾ
                </div>

                <div class="ui-mini-states" style="margin-top:0;margin-bottom:4mm;">
                  <div class="ui-mini-chip" style="background:#FEE2E2;color:#B91C1C;border:0.4mm solid #FECACA;">
                    ✕ Ngoài vùng GPS<br /><span style="font-weight:500;">Cách 78m (+28m) + Thử lại</span>
                  </div>
                  <div class="ui-mini-chip" style="background:#FEF3C7;color:#92400E;border:0.4mm solid #FDE68A;">
                    🔒 Sai thiết bị<br /><span style="font-weight:500;">Khóa Hardware UUID</span>
                  </div>
                  <div class="ui-mini-chip" style="background:#E0F2FE;color:#0369A1;border:0.4mm solid #BAE6FD;grid-column:span 2;">
                    ☁ Đã lưu Ngoại tuyến (Offline Queue) — Tự động đồng bộ khi có Wi-Fi/4G
                  </div>
                </div>

                <div class="ui-sheet">
                  <div style="width:12mm;height:1.4mm;background:#CBD5E1;border-radius:999px;margin:0 auto 4mm;"></div>
                  <div class="ui-check-circle">✓</div>
                  <div style="font-size:13pt;font-weight:800;color:#15803D;margin-bottom:2mm;">ĐIỂM DANH THÀNH CÔNG</div>
                  <div style="font-size:9.5pt;color:#64748B;margin-bottom:4mm;">Đã xác thực vị trí &amp; thiết bị chính chủ</div>
                  <div style="background:#F8FAFC;border-radius:4mm;padding:3.5mm 4mm;border:0.3mm solid #E2E8F0;text-align:left;margin-bottom:4mm;">
                    <div class="ui-row"><span style="color:#64748B;">Môn học</span><strong>CO3043</strong></div>
                    <div class="ui-row"><span style="color:#64748B;">Phòng học</span><strong>H6-602</strong></div>
                    <div class="ui-row"><span style="color:#64748B;">Thời gian</span><strong style="color:#059669;">07:32:10</strong></div>
                  </div>
                  <div class="ui-btn-dark" style="background:#059669;">Hoàn tất</div>
                </div>
              </div>
            </div>
            <div class="phone-caption-title">4. Feedback Bottom Sheet</div>
            <div class="phone-caption-sub">Phản hồi tức thì đủ 4 trạng thái: Thành công, Ngoài GPS, Sai máy, Ngoại tuyến</div>
          </div>
        </div>
      </section>

      <!-- KEY RESULTS & VALIDATION -->
      <section>
        <div class="section-tag"><span class="dot"></span> 04 • Kết quả kiểm chứng &amp; Cải tiến thực tế</div>
        <div class="results-grid">
          <div class="result-card">
            <div class="result-num">52 / 52</div>
            <div class="result-title">Kiểm thử tự động CI</div>
            <div class="result-desc">100% unit &amp; HTTP test đạt trên Node 24: Geofence Haversine, Hardware UUID, Delegation, Rate Limit &amp; Offline Sync.</div>
          </div>
          <div class="result-card">
            <div class="result-num">Cloud Live</div>
            <div class="result-title">Render + Neon PostgreSQL</div>
            <div class="result-desc">Backend REST API &amp; CSDL PostgreSQL vận hành thực tế tại Singapore, giám sát độ trễ &amp; sự cố bằng Sentry.</div>
          </div>
          <div class="result-card">
            <div class="result-num">v1.0.1</div>
            <div class="result-title">Cải tiến từ dữ liệu thật</div>
            <div class="result-desc">Sửa triệt để lỗi đứng đồng hồ khi khóa màn hình (#73) và tự khôi phục phiên sau buộc dừng (#74) từ QA Android.</div>
          </div>
          <div class="result-card">
            <div class="result-num">Privacy-First</div>
            <div class="result-title">An toàn dữ liệu sinh viên</div>
            <div class="result-desc">Chỉ lưu kết quả hợp lệ &amp; khoảng cách mét; không lưu tọa độ GPS thô hay dữ liệu nhạy cảm lên Sentry/DB.</div>
          </div>
        </div>
      </section>
    </main>

    <!-- FOOTER & QR -->
    <footer class="footer">
      <div class="footer-left">
        <div class="footer-cta-tag">TRẢI NGHIỆM THỰC TẾ NGAY HÔM NAY</div>
        <div class="footer-title">Quét mã QR để mở Landing Page &amp; tải APK QuickAttend v1.0.1</div>
        <div class="footer-desc">
          Kết nối trực tiếp cơ sở dữ liệu đám mây Neon PostgreSQL. Giảng viên mở phiên 1 chạm, sinh viên điểm danh tức thì trên Android &amp; Expo Go.
        </div>
        <div class="team-meta">
          <div><strong>Nhóm thực hiện:</strong> QuickAttend Team (CO3043 - L01)</div>
          <div><strong>GVHD:</strong> ThS. Hoàng Lê Hải Thanh</div>
          <div><strong>Thành viên:</strong> Nguyễn Hồng Thiện Nhân (2410670) • Lâm Chí Nguyên (2412332)</div>
          <div><strong>Thành viên:</strong> Ngô Võ Gia Minh (2412069) • Nguyễn Huỳnh Tấn Phát (2412585)</div>
        </div>
      </div>

      <div class="qr-group">
        <div class="qr-card">
          ${apkQrSvg}
          <div class="qr-card-title">Landing Page / Tải APK</div>
          <div class="qr-card-url">QuickAttend-Team/QuickAttend</div>
        </div>
        <div class="qr-card" style="padding: 6.5mm;">
          ${apiQrSvg}
          <div class="qr-card-title" style="font-size: 12.5pt;">Cloud API Health</div>
          <div class="qr-card-url" style="font-size: 8.8pt;">quickattend-api.onrender.com</div>
        </div>
      </div>
    </footer>
  </div>
</body>
</html>
`;

const htmlPath = path.join(__dirname, "poster-a0.html");
const pdfPath = path.join(__dirname, "QuickAttend-Poster-A0.pdf");

fs.writeFileSync(htmlPath, html, "utf8");
console.log(`✅ Generated HTML poster: ${htmlPath}`);

const chromeCandidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

const browserBin = chromeCandidates.find((p) => fs.existsSync(p));
if (!browserBin) {
  throw new Error("Could not find Chrome or Edge executable to export A0 PDF.");
}

const fileUrl = `file:///${htmlPath.replace(/\\/g, "/")}`;
execFileSync(
  browserBin,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--no-pdf-header-footer",
    `--print-to-pdf=${pdfPath}`,
    fileUrl,
  ],
  { stdio: "inherit" }
);

const stat = fs.statSync(pdfPath);
console.log(`✅ Exported A0 PDF (${(stat.size / 1024).toFixed(1)} KB): ${pdfPath}`);
