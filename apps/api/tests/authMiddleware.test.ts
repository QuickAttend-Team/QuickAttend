import "./setup.js";
import assert from "node:assert/strict";
import test from "node:test";
import type { NextFunction, Request, Response } from "express";
import { USER_ROLES } from "@quickattend/contracts";
import { DomainError } from "../src/lib/errors.js";
import {
  extractBearerToken,
  requireAuth,
  requireRole,
} from "../src/server/authMiddleware.js";
import { signSessionToken } from "../src/server/session.js";

function runMiddleware(
  mw: (req: Request, res: Response, next: NextFunction) => void,
  req: Request
): unknown {
  let captured: unknown = undefined;
  mw(req, {} as Response, (err?: unknown) => {
    captured = err;
  });
  return captured;
}

test("extractBearerToken parses valid Bearer headers and rejects malformed values", () => {
  assert.equal(extractBearerToken("Bearer abc.def.ghi"), "abc.def.ghi");
  assert.equal(extractBearerToken("bearer token123"), "token123");
  assert.equal(extractBearerToken(undefined), null);
  assert.equal(extractBearerToken("Basic abc123"), null);
  assert.equal(extractBearerToken("Bearer "), null);
  assert.equal(extractBearerToken("Bearer a b"), null);
});

test("requireAuth attaches decoded payload for valid JWT and rejects missing/tampered tokens", () => {
  const token = signSessionToken({
    userId: 42,
    email: "giangvien@hcmut.edu.vn",
    fullName: "GV Test",
    role: USER_ROLES.HOST,
  });

  const validReq = { headers: { authorization: `Bearer ${token}` } } as unknown as Request;
  assert.equal(runMiddleware(requireAuth, validReq), undefined);
  assert.equal(validReq.auth?.userId, 42);
  assert.equal(validReq.auth?.role, USER_ROLES.HOST);

  const missingReq = { headers: {} } as unknown as Request;
  const missingErr = runMiddleware(requireAuth, missingReq);
  assert.ok(missingErr instanceof DomainError);
  assert.equal(missingErr.code, "UNAUTHENTICATED");
  assert.equal(missingErr.statusCode, 401);

  const tamperedReq = { headers: { authorization: `Bearer ${token}tampered` } } as unknown as Request;
  const tamperedErr = runMiddleware(requireAuth, tamperedReq);
  assert.ok(tamperedErr instanceof DomainError);
  assert.equal(tamperedErr.code, "UNAUTHENTICATED");
});

test("requireRole allows matching role and returns 403 FORBIDDEN for unauthorized role", () => {
  const hostOnly = requireRole(USER_ROLES.HOST);

  const hostReq = {
    auth: { userId: 1, email: "a@hcmut.edu.vn", fullName: "Host", role: USER_ROLES.HOST, exp: 9999999999 },
  } as unknown as Request;
  assert.equal(runMiddleware(hostOnly, hostReq), undefined);

  const guestReq = {
    auth: { userId: 2, email: "sv@hcmut.edu.vn", fullName: "Guest", role: USER_ROLES.GUEST, exp: 9999999999 },
  } as unknown as Request;
  const forbiddenErr = runMiddleware(hostOnly, guestReq);
  assert.ok(forbiddenErr instanceof DomainError);
  assert.equal(forbiddenErr.code, "FORBIDDEN");
  assert.equal(forbiddenErr.statusCode, 403);
});
