import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@quickattend/contracts";
import { DomainError } from "../lib/errors.js";
import { verifySessionToken, type SessionPayload } from "./session.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: SessionPayload;
    }
  }
}

/**
 * Extracts a Bearer token from an Authorization header value.
 */
export function extractBearerToken(authorizationHeader?: string): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const [scheme, token, ...rest] = authorizationHeader.trim().split(/\s+/);
  if (rest.length > 0 || !scheme || !token || scheme.toLowerCase() !== "bearer") {
    return null;
  }
  return token;
}

/**
 * Middleware that verifies the Bearer JWT and attaches `req.auth`.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new DomainError("UNAUTHENTICATED", "Vui lòng đăng nhập để thực hiện thao tác này.", 401);
    }
    req.auth = verifySessionToken(token);
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Middleware factory enforcing that `req.auth.role` belongs to `allowedRoles`.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!req.auth) {
        throw new DomainError("UNAUTHENTICATED", "Vui lòng đăng nhập để thực hiện thao tác này.", 401);
      }
      if (!allowedRoles.includes(req.auth.role as UserRole)) {
        throw new DomainError(
          "FORBIDDEN",
          "Bạn không có quyền thực hiện thao tác này với vai trò hiện tại.",
          403,
          { requiredRoles: allowedRoles, currentRole: req.auth.role }
        );
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
