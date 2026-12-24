import assert from "node:assert/strict";
import test from "node:test";
import { extendSessionSchema, updateTemplateSchema } from "@quickattend/contracts";
import {
  canManageSession,
  computeRemainingSeconds,
  computeSessionEndsAt,
  generateSessionCode,
  isSessionExpired,
  summarizeAttendanceRecords,
} from "../src/modules/sessions/sessions.logic.js";

test("generateSessionCode returns a 6-digit numeric string", () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generateSessionCode();
    assert.match(code, /^\d{6}$/);
  }
});

test("session timing helpers compute endsAt, expiration, and remaining seconds accurately", () => {
  const startedAt = new Date("2026-12-24T07:30:00.000Z");
  const endsAt = computeSessionEndsAt(startedAt, 15);
  assert.equal(endsAt.toISOString(), "2026-12-24T07:45:00.000Z");

  const mid = new Date("2026-12-24T07:40:00.000Z");
  assert.equal(isSessionExpired(startedAt, 15, mid), false);
  assert.equal(computeRemainingSeconds(startedAt, 15, mid), 300);

  const after = new Date("2026-12-24T07:46:00.000Z");
  assert.equal(isSessionExpired(startedAt, 15, after), true);
  assert.equal(computeRemainingSeconds(startedAt, 15, after), 0);
});

test("canManageSession permits both original host and delegated active host", () => {
  const session = { hostId: 10, activeHostId: 25 };
  assert.equal(canManageSession(session, 10), true);
  assert.equal(canManageSession(session, 25), true);
  assert.equal(canManageSession(session, 99), false);
});

test("summarizeAttendanceRecords aggregates VALID, FLAGGED, and REJECTED counts", () => {
  const summary = summarizeAttendanceRecords([
    { status: "VALID" },
    { status: "VALID" },
    { status: "FLAGGED" },
    { status: "REJECTED" },
  ]);

  assert.deepEqual(summary, {
    totalRecords: 4,
    validCount: 2,
    flaggedCount: 1,
    rejectedCount: 1,
  });
});

test("updateTemplateSchema and extendSessionSchema enforce bounds", () => {
  assert.equal(updateTemplateSchema.safeParse({ radiusMeters: 50 }).success, true);
  assert.equal(updateTemplateSchema.safeParse({ radiusMeters: 75 }).success, false);
  assert.equal(extendSessionSchema.parse({}).extraMinutes, 5);
  assert.equal(extendSessionSchema.safeParse({ extraMinutes: 120 }).success, false);
});
