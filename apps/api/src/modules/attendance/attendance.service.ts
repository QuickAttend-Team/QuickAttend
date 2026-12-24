import {
  ATTENDANCE_STATUS,
  SESSION_STATUS,
  checkInSchema,
  heartbeatSchema,
  offlineSyncBatchSchema,
  type CheckInInput,
} from "@quickattend/contracts";
import {
  checkDeviceOwnershipConflict,
  verifyDeviceIntegrityAndBinding,
} from "../../lib/deviceBinding.js";
import { DomainError } from "../../lib/errors.js";
import { evaluateGeofence } from "../../lib/geofence.js";
import { db } from "../../server/db.js";
import { computeSessionEndsAt, isSessionExpired } from "../sessions/sessions.logic.js";
import { validateOfflineTimestamp } from "./attendance.logic.js";

export interface CheckInResultDTO {
  record: {
    id: number;
    sessionId: number;
    guestId: number;
    deviceUuid: string;
    status: string;
    distanceMeters: number;
    isOfflineSync: boolean;
    checkedInAt: string;
  };
  session: {
    id: number;
    title: string;
    roomName: string;
    sessionCode: string;
  };
  geofence: {
    isInside: boolean;
    distanceMeters: number;
    radiusMeters: number;
    status: "VALID" | "FLAGGED" | "REJECTED";
    reason?: string;
  };
}

export interface OfflineSyncItemResult {
  sessionId: number;
  clientTimestamp?: string;
  outcome: "SYNCED" | "ALREADY_CHECKED_IN" | "REJECTED" | "FAILED";
  status?: string;
  distanceMeters?: number;
  code?: string;
  message: string;
}

export interface SessionHeartbeatAlert {
  sessionId: number;
  guestId: number;
  guestName: string;
  guestEmail: string;
  batteryLevel: number | null;
  networkState: "ONLINE" | "POOR" | "OFFLINE";
  note: string | null;
  receivedAt: string;
}

// Ephemeral live heartbeat store keyed by sessionId -> Map<guestId, alert>
const sessionHeartbeats = new Map<number, Map<number, SessionHeartbeatAlert>>();
const HEARTBEAT_TTL_MS = 30 * 60_000;

/**
 * Ensures the student's incoming hardware UUID matches their bound device
 * and is not bound to another student account (1 Device = 1 Student).
 */
async function assertAndBindGuestDevice(guestId: number, incomingDeviceUuid: string): Promise<void> {
  const cleanUuid = incomingDeviceUuid.trim();
  const [guestBindings, existingOwner] = await Promise.all([
    db.deviceBinding.findMany({
      where: { userId: guestId },
      orderBy: { boundAt: "asc" },
    }),
    db.deviceBinding.findUnique({
      where: { deviceUuid: cleanUuid },
      select: { id: true, userId: true, deviceUuid: true },
    }),
  ]);

  const primaryBinding = guestBindings[0] ?? null;

  verifyDeviceIntegrityAndBinding({
    userId: guestId,
    incomingDeviceUuid: cleanUuid,
    boundDeviceUuid: primaryBinding?.deviceUuid,
  });

  checkDeviceOwnershipConflict(
    existingOwner ? { boundUserId: existingOwner.userId, deviceUuid: existingOwner.deviceUuid } : null,
    guestId
  );

  if (!primaryBinding) {
    await db.deviceBinding.create({
      data: {
        userId: guestId,
        deviceUuid: cleanUuid,
        platform: "ANDROID",
        isTrusted: true,
      },
    });
  } else {
    await db.deviceBinding.update({
      where: { id: primaryBinding.id },
      data: { lastUsedAt: new Date() },
    });
  }
}

/**
 * US07 & US08: One-Tap GPS Check-in with Hardware UUID binding & Privacy-First persistence.
 * Never persists raw student latitude/longitude; only stores distanceMeters & status.
 */
export async function submitCheckIn(guestId: number, input: unknown): Promise<CheckInResultDTO> {
  const parsed = checkInSchema.parse(input);
  const now = new Date();

  const session = await db.attendanceSession.findUnique({
    where: { id: parsed.sessionId },
  });

  if (!session) {
    throw new DomainError("NOT_FOUND", "Không tìm thấy phiên điểm danh.", 404);
  }

  if (session.status !== SESSION_STATUS.ACTIVE) {
    throw new DomainError("SESSION_CLOSED", "Phiên điểm danh đã đóng.", 409);
  }

  if (isSessionExpired(session.startedAt, session.durationMinutes, now)) {
    const scheduledEnd = computeSessionEndsAt(session.startedAt, session.durationMinutes);
    await db.attendanceSession.update({
      where: { id: session.id },
      data: { status: SESSION_STATUS.CLOSED, endedAt: scheduledEnd },
    });
    throw new DomainError("SESSION_CLOSED", "Phiên điểm danh đã hết giờ.", 409);
  }

  await assertAndBindGuestDevice(guestId, parsed.deviceUuid);

  const existingRecord = await db.attendanceRecord.findUnique({
    where: {
      sessionId_guestId: {
        sessionId: session.id,
        guestId,
      },
    },
  });

  if (
    existingRecord &&
    (existingRecord.status === ATTENDANCE_STATUS.VALID ||
      existingRecord.status === ATTENDANCE_STATUS.FLAGGED)
  ) {
    throw new DomainError("ALREADY_CHECKED_IN", "Bạn đã điểm danh trong ca học này rồi.", 409, {
      recordId: existingRecord.id,
      status: existingRecord.status,
      checkedInAt: existingRecord.checkedInAt.toISOString(),
    });
  }

  const geofence = evaluateGeofence({
    userLat: parsed.latitude,
    userLon: parsed.longitude,
    targetLat: session.latitude,
    targetLon: session.longitude,
    radiusMeters: session.radiusMeters,
    isMocked: parsed.isMocked,
    accuracy: parsed.accuracy,
  });

  // Persist attendance attempt (Privacy-First: NO raw GPS coordinates saved)
  const storedDistance = geofence.distanceMeters >= 0 ? geofence.distanceMeters : 0;
  const record = await db.attendanceRecord.upsert({
    where: {
      sessionId_guestId: {
        sessionId: session.id,
        guestId,
      },
    },
    create: {
      sessionId: session.id,
      guestId,
      deviceUuid: parsed.deviceUuid.trim(),
      status: geofence.status,
      distanceMeters: storedDistance,
      isOfflineSync: false,
      checkedInAt: now,
    },
    update: {
      deviceUuid: parsed.deviceUuid.trim(),
      status: geofence.status,
      distanceMeters: storedDistance,
      isOfflineSync: false,
      checkedInAt: now,
    },
  });

  if (geofence.status === ATTENDANCE_STATUS.REJECTED) {
    if (parsed.isMocked) {
      throw new DomainError(
        "MOCK_LOCATION_DETECTED",
        geofence.reason || "Phát hiện giả lập vị trí GPS.",
        400,
        {
          status: geofence.status,
          distanceMeters: geofence.distanceMeters,
          recordId: record.id,
        }
      );
    }

    throw new DomainError(
      "OUTSIDE_GEOFENCE",
      geofence.reason || "Bạn đang ở ngoài phạm vi phòng học.",
      400,
      {
        status: geofence.status,
        distanceMeters: geofence.distanceMeters,
        radiusMeters: session.radiusMeters,
        recordId: record.id,
      }
    );
  }

  return {
    record: {
      id: record.id,
      sessionId: record.sessionId,
      guestId: record.guestId,
      deviceUuid: record.deviceUuid,
      status: record.status,
      distanceMeters: record.distanceMeters,
      isOfflineSync: record.isOfflineSync,
      checkedInAt: record.checkedInAt.toISOString(),
    },
    session: {
      id: session.id,
      title: session.title,
      roomName: session.roomName,
      sessionCode: session.sessionCode,
    },
    geofence: {
      isInside: geofence.isInside,
      distanceMeters: geofence.distanceMeters,
      radiusMeters: session.radiusMeters,
      status: geofence.status,
      reason: geofence.reason,
    },
  };
}

async function processSingleOfflineRecord(
  guestId: number,
  item: CheckInInput,
  now: Date
): Promise<OfflineSyncItemResult> {
  try {
    const session = await db.attendanceSession.findUnique({
      where: { id: item.sessionId },
    });

    if (!session) {
      return {
        sessionId: item.sessionId,
        clientTimestamp: item.clientTimestamp,
        outcome: "FAILED",
        code: "NOT_FOUND",
        message: "Không tìm thấy phiên điểm danh.",
      };
    }

    const effectiveEnd =
      session.endedAt ?? computeSessionEndsAt(session.startedAt, session.durationMinutes);
    const tsCheck = validateOfflineTimestamp(
      item.clientTimestamp,
      session.startedAt,
      effectiveEnd,
      now
    );

    if (!tsCheck.valid || !tsCheck.checkedInAt) {
      return {
        sessionId: item.sessionId,
        clientTimestamp: item.clientTimestamp,
        outcome: "REJECTED",
        code: tsCheck.code || "INVALID_TIMESTAMP",
        message: tsCheck.reason || "Thời gian đồng bộ ngoại tuyến không hợp lệ.",
      };
    }

    await assertAndBindGuestDevice(guestId, item.deviceUuid);

    const existing = await db.attendanceRecord.findUnique({
      where: {
        sessionId_guestId: {
          sessionId: session.id,
          guestId,
        },
      },
    });

    if (
      existing &&
      (existing.status === ATTENDANCE_STATUS.VALID || existing.status === ATTENDANCE_STATUS.FLAGGED)
    ) {
      return {
        sessionId: item.sessionId,
        clientTimestamp: item.clientTimestamp,
        outcome: "ALREADY_CHECKED_IN",
        status: existing.status,
        distanceMeters: existing.distanceMeters,
        code: "ALREADY_CHECKED_IN",
        message: "Bản ghi này đã được ghi nhận trước đó.",
      };
    }

    const geofence = evaluateGeofence({
      userLat: item.latitude,
      userLon: item.longitude,
      targetLat: session.latitude,
      targetLon: session.longitude,
      radiusMeters: session.radiusMeters,
      isMocked: item.isMocked,
      accuracy: item.accuracy,
    });

    const storedDistance = geofence.distanceMeters >= 0 ? geofence.distanceMeters : 0;

    await db.attendanceRecord.upsert({
      where: {
        sessionId_guestId: {
          sessionId: session.id,
          guestId,
        },
      },
      create: {
        sessionId: session.id,
        guestId,
        deviceUuid: item.deviceUuid.trim(),
        status: geofence.status,
        distanceMeters: storedDistance,
        isOfflineSync: true,
        checkedInAt: tsCheck.checkedInAt,
      },
      update: {
        deviceUuid: item.deviceUuid.trim(),
        status: geofence.status,
        distanceMeters: storedDistance,
        isOfflineSync: true,
        checkedInAt: tsCheck.checkedInAt,
      },
    });

    if (geofence.status === ATTENDANCE_STATUS.REJECTED) {
      return {
        sessionId: item.sessionId,
        clientTimestamp: item.clientTimestamp,
        outcome: "REJECTED",
        status: geofence.status,
        distanceMeters: geofence.distanceMeters,
        code: item.isMocked ? "MOCK_LOCATION_DETECTED" : "OUTSIDE_GEOFENCE",
        message: geofence.reason || "Bản ghi ngoại tuyến không đạt điều kiện vị trí.",
      };
    }

    return {
      sessionId: item.sessionId,
      clientTimestamp: item.clientTimestamp,
      outcome: "SYNCED",
      status: geofence.status,
      distanceMeters: geofence.distanceMeters,
      message: "Đồng bộ điểm danh ngoại tuyến thành công.",
    };
  } catch (error) {
    if (error instanceof DomainError) {
      return {
        sessionId: item.sessionId,
        clientTimestamp: item.clientTimestamp,
        outcome: "FAILED",
        code: error.code,
        message: error.message,
      };
    }
    return {
      sessionId: item.sessionId,
      clientTimestamp: item.clientTimestamp,
      outcome: "FAILED",
      code: "INTERNAL_SERVER_ERROR",
      message: error instanceof Error ? error.message : "Lỗi đồng bộ bản ghi.",
    };
  }
}

/**
 * Batch sync endpoint for Mobile Offline Queue (`POST /api/v1/attendance/sync-offline`).
 * Validates each item independently so one expired/invalid entry does not block valid records.
 */
export async function syncOfflineBatch(guestId: number, input: unknown) {
  const parsed = offlineSyncBatchSchema.parse(input);
  const now = new Date();
  const results: OfflineSyncItemResult[] = [];

  for (const item of parsed.records) {
    results.push(await processSingleOfflineRecord(guestId, item, now));
  }

  const syncedCount = results.filter(
    (r) => r.outcome === "SYNCED" || r.outcome === "ALREADY_CHECKED_IN"
  ).length;
  const rejectedCount = results.filter((r) => r.outcome === "REJECTED").length;
  const failedCount = results.filter((r) => r.outcome === "FAILED").length;

  return {
    total: results.length,
    syncedCount,
    rejectedCount,
    failedCount,
    results,
  };
}

/**
 * Returns recent check-in history for the authenticated Student (`GET /api/v1/attendance/history`).
 */
export async function getGuestAttendanceHistory(guestId: number, limit = 20) {
  const safeLimit = Math.min(Math.max(1, limit), 100);
  const records = await db.attendanceRecord.findMany({
    where: { guestId },
    orderBy: { checkedInAt: "desc" },
    take: safeLimit,
    include: {
      session: {
        select: {
          id: true,
          title: true,
          roomName: true,
          sessionCode: true,
          startedAt: true,
          status: true,
        },
      },
    },
  });

  return records.map((r) => ({
    id: r.id,
    sessionId: r.sessionId,
    status: r.status,
    distanceMeters: r.distanceMeters,
    isOfflineSync: r.isOfflineSync,
    checkedInAt: r.checkedInAt.toISOString(),
    session: {
      id: r.session.id,
      title: r.session.title,
      roomName: r.session.roomName,
      sessionCode: r.session.sessionCode,
      startedAt: r.session.startedAt.toISOString(),
      status: r.session.status,
    },
  }));
}

/**
 * Records an emergency low-battery or poor-network heartbeat from a student device
 * so the Host sees the alert on the active session screen.
 */
export async function recordSessionHeartbeat(
  guestId: number,
  guestName: string,
  guestEmail: string,
  sessionId: number,
  input: unknown
): Promise<SessionHeartbeatAlert> {
  const parsed = heartbeatSchema.parse(input ?? {});
  const session = await db.attendanceSession.findUnique({
    where: { id: sessionId },
    select: { id: true, status: true },
  });

  if (!session) {
    throw new DomainError("NOT_FOUND", "Không tìm thấy phiên điểm danh.", 404);
  }
  if (session.status !== SESSION_STATUS.ACTIVE) {
    throw new DomainError("SESSION_CLOSED", "Phiên điểm danh đã đóng.", 409);
  }

  const alert: SessionHeartbeatAlert = {
    sessionId,
    guestId,
    guestName,
    guestEmail,
    batteryLevel: parsed.batteryLevel ?? null,
    networkState: parsed.networkState,
    note: parsed.note?.trim() || null,
    receivedAt: new Date().toISOString(),
  };

  let mapForSession = sessionHeartbeats.get(sessionId);
  if (!mapForSession) {
    mapForSession = new Map<number, SessionHeartbeatAlert>();
    sessionHeartbeats.set(sessionId, mapForSession);
  }
  mapForSession.set(guestId, alert);

  return alert;
}

/**
 * Retrieves recent active heartbeat alerts for a session (pruning stale alerts > 30 min).
 */
export function getSessionHeartbeats(sessionId: number): SessionHeartbeatAlert[] {
  const mapForSession = sessionHeartbeats.get(sessionId);
  if (!mapForSession) {
    return [];
  }

  const cutoff = Date.now() - HEARTBEAT_TTL_MS;
  const active: SessionHeartbeatAlert[] = [];

  for (const [guestId, alert] of mapForSession.entries()) {
    if (new Date(alert.receivedAt).getTime() < cutoff) {
      mapForSession.delete(guestId);
    } else {
      active.push(alert);
    }
  }

  active.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return active;
}

/**
 * Clears heartbeat alerts once a session is closed.
 */
export function clearSessionHeartbeats(sessionId: number): void {
  sessionHeartbeats.delete(sessionId);
}
