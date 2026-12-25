import test from "node:test";
import assert from "node:assert/strict";
import {
  isRecoverableHostSession,
  isPersistedSessionStillValid,
} from "../../mobile/src/utils/sessionRecovery.js";

test("isRecoverableHostSession accepts an active, unexpired session", () => {
  const now = Date.parse("2026-12-25T10:00:00.000Z");
  const ok = isRecoverableHostSession(
    {
      id: 42,
      status: "ACTIVE",
      endsAt: "2026-12-25T10:08:00.000Z",
      remainingSeconds: 480,
    },
    null,
    now
  );
  assert.equal(ok, true);
});

test("isRecoverableHostSession rejects closed, expired, or pending-close sessions", () => {
  const now = Date.parse("2026-12-25T10:00:00.000Z");

  assert.equal(
    isRecoverableHostSession(
      { id: 42, status: "CLOSED", endsAt: "2026-12-25T10:08:00.000Z", remainingSeconds: 480 },
      null,
      now
    ),
    false
  );

  assert.equal(
    isRecoverableHostSession(
      { id: 42, status: "ACTIVE", endsAt: "2026-12-25T09:59:59.000Z", remainingSeconds: 60 },
      null,
      now
    ),
    false
  );

  assert.equal(
    isRecoverableHostSession(
      { id: 42, status: "ACTIVE", endsAt: "2026-12-25T10:08:00.000Z", remainingSeconds: 0 },
      null,
      now
    ),
    false
  );

  assert.equal(
    isRecoverableHostSession(
      { id: 42, status: "ACTIVE", endsAt: "2026-12-25T10:08:00.000Z", remainingSeconds: 480 },
      42,
      now
    ),
    false
  );
});

test("isPersistedSessionStillValid rejects expired or pending-close offline sessions", () => {
  const now = Date.parse("2026-12-25T10:00:00.000Z");

  assert.equal(
    isPersistedSessionStillValid(42, "2026-12-25T10:05:00.000Z", null, now),
    true
  );
  assert.equal(
    isPersistedSessionStillValid(42, "2026-12-25T09:55:00.000Z", null, now),
    false
  );
  assert.equal(
    isPersistedSessionStillValid(42, "2026-12-25T10:05:00.000Z", 42, now),
    false
  );
  assert.equal(isPersistedSessionStillValid(null, null, null, now), false);
});
