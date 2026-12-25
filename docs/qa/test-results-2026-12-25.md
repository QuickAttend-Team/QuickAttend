# Kết quả kiểm thử hồi quy trên máy phát triển

Windows · Node v26.13.0 · 2026-12-25 13:40:49 +07:00 · mã nền 6d19a87 cùng thay đổi trên nhánh codex/64-65-session-retest

Lệnh chạy `pnpm test`. Đã bỏ màu, đường dẫn máy và mã tiến trình. Các kiểm thử mobile mô phỏng thiết bị, mạng và thời gian.

```text
$ pnpm --filter @quickattend/api test && pnpm --filter @quickattend/mobile test
$ tsx --test tests/*.test.ts
✔ check-in defaults to online, rejects missing device, bad session and coordinates (5.4878ms)
✔ offline batches preserve timestamps and reject empty or partially invalid input (1.9554ms)
✔ check-in flags reach geofence checks and the registered device is required (1.2083ms)
✔ geofence uses unrounded distance for access, even if display rounds to the radius (0.4127ms)
✔ validateOfflineTimestamp accepts valid timestamps within session window and sync SLA (1.699ms)
✔ validateOfflineTimestamp rejects missing, late, future, and expired sync records (0.2411ms)
✔ heartbeatSchema validates battery and network payloads properly (0.935ms)
✔ createRateLimitMiddleware blocks requests exceeding point quota with 429 TOO_MANY_REQUESTS (1.1919ms)
✔ extractBearerToken parses valid Bearer headers and rejects malformed values (1.186ms)
✔ requireAuth attaches decoded payload for valid JWT and rejects missing/tampered tokens (1.1862ms)
✔ requireRole allows matching role and returns 403 FORBIDDEN for unauthorized role (0.3249ms)
✔ Delegation Service: successfully delegates a session to a colleague (.edu.vn) (2.5077ms)
✔ Delegation Service: supports delegating a saved templateId (0.2945ms)
✔ Delegation Service: rejects self-delegation (0.5107ms)
✔ Delegation Service: rejects invalid email domains (non-edu) (0.5046ms)
✔ Delegation Service: receiver sees delegated session in their list (0.2744ms)
✔ Delegation Service: revokes delegation successfully and blocks unauthorized revoker (0.3009ms)
✔ Device Integrity: throws error if device is marked as rooted or emulator (3.1264ms)
✔ Device UUID Validation: rejects empty or short hardware UUIDs (0.2891ms)
✔ Cross-Device Login Prevention: allows login when device matches bound UUID (0.4823ms)
✔ Cross-Device Login Prevention: rejects login from different device (Anti-Impersonation) (0.3534ms)
✔ Proxy Attendance Prevention: allows binding device to owner (0.2727ms)
✔ Proxy Attendance Prevention: prevents multiple students using same device (0.4418ms)
✔ Haversine Distance: returns 0 meters for identical coordinates (1.1209ms)
✔ Haversine Distance: accurately calculates distance for nearby points (~10m) (0.3178ms)
✔ Geofence Evaluation: correctly verifies 20m, 50m, 100m radii boundaries (0.2649ms)
✔ Anti-Fake GPS: evaluateGeofence rejects mock location instantly (0.3411ms)
✔ Anti-Drift & Accuracy: evaluateGeofence flags check-in when GPS accuracy is degraded (>100m) (0.2425ms)
✔ Privacy-First: evaluateGeofence output strips raw GPS coordinates (0.68ms)
✔ Geofence Evaluation: rejects invalid or Null-Island coordinates (1.1744ms)
(node) [DEP0205] DeprecationWarning: `module.register()` is deprecated. Use `module.registerHooks()` instead.
(Use `node --trace-deprecation ...` to show where the warning was created)
✔ identity, templates, delegations, attendance and active session routes require authentication (302.4384ms)
✔ health endpoint returns ok and role-based access control enforces HOST vs GUEST permissions (28.6914ms)
✔ invalid JSON, target, email, duration and self-delegation are client errors (18.2595ms)
✔ Sentry SDK sends real HTTP latency and status to local collector without request data (10.7702ms)
✔ monitoring classifies check-in, sync, success and server failures using a test fixture (10.6637ms)
✔ guest registration requires a valid device and mobile platform (2.6728ms)
✔ identity session round trip preserves role and rejects malformed tokens (2.1781ms)
✔ edu email regex validates valid school domains and rejects invalid ones (0.3458ms)
✔ password pattern enforces strong passwords (0.2988ms)
✔ host registration schema validates edu email requirement (0.7355ms)
✔ monitoring allowlist strips request, account, device, GPS and unexpected tags (3.4769ms)
✔ JS crashes expose only the category, and demo results remain distinguishable (0.5113ms)
✔ one-tap session uses defaults and supports both duration limits (4.947ms)
✔ sessions reject bad template IDs, out-of-range options and invalid GPS (1.4387ms)
✔ session feedback is tied to a session with a 1–5 rating and bounded comment (1.3293ms)
✔ isRecoverableHostSession accepts an active, unexpired session (0.8657ms)
✔ isRecoverableHostSession rejects closed, expired, or pending-close sessions (0.2127ms)
✔ isPersistedSessionStillValid rejects expired or pending-close offline sessions (0.1528ms)
✔ generateSessionCode returns a 6-digit numeric string (4.0367ms)
✔ session timing helpers compute endsAt, expiration, and remaining seconds accurately (1.6225ms)
✔ canManageSession permits both original host and delegated active host (0.2584ms)
✔ summarizeAttendanceRecords aggregates VALID, FLAGGED, and REJECTED counts (0.962ms)
✔ updateTemplateSchema and extendSessionSchema enforce bounds (4.3372ms)
✔ templates accept only supported radii and normalize form values to meters (4.1541ms)
✔ templates reject invalid rooms, coordinates, radii and durations (1.7277ms)
ℹ tests 55
ℹ suites 0
ℹ pass 55
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2449.8568
$ vitest run

 RUN  v4.1.12 <repo>/apps/mobile


 Test Files  3 passed (3)
      Tests  17 passed (17)
   Start at  13:40:52
   Duration  574ms (transform 287ms, setup 0ms, import 607ms, tests 95ms, environment 0ms)

```
