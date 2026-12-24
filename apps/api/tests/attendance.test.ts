import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { heartbeatSchema, offlineSyncBatchSchema } from "@quickattend/contracts";
import { DomainError } from "../src/lib/errors.js";
import { validateOfflineTimestamp } from "../src/modules/attendance/attendance.logic.js";
import { createRateLimitMiddleware } from "../src/server/rateLimit.js";

test("validateOfflineTimestamp accepts valid timestamps within session window and sync SLA", () => {
  const startedAt = new Date("2026-12-24T07:30:00.000Z");
  const endsAt = new Date("2026-12-24T07:45:00.000Z");
  const now = new Date("2026-12-24T08:15:00.000Z"); // 30m after close (< 2h limit)

  const res = validateOfflineTimestamp("2026-12-24T07:36:10.000Z", startedAt, endsAt, now);
  assert.equal(res.valid, true);
  assert.equal(res.checkedInAt?.toISOString(), "2026-12-24T07:36:10.000Z");
});

test("validateOfflineTimestamp rejects missing, late, future, and expired sync records", () => {
  const startedAt = new Date("2026-12-24T07:30:00.000Z");
  const endsAt = new Date("2026-12-24T07:45:00.000Z");
  const now = new Date("2026-12-24T08:00:00.000Z");

  // Missing
  assert.equal(validateOfflineTimestamp(undefined, startedAt, endsAt, now).code, "MISSING_TIMESTAMP");

  // Checked in after session ended
  assert.equal(
    validateOfflineTimestamp("2026-12-24T07:50:00.000Z", startedAt, endsAt, now).code,
    "OUTSIDE_SESSION_WINDOW"
  );

  // Checked in way before session started
  assert.equal(
    validateOfflineTimestamp("2026-12-24T07:10:00.000Z", startedAt, endsAt, now).code,
    "OUTSIDE_SESSION_WINDOW"
  );

  // Arrived > 2 hours after session ended
  const tooLateNow = new Date("2026-12-24T10:30:00.000Z");
  assert.equal(
    validateOfflineTimestamp("2026-12-24T07:35:00.000Z", startedAt, endsAt, tooLateNow).code,
    "SYNC_LATENCY_EXCEEDED"
  );
});

test("heartbeatSchema and offlineSyncBatchSchema validate payloads properly", () => {
  assert.equal(
    heartbeatSchema.safeParse({ batteryLevel: 8, networkState: "POOR", note: "Pin sắp hết" }).success,
    true
  );
  assert.equal(heartbeatSchema.safeParse({ batteryLevel: 150 }).success, false);
  assert.equal(offlineSyncBatchSchema.safeParse({ records: [] }).success, false);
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
