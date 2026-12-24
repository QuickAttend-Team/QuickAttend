import { z } from "zod";

// Only these low-cardinality dimensions may cross the telemetry boundary.
const metric = z.enum([
  "app_started", "js_crash", "js_error", "host_session_started", "delegation_created",
  "delegation_fallback", "guest_checkin_attempted", "guest_checkin_completed",
  "guest_checkin_queued", "guest_checkin_dropped", "gps_result", "offline_sync", "api_request",
]);
const dimensions = z.object({
  mode: z.enum(["live", "demo"]).optional(),
  result: z.enum(["success", "failed", "cancelled", "denied", "mocked", "outside", "gps_error"]).optional(),
  operation: z.enum(["delegation", "checkin", "sync", "other"]).optional(),
  status: z.enum(["2xx", "3xx", "4xx", "5xx"]).optional(),
});
export type Metric = z.infer<typeof metric>;
export type Dimensions = z.infer<typeof dimensions>;

// Rebuild the event instead of trying to redact arbitrary SDK context, URLs and error text.
export function safeEvent(event: {
  event_id?: string;
  timestamp?: number;
  message?: string;
  tags?: unknown;
  extra?: Record<string, unknown>;
  exception?: { values?: { mechanism?: { handled?: boolean } }[] };
  level?: string;
}) {
  const error = event.exception?.values;
  const fatal = event.level === "fatal" || error?.some(e => e.mechanism?.handled === false);
  const name = metric.safeParse(error ? (fatal ? "js_crash" : "js_error") : event.message);
  const tags = dimensions.safeParse(error ? {} : event.tags ?? {});
  if (!name.success || !tags.success) return null;

  const ms = event.extra?.duration_ms;
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    message: name.data,
    level: fatal ? "fatal" as const : error || tags.data.status === "5xx" ? "error" as const : "info" as const,
    tags: { ...tags.data, metric: name.data },
    extra: typeof ms === "number" && Number.isFinite(ms) && ms >= 0
      ? { duration_ms: Math.round(ms) } : {},
  };
}
