import assert from "node:assert/strict";
import test from "node:test";
import { safeEvent } from "@quickattend/contracts";

test("monitoring allowlist strips request, account, device, GPS and unexpected tags", () => {
  const event = {
    message: "api_request",
    request: { url: "/?email=student@example.edu", headers: { authorization: "secret" } },
    tags: { operation: "checkin", status: "4xx", result: "outside", deviceUuid: "secret" },
    extra: { duration_ms: 125.9, latitude: 10, longitude: 106 },
    user: { email: "student@example.edu" }, breadcrumbs: [{ message: "secret" }],
  };
  assert.deepEqual(JSON.parse(JSON.stringify(safeEvent(event))), {
    message: "api_request", level: "info",
    tags: { metric: "api_request", operation: "checkin", status: "4xx", result: "outside" },
    extra: { duration_ms: 126 },
  });
  assert.equal(safeEvent({ message: "student@example.edu" }), null);
  assert.equal(safeEvent({ message: "gps_result", tags: { result: "secret" } }), null);
});

test("JS crashes expose only the category, and demo results remain distinguishable", () => {
  const event = {
    exception: { values: [{ mechanism: { handled: false }, value: "private error" }] },
    message: "secret", tags: { email: "private" },
  };
  const crash = safeEvent(event);
  assert.equal(crash?.level, "fatal");
  assert.equal(crash?.message, "js_crash");
  assert.doesNotMatch(JSON.stringify(crash), /private|secret/);
  assert.equal(safeEvent({ message: "guest_checkin_completed", tags: { mode: "demo" } })?.tags.mode, "demo");
});
