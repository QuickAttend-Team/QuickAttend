import "../setup.js";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { gunzipSync } from "node:zlib";
import * as Sentry from "@sentry/node";
import pg from "pg";

// Run only against a fresh, disposable PostgreSQL container. Never use the developer's database.
test("attendance API with PostgreSQL", async (t) => {
  const password = randomUUID();
  const id = execFileSync("docker", [
    "run", "--detach", "--rm", "--tmpfs", "/var/lib/postgresql/data",
    "--publish", "127.0.0.1::5432", "--env", "POSTGRES_PASSWORD", "postgres:16-alpine",
  ], { encoding: "utf8", env: { ...process.env, POSTGRES_PASSWORD: password } }).trim();
  assert.match(id, /^[a-f0-9]{64}$/);
  const cleanup: { shutdown?: () => Promise<void> } = {};
  t.after(async () => {
    try {
      await cleanup.shutdown?.();
    } finally {
      execFileSync("docker", ["stop", "--time", "3", id]);
    }
  });
  const address = execFileSync("docker", ["port", id, "5432/tcp"], { encoding: "utf8" }).trim();
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  const url = `postgresql://postgres:${password}@${address}/postgres`;
  process.env.DATABASE_URL = url;
  for (let i = 0; i < 60; i++) {
    const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 1000 });
    try {
      await client.connect();
      await client.query("SELECT 1");
      break;
    } catch {
      if (i === 59) throw new Error("Test PostgreSQL did not become ready");
      await delay(500);
    } finally {
      await client.end();
    }
  }
  const prisma = createRequire(import.meta.url).resolve("prisma/build/index.js");
  execFileSync(process.execPath, [prisma, "migrate", "deploy"], { stdio: "inherit" });

  const events: { tags: Record<string, string>; extra: { duration_ms: number } }[] = [];
  const collector = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const envelope = req.headers["content-encoding"] === "gzip" ? gunzipSync(body) : body;
    events.push(JSON.parse(envelope.toString().trim().split("\n")[2]));
    res.end("{}");
  }).listen(0, "127.0.0.1");
  t.after(() => { collector.close(); });
  await once(collector, "listening");
  const target = collector.address();
  assert(target && typeof target !== "string");
  process.env.SENTRY_DSN = `http://abcdef@127.0.0.1:${target.port}/1`;
  const { default: app } = await import("../../src/server.js");
  const { db } = await import("../../src/server/db.js");
  const server = createServer(app).listen(0, "127.0.0.1");
  await once(server, "listening");
  cleanup.shutdown = async () => {
    server.close();
    await Sentry.close(3000);
    await db.$disconnect();
    await (globalThis as { pgPool?: pg.Pool }).pgPool?.end();
  };
  const bound = server.address();
  assert(bound && typeof bound !== "string");
  const base = `http://127.0.0.1:${bound.port}/api/v1`;
  async function call(path: string, token = "", body?: object, status = 200) {
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
      body: JSON.stringify(body),
    });
    const json = await response.json();
    assert.equal(response.status, status, `${path}: HTTP ${response.status} ${json.error?.code ?? ""}`);
    return status >= 400 ? json.error : json.data;
  }

  const user = { fullName: "QA Host", email: "host@example.edu", password: "Qa1!" + randomUUID().slice(0, 12) };
  const host = (await call("/auth/register-host", "", user, 201)).token;
  const deviceUuid = randomUUID();
  const guest = (await call("/auth/register-guest", "", {
    ...user, fullName: "QA Guest", email: "guest@example.edu", deviceUuid, platform: "ANDROID",
  }, 201)).token;
  const location = { latitude: 10, longitude: 106 };
  const template = await call("/templates", host, {
    ...location, title: "QA Class", roomName: "QA", radiusMeters: 50, durationMinutes: 10,
  }, 201);
  const open = () => call("/sessions/start", host, { templateId: template.id }, 201);
  const session = await open();
  const input = { ...location, deviceUuid, sessionId: session.id };
  const lookup = async () =>
    (await call("/sessions/active?sessionCode=" + session.sessionCode, guest)).sessions[0];

  await t.test("a second device or a second student cannot reuse a binding", async () => {
    const mismatch = await call("/attendance/check-in", guest, { ...input, deviceUuid: randomUUID() }, 403);
    assert.equal(mismatch.code, "DEVICE_NOT_RECOGNIZED");
    const conflict = await call("/auth/register-guest", "", {
      ...user, email: "second@example.edu", deviceUuid, platform: "ANDROID",
    }, 409);
    assert.equal(conflict.code, "DEVICE_BINDING_CONFLICT");
    assert.equal((await lookup()).alreadyCheckedIn, false);
  });

  await t.test("a second login recovers the same session and extension deadline", async () => {
    const login = await call("/auth/login", "", { email: user.email, password: user.password });
    const active = (await call("/sessions/active", login.token)).activeSession;
    assert.equal(active.id, session.id);
    assert.equal(active.endsAt, session.endsAt);
    assert.equal(active.radiusMeters, 50);
    assert.equal(active.durationMinutes, 10);
    const conflict = await call("/sessions/start", host, { templateId: template.id }, 409);
    assert.equal(conflict.code, "ACTIVE_SESSION_CONFLICT");
    const extended = await call(`/sessions/${session.id}/extend`, host, { extraMinutes: 5 });
    assert.equal(Date.parse(extended.endsAt) - Date.parse(session.endsAt), 300_000);
    assert.equal((await call("/sessions/active", login.token)).activeSession.endsAt, extended.endsAt);
    assert.equal((await lookup()).id, session.id);
  });

  await t.test("outside and mocked locations do not mark the guest present or block retry", async () => {
    for (const [extra, code] of [
      [{ latitude: 11 }, "OUTSIDE_GEOFENCE"],
      [{ latitude: 10.001, accuracy: 150 }, "OUTSIDE_GEOFENCE"],
      [{ isMocked: true }, "MOCK_LOCATION_DETECTED"],
    ] as const) {
      const error = await call("/attendance/check-in", guest, { ...input, ...extra }, 400);
      assert.equal(error.code, code);
      const current = await lookup();
      assert.equal(current.myAttendanceStatus, "REJECTED");
      assert.equal(current.alreadyCheckedIn, false);
      assert.equal(current.myCheckedInAt, null);
    }
  });

  await t.test("a valid retry counts once, duplicate and closed session are rejected", async () => {
    const result = await call("/attendance/check-in", guest, input, 201);
    assert.equal(result.record.status, "VALID");
    assert.equal((await lookup()).alreadyCheckedIn, true);
    assert.equal((await call("/attendance/check-in", guest, input, 409)).code, "ALREADY_CHECKED_IN");
    const roster = await call(`/sessions/${session.id}/attendances`, host);
    assert.equal(roster.summary.validCount, 1);
    assert.equal(roster.attendances.length, 1);
    await call(`/sessions/${session.id}/close`, host, {});
    assert.equal((await call("/sessions/active", host)).activeSession, null);
    assert.equal((await call("/attendance/check-in", guest, input, 409)).code, "SESSION_CLOSED");
  });

  await t.test("poor accuracy never admits an out-of-range offline record", async () => {
    const next = await open();
    const record = {
      ...input, sessionId: next.id, latitude: 10.001, accuracy: 150,
      isOfflineSync: true, clientTimestamp: new Date().toISOString(),
    };
    const batch = await call("/attendance/sync-offline", guest, { records: [record] });
    assert.equal(batch.syncedCount, 0);
    assert.equal(batch.rejectedCount, 1);
    assert.equal(batch.results[0].outcome, "REJECTED");
    assert.equal(batch.results[0].code, "OUTSIDE_GEOFENCE");
    const [current] = (await call("/sessions/active?sessionCode=" + next.sessionCode, guest)).sessions;
    assert.equal(current.myAttendanceStatus, "REJECTED");
    assert.equal(current.alreadyCheckedIn, false);
    const roster = await call(`/sessions/${next.id}/attendances`, host);
    assert.equal(roster.summary.validCount, 0);
    const retry = await call("/attendance/check-in", guest, { ...input, sessionId: next.id }, 201);
    assert.equal(retry.record.status, "VALID");
    await call(`/sessions/${next.id}/close`, host, {});
  });

  await t.test("replaying a confirmed offline batch leaves one persisted attendance", async () => {
    const next = await open();
    const record = { ...input, sessionId: next.id, isOfflineSync: true, clientTimestamp: new Date().toISOString() };
    for (const outcome of ["SYNCED", "ALREADY_CHECKED_IN"]) {
      const batch = await call("/attendance/sync-offline", guest, { records: [record] });
      assert.equal(batch.results[0].outcome, outcome);
    }
    const stored = await db.attendanceRecord.findMany({ where: { sessionId: next.id } });
    assert.equal(stored.length, 1);
    assert.equal(stored[0].isOfflineSync, true);
    await call(`/sessions/${next.id}/close`, host, {});
  });

  await t.test("a flagged check-in is retained for review without allowing duplicates", async () => {
    const next = await open();
    const checkin = { ...input, sessionId: next.id, accuracy: 150 };
    const result = await call("/attendance/check-in", guest, checkin, 201);
    assert.equal(result.record.status, "FLAGGED");
    const [current] = (await call("/sessions/active?sessionCode=" + next.sessionCode, guest)).sessions;
    assert.equal(current.alreadyCheckedIn, true);
    assert.equal(current.myAttendanceStatus, "FLAGGED");
    assert.equal((await call("/attendance/check-in", guest, checkin, 409)).code, "ALREADY_CHECKED_IN");
    await call(`/sessions/${next.id}/close`, host, {});
  });

  await t.test("a delegated lecturer can start the template only until revocation", async () => {
    const receiverEmail = "substitute@example.edu";
    const receiver = (await call("/auth/register-host", "", { ...user, email: receiverEmail }, 201)).token;
    const args = { templateId: template.id };
    await call("/sessions/start", receiver, args, 403);
    const delegation = await call("/delegations", host, { ...args, receiverEmail, durationHours: 2 }, 201);
    assert.equal((await call("/delegations/received", receiver))[0].id, delegation.id);
    const delegated = await call("/sessions/start", receiver, args, 201);
    await call(`/sessions/${delegated.id}/close`, receiver, {});
    await call(`/delegations/${delegation.id}/revoke`, host, {});
    assert.deepEqual(await call("/delegations/received", receiver), []);
    await call("/sessions/start", receiver, args, 403);
  });

  await t.test("local Sentry collector receives actual check-in outcomes without personal data", async () => {
    assert.equal(await Sentry.flush(5000), true);
    const checks = events.filter(event => event.tags.operation === "checkin");
    for (const outcome of ["success", "outside", "mocked", "failed"]) {
      assert.ok(checks.some(event => event.tags.result === outcome), outcome);
    }
    assert.ok(checks.every(event => Number.isInteger(event.extra.duration_ms) && event.extra.duration_ms >= 0));
    assert.equal(events.filter(event => event.tags.operation === "sync").length, 3);
    const telemetry = JSON.stringify(events);
    assert.doesNotMatch(telemetry, /example\.edu|deviceUuid|latitude|longitude|sessionCode|authorization/i);
    for (const privateValue of [guest, host, deviceUuid]) assert.ok(!telemetry.includes(privateValue));
  });
});
