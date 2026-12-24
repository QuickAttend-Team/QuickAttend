# Kết quả kiểm thử cục bộ

Windows · Node v26.13.0 · pnpm 12.18.0 · 2026-12-24 17:41:22 +07:00

Lệnh chạy `pnpm test` trên nhánh `codex/64-65-monitoring-qa` sau khi tích hợp `47ae7bf` (#72). Log đã bỏ màu và mã tiến trình.

```text
$ pnpm --filter @quickattend/api test
$ tsx --test tests/*.test.ts
✔ check-in defaults to online, rejects missing device, bad session and coordinates (5.0243ms)
✔ offline batches preserve timestamps and reject empty or partially invalid input (1.9069ms)
✔ check-in flags reach geofence checks and the registered device is required (0.7979ms)
✔ geofence uses unrounded distance for access, even if display rounds to the radius (0.2439ms)
✔ extractBearerToken parses valid Bearer headers and rejects malformed values (1.2367ms)
✔ requireAuth attaches decoded payload for valid JWT and rejects missing/tampered tokens (1.1214ms)
✔ requireRole allows matching role and returns 403 FORBIDDEN for unauthorized role (0.2632ms)
✔ Delegation Service: successfully delegates a session to a colleague (.edu.vn) (4.7961ms)
✔ Delegation Service: rejects self-delegation (0.7233ms)
✔ Delegation Service: rejects invalid email domains (non-edu) (0.7111ms)
✔ Delegation Service: receiver sees delegated session in their list (0.3651ms)
✔ Delegation Service: revokes delegation successfully (0.3315ms)
✔ Device Integrity: throws error if device is marked as rooted or emulator (1.555ms)
✔ Device UUID Validation: rejects empty or short hardware UUIDs (1.1459ms)
✔ Cross-Device Login Prevention: allows login when device matches bound UUID (0.301ms)
✔ Cross-Device Login Prevention: rejects login from different device (Anti-Impersonation) (0.2231ms)
✔ Proxy Attendance Prevention: allows binding device to owner (0.1858ms)
✔ Proxy Attendance Prevention: prevents multiple students using same device (0.2178ms)
✔ Haversine Distance: returns 0 meters for identical coordinates (1.1726ms)
✔ Haversine Distance: accurately calculates distance for nearby points (~10m) (0.3129ms)
✔ Geofence Evaluation: correctly verifies 20m, 50m, 100m radii boundaries (0.2782ms)
✔ Anti-Fake GPS: evaluateGeofence rejects mock location instantly (0.2993ms)
✔ Anti-Drift & Accuracy: evaluateGeofence flags check-in when GPS accuracy is degraded (>100m) (0.2342ms)
✔ Privacy-First: evaluateGeofence output strips raw GPS coordinates (0.2587ms)
✔ Geofence Evaluation: rejects invalid or Null-Island coordinates (0.2237ms)
(node) [DEP0205] DeprecationWarning: `module.register()` is deprecated. Use `module.registerHooks()` instead.
(Use `node --trace-deprecation ...` to show where the warning was created)
✔ identity, templates and active session recovery require authentication (464.3991ms)
✔ health endpoint and delegation create → receive → owner-only revoke (68.8603ms)
✔ invalid JSON, target, email, duration and self-delegation are client errors (14.3296ms)
✔ Sentry SDK sends real HTTP latency and status to local collector without request data (15.9375ms)
✔ monitoring classifies the planned check-in route and server failures using a test fixture (24.689ms)
✔ guest registration requires a valid device and mobile platform (2.6028ms)
✔ identity session round trip preserves role and rejects malformed tokens (1.4601ms)
✔ edu email regex validates valid school domains and rejects invalid ones (0.4301ms)
✔ password pattern enforces strong passwords (0.3365ms)
✔ host registration schema validates edu email requirement (0.6815ms)
✔ monitoring allowlist strips request, account, device, GPS and unexpected tags (3.3797ms)
✔ JS crashes expose only the category, and demo results remain distinguishable (0.4165ms)
✔ one-tap session uses defaults and supports both duration limits (3.0551ms)
✔ sessions reject bad template IDs, out-of-range options and invalid GPS (0.8718ms)
✔ session feedback is tied to a session with a 1–5 rating and bounded comment (0.7305ms)
✔ generateSessionCode returns a 6-digit numeric string (3.8451ms)
✔ session timing helpers compute endsAt, expiration, and remaining seconds accurately (1.2117ms)
✔ canManageSession permits both original host and delegated active host (0.1297ms)
✔ summarizeAttendanceRecords aggregates VALID, FLAGGED, and REJECTED counts (0.6116ms)
✔ updateTemplateSchema and extendSessionSchema enforce bounds (2.7936ms)
✔ templates accept only supported radii and normalize form values to meters (4.6406ms)
✔ templates reject invalid rooms, coordinates, radii and durations (2.3101ms)
ℹ tests 47
ℹ suites 0
ℹ pass 47
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2608.3153
```
