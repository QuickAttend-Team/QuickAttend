import "./setup.js";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { gunzipSync } from "node:zlib";
import * as Sentry from "@sentry/node";
import express from "express";

// The Node test runner isolates this file. Both HTTP listeners are loopback-only.
async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return "127.0.0.1:" + address.port;
}

const envelopes: string[] = [];
const collector = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  envelopes.push((req.headers["content-encoding"] === "gzip" ? gunzipSync(body) : body).toString());
  res.end("{}");
});
let api: Server;
let base: string;
before(async () => {
  process.env.SENTRY_DSN = "http://abcdef@" + await listen(collector) + "/1";
  const { default: app } = await import("../src/server.js");
  api = createServer(app);
  base = "http://" + await listen(api) + "/api";
});
after(async () => {
  await Sentry.close(3000);
  api?.close();
  collector.close();
});

const path = "/v1/delegations";
const owner = "owner@example.edu";
const receiver = "receiver@example.edu";
const valid = { templateId: 1, receiverEmail: receiver, durationHours: 2 };

function post(url: string, body: unknown, email = owner) {
  return fetch(base + url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-lecturer-email": email },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

test("identity, templates and active session recovery require authentication", async () => {
  for (const endpoint of ["/v1/auth/me", "/v1/templates", "/v1/sessions/active"]) {
    const response = await fetch(base + endpoint);
    assert.equal(response.status, 401, endpoint);
    assert.equal((await response.json()).error.code, "UNAUTHENTICATED");
  }
});

test("health endpoint and delegation create → receive → owner-only revoke", async () => {
  const health = await fetch(base + "/health");
  assert.equal((await health.json()).status, "ok");
  const response = await post(path, valid);
  assert.equal(response.status, 201);
  const { data } = await response.json();
  assert.equal(data.senderEmail, owner);
  assert.equal(data.status, "ACCEPTED");
  const received = async () => (await (await fetch(base + path + "/received?email=" + receiver)).json()).data;
  assert.deepEqual(await received(), [data]);
  const revoke = path + "/" + data.id + "/revoke";
  assert.equal((await post(revoke, {}, receiver)).status, 403);
  assert.deepEqual(await received(), [data]);
  assert.equal((await post(revoke, {})).status, 200);
  assert.deepEqual(await received(), []);
  assert.equal((await post(path + "/999/revoke", {})).status, 404);
});

test("invalid JSON, target, email, duration and self-delegation are client errors", async () => {
  for (const body of [
    "{", { receiverEmail: receiver }, { ...valid, receiverEmail: "bad" },
    { ...valid, durationHours: 73 }, { ...valid, receiverEmail: owner },
  ]) {
    const response = await post(path, body);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error.code, /^(VALIDATION_ERROR|DELEGATION_NOT_ALLOWED)$/);
  }
});

test("Sentry SDK sends real HTTP latency and status to local collector without request data", async () => {
  await Sentry.flush(3000);
  envelopes.length = 0;
  await fetch(base + "/health");
  await fetch(base + path + "/received?email=" + receiver, { headers: { authorization: "Bearer secret-token" } });
  await post(path, { ...valid, durationHours: -1 });
  assert.equal(await Sentry.flush(5000), true);
  assert.equal(envelopes.length, 2);
  const statuses = envelopes.map(envelope => {
    assert.doesNotMatch(envelope, /example\.edu|secret-token|receiverEmail|localhost\/api/);
    const event = JSON.parse(envelope.trim().split("\n")[2]);
    assert.equal(event.tags.metric, "api_request");
    assert.equal(event.tags.operation, "delegation");
    assert.ok(Number.isInteger(event.extra.duration_ms) && event.extra.duration_ms >= 0);
    return event.tags.status;
  });
  assert.deepEqual(statuses.sort(), ["2xx", "4xx"]);
});

test("monitoring classifies the planned check-in route and server failures using a test fixture", async t => {
  const { monitorRequest } = await import("../src/lib/monitoring.js");
  const fixture = express();
  fixture.use(monitorRequest);
  fixture.post("/api/v1/attendance/check-in", (_req, res) => {
    res.locals.monitoringResult = "outside";
    res.sendStatus(400);
  });
  fixture.post("/api/v1/attendance/sync-offline", (_req, res) => res.sendStatus(503));
  const server = createServer(fixture);
  t.after(() => { server.close(); });
  const url = "http://" + await listen(server);
  await Sentry.flush(3000);
  envelopes.length = 0;
  await fetch(url + "/api/v1/attendance/check-in", { method: "POST" });
  await fetch(url + "/api/v1/attendance/sync-offline", { method: "POST" });
  assert.ok(await Sentry.flush(5000));
  const events = envelopes.map(raw => JSON.parse(raw.trim().split("\n")[2]));
  assert.equal(events.length, 2);
  const checkin = events.find(e => e.tags.operation === "checkin");
  assert.equal(checkin.tags.result, "outside");
  assert.ok(checkin.extra.duration_ms >= 0);
  const sync = events.find(e => e.tags.operation === "sync");
  assert.equal(sync.tags.status, "5xx");
  assert.equal(sync.level, "error");
});
