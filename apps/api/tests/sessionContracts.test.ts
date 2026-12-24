import assert from "node:assert/strict";
import test from "node:test";
import { startSessionSchema, sessionFeedbackSchema } from "@quickattend/contracts";

test("one-tap session uses defaults and supports both duration limits", () => {
  assert.deepEqual(startSessionSchema.parse({ templateId: 1 }), {
    templateId: 1, radiusMeters: 20, durationMinutes: 15,
  });
  for (const durationMinutes of [5, 300]) {
    assert.ok(startSessionSchema.safeParse({ templateId: 1, durationMinutes }).success);
  }
});

test("sessions reject bad template IDs, out-of-range options and invalid GPS", () => {
  for (const patch of [
    { templateId: 0 }, { templateId: 1.2 }, { durationMinutes: 4 }, { durationMinutes: 301 },
    { radiusMeters: 51 }, { latitude: -91 }, { longitude: 181 },
  ]) {
    assert.equal(startSessionSchema.safeParse({ templateId: 1, ...patch }).success, false);
  }
});

test("session feedback is tied to a session with a 1–5 rating and bounded comment", () => {
  const feedback = { sessionId: 3, rating: 5, comment: "a".repeat(500) };
  assert.ok(sessionFeedbackSchema.safeParse(feedback).success);
  for (const patch of [{ sessionId: -1 }, { rating: 0 }, { rating: 6 }, { comment: "a".repeat(501) }]) {
    assert.equal(sessionFeedbackSchema.safeParse({ ...feedback, ...patch }).success, false);
  }
});
