import { MAX_OFFLINE_SYNC_LATENCY_HOURS } from "../../config/business.js";

export interface OfflineTimestampValidationResult {
  valid: boolean;
  checkedInAt?: Date;
  code?: "MISSING_TIMESTAMP" | "INVALID_TIMESTAMP" | "OUTSIDE_SESSION_WINDOW" | "SYNC_LATENCY_EXCEEDED";
  reason?: string;
}

const CLOCK_SKEW_TOLERANCE_MS = 2 * 60_000; // 2 minutes tolerance for minor mobile clock drift

/**
 * Validates `clientTimestamp` from an offline attendance queue item to prevent late spoofing:
 * 1. Must be a valid ISO datetime string.
 * 2. Cannot be in the future beyond minor clock-skew tolerance (+2 min).
 * 3. Must fall within `[sessionStartedAt - 2 min, sessionEndsAt]`.
 * 4. Sync must arrive within `MAX_OFFLINE_SYNC_LATENCY_HOURS` after `sessionEndsAt`.
 */
export function validateOfflineTimestamp(
  clientTimestampIso: string | undefined,
  sessionStartedAt: Date,
  sessionEndsAt: Date,
  now: Date = new Date()
): OfflineTimestampValidationResult {
  if (!clientTimestampIso) {
    return {
      valid: false,
      code: "MISSING_TIMESTAMP",
      reason: "Bản ghi điểm danh ngoại tuyến bắt buộc có clientTimestamp.",
    };
  }

  const parsed = new Date(clientTimestampIso);
  if (Number.isNaN(parsed.getTime())) {
    return {
      valid: false,
      code: "INVALID_TIMESTAMP",
      reason: "Định dạng clientTimestamp không hợp lệ.",
    };
  }

  if (parsed.getTime() > now.getTime() + CLOCK_SKEW_TOLERANCE_MS) {
    return {
      valid: false,
      code: "OUTSIDE_SESSION_WINDOW",
      reason: "Thời gian điểm danh trên thiết bị vượt quá thời điểm hiện tại của máy chủ.",
    };
  }

  if (parsed.getTime() < sessionStartedAt.getTime() - CLOCK_SKEW_TOLERANCE_MS) {
    return {
      valid: false,
      code: "OUTSIDE_SESSION_WINDOW",
      reason: "Thời gian điểm danh ngoại tuyến sớm hơn thời điểm phiên bắt đầu.",
    };
  }

  if (parsed.getTime() > sessionEndsAt.getTime()) {
    return {
      valid: false,
      code: "OUTSIDE_SESSION_WINDOW",
      reason: "Thời gian điểm danh ngoại tuyến vượt quá thời điểm phiên đã kết thúc.",
    };
  }

  const maxSyncDeadlineMs = sessionEndsAt.getTime() + MAX_OFFLINE_SYNC_LATENCY_HOURS * 3_600_000;
  if (now.getTime() > maxSyncDeadlineMs) {
    return {
      valid: false,
      code: "SYNC_LATENCY_EXCEEDED",
      reason: `Bản ghi ngoại tuyến đã quá hạn đồng bộ (${MAX_OFFLINE_SYNC_LATENCY_HOURS} giờ sau khi phiên kết thúc).`,
    };
  }

  return {
    valid: true,
    checkedInAt: parsed,
  };
}
