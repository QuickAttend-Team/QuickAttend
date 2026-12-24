import * as Sentry from "@sentry/node";
import { safeEvent, type Dimensions } from "@quickattend/contracts";
import type { RequestHandler } from "express";
import { env } from "../config/env.js";

if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    sendDefaultPii: false,
    defaultIntegrations: false,
    skipOpenTelemetrySetup: true,
    beforeSend: safeEvent,
  });
}

function operation(path: string): Dimensions["operation"] {
  if (/^\/api\/v1\/delegations(?:\/|$)/.test(path)) return "delegation";
  if (/^\/api\/(?:v1\/)?attendance\/(?:verify|check-?in)\/?$/.test(path)) return "checkin";
  if (/^\/api\/(?:v1\/)?attendance\/sync(?:-offline)?\/?$/.test(path)) return "sync";
  return "other";
}

export const monitorRequest: RequestHandler = (req, res, next) => {
  if (env.SENTRY_DSN && req.path !== "/api/health" && req.method !== "OPTIONS") {
    const started = performance.now();
    const route = operation(req.path);
    res.once("finish", () => {
      const status = res.statusCode;
      const tags: Dimensions = {
        operation: route,
        status: status >= 500 ? "5xx" : status >= 400 ? "4xx" : status >= 300 ? "3xx" : "2xx",
        result: res.locals.monitoringResult ?? (status >= 400 ? "failed" : "success"),
      };
      Sentry.captureEvent({
        message: "api_request", tags,
        extra: { duration_ms: performance.now() - started },
      });
    });
  }
  next();
};
