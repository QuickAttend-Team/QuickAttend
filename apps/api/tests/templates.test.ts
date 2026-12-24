import assert from "node:assert/strict";
import test from "node:test";
import { createTemplateSchema } from "@quickattend/contracts";

const room = { title: "Mobile", roomName: "A1", latitude: 10, longitude: 106, radiusMeters: 50 };

test("templates accept only supported radii and normalize form values to meters", () => {
  for (const radius of [20, 50, 100]) {
    for (const radiusMeters of [radius, String(radius)]) {
      const parsed = createTemplateSchema.parse({ ...room, radiusMeters });
      assert.equal(parsed.radiusMeters, radius);
      assert.equal(parsed.durationMinutes, 15);
    }
  }
});

test("templates reject invalid rooms, coordinates, radii and durations", () => {
  for (const patch of [
    { title: "" }, { roomName: "A" }, { latitude: 91 }, { longitude: -181 },
    { radiusMeters: 30 }, { radiusMeters: "20m" }, { durationMinutes: 4 },
    { durationMinutes: 301 }, { durationMinutes: 7.5 },
  ]) {
    assert.equal(createTemplateSchema.safeParse({ ...room, ...patch }).success, false, JSON.stringify(patch));
  }
});
