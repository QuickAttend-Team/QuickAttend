import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import {
  checkInSchema,
  heartbeatSchema,
  offlineSyncBatchSchema,
} from "@quickattend/contracts";
import { verifyDeviceIntegrityAndBinding } from "../src/lib/deviceBinding.js";
import { DomainError } from "../src/lib/errors.js";
import { EARTH_RADIUS_METERS, evaluateGeofence } from "../src/lib/geofence.js";
import { validateOfflineTimestamp } from "../src/modules/attendance/attendance.logic.js";
import { createRateLimitMiddleware } from "../src/server/rateLimit.js";

const item = { sessionId: 7, deviceUuid: "guest-android-01", latitude: 10, longitude: 106 };

test("check-in defaults to online, rejects missing device, bad session and coordinates", () => {
  assert.deepEqual(checkInSchema.parse(item), { ...item, isMocked: false, isOfflineSync: false });
  for (const patch of [{ deviceUuid: "" }, { sessionId: 0 }, { latitude: 91 }, { longitude: -181 }]) {
    assert.equal(checkInSchema.safeParse({ ...item, ...patch }).success, false);
  }
});

test("offline batches preserve timestamps and reject empty or partially invalid input", () => {
  const record = { ...item, isOfflineSync: true, clientTimestamp: "2026-11-15T07:00:00Z" };
  const batch = offlineSyncBatchSchema.parse({ records: [record] });
  assert.deepEqual(batch.records, [{ ...record, isMocked: false }]);
  for (const records of [[], [record, { ...record, clientTimestamp: "07:45" }], [record, {}]]) {
    assert.equal(offlineSyncBatchSchema.safeParse({ records }).success, false);
  }
});

test("check-in flags reach geofence checks and the registered device is required", () => {
  const input = checkInSchema.parse({ ...item, isMocked: true });
  const binding = { userId: 1, boundDeviceUuid: item.deviceUuid, incomingDeviceUuid: input.deviceUuid };
  assert.doesNotThrow(() => verifyDeviceIntegrityAndBinding(binding));
  assert.throws(
    () => verifyDeviceIntegrityAndBinding({ ...binding, incomingDeviceUuid: "guest-android-02" }),
    { code: "DEVICE_NOT_RECOGNIZED" }
  );
  const outcome = evaluateGeofence({
    userLat: input.latitude,
    userLon: input.longitude,
    isMocked: input.isMocked,
    targetLat: 10,
    targetLon: 106,
    radiusMeters: 20,
  });
  assert.equal(outcome.status, "REJECTED");
  assert.match(outcome.reason ?? "", /^MOCK_LOCATION_DETECTED/);
});

test("geofence uses unrounded distance for access, even if display rounds to the radius", () => {
  for (const radiusMeters of [20, 50, 100]) {
    const result = evaluateGeofence({
      targetLat: 0,
      targetLon: 106,
      userLon: 106,
      radiusMeters,
      userLat: ((radiusMeters + 0.03) / EARTH_RADIUS_METERS) * (180 / Math.PI),
    });
    assert.equal(result.distanceMeters, radiusMeters);
    assert.equal(result.status, "REJECTED");
  }
});

test("validateOfflineTimestamp accepts valid timestamps within session window and sync SLA", () => {
  const startedAt = new Date("2026-12-24T07:30:00.000Z");
  const endsAt = new Date("2026-12-24T07:45:00.000Z");
  const now = new Date("2026-12-24T08:15:00.000Z");

  const res = validateOfflineTimestamp("2026-12-24T07:36:10.000Z", startedAt, endsAt, now);
  assert.equal(res.valid, true);
  assert.equal(res.checkedInAt?.toISOString(), "2026-12-24T07:36:10.000Z");
});

test("validateOfflineTimestamp rejects missing, late, future, and expired sync records", () => {
  const startedAt = new Date("2026-12-24T07:30:00.000Z");
  const endsAt = new Date("2026-12-24T07:45:00.000Z");
  const now = new Date("2026-12-24T08:00:00.000Z");

  assert.equal(validateOfflineTimestamp(undefined, startedAt, endsAt, now).code, "MISSING_TIMESTAMP");
  assert.equal(
    validateOfflineTimestamp("2026-12-24T07:50:00.000Z", startedAt, endsAt, now).code,
    "OUTSIDE_SESSION_WINDOW"
  );
  assert.equal(
    validateOfflineTimestamp("2026-12-24T07:10:00.000Z", startedAt, endsAt, now).code,
    "OUTSIDE_SESSION_WINDOW"
  );

  const tooLateNow = new Date("2026-12-24T10:30:00.000Z");
  assert.equal(
    validateOfflineTimestamp("2026-12-24T07:35:00.000Z", startedAt, endsAt, tooLateNow).code,
    "SYNC_LATENCY_EXCEEDED"
  );
});

test("heartbeatSchema validates battery and network payloads properly", () => {
  assert.equal(
    heartbeatSchema.safeParse({ batteryLevel: 8, networkState: "POOR", note: "Pin sắp hết" }).success,
    true
  );
  assert.equal(heartbeatSchema.safeParse({ batteryLevel: 150 }).success, false);
});

test("createRateLimitMiddleware blocks requests exceeding point quota with 429 TOO_MANY_REQUESTS", async () => {
  const limiter = createRateLimitMiddleware({
    points: 2,
    duration: 60,
    keyPrefix: "test_rl",
    keyExtractor: () => "user:test-1",
    enforceInTest: true,
  });

  const headers: Record<string, string> = {};
  const mockRes = {
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
  } as unknown as Response;
  const mockReq = { ip: "127.0.0.1", socket: { remoteAddress: "127.0.0.1" } } as unknown as Request;

  const invoke = async (): Promise<unknown> => {
    let err: unknown = undefined;
    await limiter(mockReq, mockRes, (e?: unknown) => {
      err = e;
    });
    return err;
  };

  assert.equal(await invoke(), undefined);
  assert.equal(await invoke(), undefined);

  const thirdErr = await invoke();
  assert.ok(thirdErr instanceof DomainError);
  assert.equal(thirdErr.code, "TOO_MANY_REQUESTS");
  assert.equal(thirdErr.statusCode, 429);
  assert.ok(Number(headers["Retry-After"]) >= 1);
});
