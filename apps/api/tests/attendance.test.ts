import assert from "node:assert/strict";
import test from "node:test";
import { checkInSchema, offlineSyncBatchSchema } from "@quickattend/contracts";
import { evaluateGeofence, EARTH_RADIUS_METERS } from "../src/lib/geofence.js";
import { verifyDeviceIntegrityAndBinding } from "../src/lib/deviceBinding.js";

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
  assert.throws(() => verifyDeviceIntegrityAndBinding({ ...binding, incomingDeviceUuid: "guest-android-02" }),
    { code: "DEVICE_NOT_RECOGNIZED" });
  const outcome = evaluateGeofence({
    userLat: input.latitude, userLon: input.longitude, isMocked: input.isMocked,
    targetLat: 10, targetLon: 106, radiusMeters: 20,
  });
  assert.equal(outcome.status, "REJECTED");
  assert.match(outcome.reason ?? "", /^MOCK_LOCATION_DETECTED/);
});

test("geofence uses unrounded distance for access, even if display rounds to the radius", () => {
  for (const radiusMeters of [20, 50, 100]) {
    const result = evaluateGeofence({
      targetLat: 0, targetLon: 106, userLon: 106, radiusMeters,
      userLat: (radiusMeters + 0.03) / EARTH_RADIUS_METERS * 180 / Math.PI,
    });
    assert.equal(result.distanceMeters, radiusMeters);
    assert.equal(result.status, "REJECTED");
  }
});
