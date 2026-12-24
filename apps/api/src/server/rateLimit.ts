import type { NextFunction, Request, Response } from "express";
import { RateLimiterMemory, type RateLimiterRes } from "rate-limiter-flexible";
import { DomainError } from "../lib/errors.js";

function isRateLimiterRes(value: unknown): value is RateLimiterRes {
  return (
    typeof value === "object" &&
    value !== null &&
    "msBeforeNext" in value &&
    typeof (value as RateLimiterRes).msBeforeNext === "number"
  );
}

/**
 * Creates an Express middleware backed by `rate-limiter-flexible`.
 * Disabled in `NODE_ENV=test` unless `enforceInTest` is explicitly true.
 */
export function createRateLimitMiddleware(options: {
  points: number;
  duration: number;
  keyPrefix: string;
  keyExtractor?: (req: Request) => string;
  message?: string;
  enforceInTest?: boolean;
}) {
  const limiter = new RateLimiterMemory({
    points: options.points,
    duration: options.duration,
    keyPrefix: options.keyPrefix,
  });

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (process.env.NODE_ENV === "test" && !options.enforceInTest) {
      next();
      return;
    }

    const key = options.keyExtractor
      ? options.keyExtractor(req)
      : req.ip || req.socket.remoteAddress || "unknown";

    try {
      await limiter.consume(key);
      next();
    } catch (rej) {
      const retryAfterSeconds = isRateLimiterRes(rej)
        ? Math.max(1, Math.ceil(rej.msBeforeNext / 1000))
        : options.duration;
      res.setHeader("Retry-After", String(retryAfterSeconds));
      next(
        new DomainError(
          "TOO_MANY_REQUESTS",
          options.message || "Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.",
          429,
          { retryAfterSeconds }
        )
      );
    }
  };
}

/**
 * Auth rate limiter: 20 requests / minute per IP to protect login & registration endpoints.
 */
export const authRateLimiter = createRateLimitMiddleware({
  points: 20,
  duration: 60,
  keyPrefix: "rl_auth",
  message: "Quá nhiều lần thử đăng nhập/đăng ký. Vui lòng chờ 1 phút rồi thử lại.",
});

/**
 * Attendance check-in rate limiter: keyed by authenticated `userId` (falling back to IP)
 * so 60–100 students sharing the same campus Wi-Fi NAT IP never block each other,
 * while preventing individual spam requests.
 */
export const checkInRateLimiter = createRateLimitMiddleware({
  points: 30,
  duration: 60,
  keyPrefix: "rl_checkin",
  keyExtractor: (req) =>
    req.auth?.userId ? `user:${req.auth.userId}` : `ip:${req.ip || "unknown"}`,
  message: "Bạn thao tác điểm danh quá nhanh. Vui lòng chờ vài giây rồi thử lại.",
});
