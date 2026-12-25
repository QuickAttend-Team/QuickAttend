import {
  ATTENDANCE_STATUS,
  DELEGATION_STATUS,
  SESSION_STATUS,
  USER_ROLES,
  extendSessionSchema,
  startSessionSchema,
} from "@quickattend/contracts";
import { MAX_SESSION_DURATION_MINUTES } from "../../config/business.js";
import { DomainError } from "../../lib/errors.js";
import { db } from "../../server/db.js";
import type { SessionPayload } from "../../server/session.js";
import {
  clearSessionHeartbeats,
  getSessionHeartbeats,
  type SessionHeartbeatAlert,
} from "../attendance/attendance.service.js";
import {
  canManageSession,
  computeRemainingSeconds,
  computeSessionEndsAt,
  generateSessionCode,
  isSessionExpired,
  summarizeAttendanceRecords,
  type AttendanceSummary,
} from "./sessions.logic.js";

export interface SessionDTO {
  id: number;
  templateId: number | null;
  hostId: number;
  activeHostId: number;
  sessionCode: string;
  title: string;
  roomName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  durationMinutes: number;
  status: string;
  startedAt: string;
  endedAt: string | null;
  endsAt: string;
  remainingSeconds: number;
  createdAt: string;
}

export interface AttendanceRecordDTO {
  id: number;
  sessionId: number;
  guestId: number;
  deviceUuid: string;
  status: string;
  distanceMeters: number;
  isOfflineSync: boolean;
  checkedInAt: string;
  guest: {
    userId: number;
    fullName: string;
    email: string;
  };
}

interface RawSession {
  id: number;
  templateId: number | null;
  hostId: number;
  activeHostId: number;
  sessionCode: string;
  title: string;
  roomName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  durationMinutes: number;
  status: string;
  startedAt: Date;
  endedAt: Date | null;
  createdAt: Date;
}

function serializeSession(session: RawSession, now: Date = new Date()): SessionDTO {
  const scheduledEnd = computeSessionEndsAt(session.startedAt, session.durationMinutes);
  const remainingSeconds =
    session.status === SESSION_STATUS.ACTIVE
      ? computeRemainingSeconds(session.startedAt, session.durationMinutes, now)
      : 0;

  return {
    id: session.id,
    templateId: session.templateId,
    hostId: session.hostId,
    activeHostId: session.activeHostId,
    sessionCode: session.sessionCode,
    title: session.title,
    roomName: session.roomName,
    latitude: session.latitude,
    longitude: session.longitude,
    radiusMeters: session.radiusMeters,
    durationMinutes: session.durationMinutes,
    status: session.status,
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt ? session.endedAt.toISOString() : null,
    endsAt: scheduledEnd.toISOString(),
    remainingSeconds,
    createdAt: session.createdAt.toISOString(),
  };
}

/**
 * Automatically closes any ACTIVE sessions in the given scope whose scheduled end has elapsed.
 */
async function expireStaleActiveSessions(hostFilter?: number): Promise<void> {
  const now = new Date();
  const candidates = await db.attendanceSession.findMany({
    where: {
      status: SESSION_STATUS.ACTIVE,
      ...(hostFilter !== undefined
        ? { OR: [{ hostId: hostFilter }, { activeHostId: hostFilter }] }
        : {}),
    },
    select: {
      id: true,
      startedAt: true,
      durationMinutes: true,
    },
  });

  const expired = candidates.filter((s) => isSessionExpired(s.startedAt, s.durationMinutes, now));
  if (expired.length === 0) {
    return;
  }

  await Promise.all(
    expired.map((s) =>
      db.attendanceSession.update({
        where: { id: s.id },
        data: {
          status: SESSION_STATUS.CLOSED,
          endedAt: computeSessionEndsAt(s.startedAt, s.durationMinutes),
        },
      })
    )
  );
}

/**
 * Generates a 6-digit session code not currently used by another ACTIVE session.
 */
async function generateUniqueActiveSessionCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateSessionCode();
    const conflict = await db.attendanceSession.findFirst({
      where: { sessionCode: code, status: SESSION_STATUS.ACTIVE },
      select: { id: true },
    });
    if (!conflict) {
      return code;
    }
  }
  return generateSessionCode();
}

/**
 * US04: Start a new attendance session in 1 tap (from a saved template or ad-hoc fields).
 * Rejects with 409 ACTIVE_SESSION_CONFLICT if the Host already has an active session.
 */
export async function startSession(
  actor: Pick<SessionPayload, "userId" | "email">,
  input: unknown
): Promise<SessionDTO> {
  const hostId = actor.userId;
  const actorEmail = actor.email.trim().toLowerCase();
  const rawInput =
    input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const parsed = startSessionSchema.parse(input);

  await expireStaleActiveSessions(hostId);

  const existingActive = await db.attendanceSession.findFirst({
    where: {
      status: SESSION_STATUS.ACTIVE,
      OR: [{ hostId }, { activeHostId: hostId }],
    },
    orderBy: { startedAt: "desc" },
  });

  if (existingActive) {
    throw new DomainError(
      "ACTIVE_SESSION_CONFLICT",
      "Bạn đang có một phiên điểm danh đang mở. Vui lòng đóng phiên hiện tại trước khi mở phiên mới.",
      409,
      {
        activeSessionId: existingActive.id,
        sessionCode: existingActive.sessionCode,
        title: existingActive.title,
      }
    );
  }

  let sessionOwnerHostId = hostId;
  let title = parsed.title?.trim();
  let roomName = parsed.roomName?.trim();
  let latitude = parsed.latitude;
  let longitude = parsed.longitude;
  let radiusMeters: number = parsed.radiusMeters;
  let durationMinutes: number = parsed.durationMinutes;
  let templateId: number | null = null;

  if (parsed.templateId !== undefined) {
    const template = await db.attendanceTemplate.findUnique({
      where: { id: parsed.templateId },
    });

    if (!template) {
      throw new DomainError("NOT_FOUND", "Không tìm thấy mẫu điểm danh được chọn.", 404);
    }

    if (template.hostId !== hostId) {
      // Allow starting the session if the lecturer holds an active, unexpired template delegation (US05)
      const validDelegation = await db.sessionDelegation.findFirst({
        where: {
          templateId: template.id,
          status: DELEGATION_STATUS.ACCEPTED,
          delegatedUntil: { gt: new Date() },
          OR: [{ receiverId: hostId }, { receiverEmail: actorEmail }],
        },
        select: { id: true },
      });

      if (!validDelegation) {
        throw new DomainError(
          "FORBIDDEN",
          "Bạn không có quyền mở phiên từ mẫu điểm danh này.",
          403
        );
      }
      sessionOwnerHostId = template.hostId;
    }

    templateId = template.id;
    title = title || template.title;
    roomName = roomName || template.roomName;
    latitude = latitude ?? template.latitude;
    longitude = longitude ?? template.longitude;
    // Preserve template's radius & duration unless explicitly overridden in request body
    radiusMeters =
      rawInput.radiusMeters !== undefined ? parsed.radiusMeters : template.radiusMeters;
    durationMinutes =
      rawInput.durationMinutes !== undefined
        ? parsed.durationMinutes
        : template.durationMinutes;
  }

  if (!title || !roomName || latitude === undefined || longitude === undefined) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Vui lòng cung cấp templateId hợp lệ hoặc nhập đầy đủ tên môn học, phòng học và tọa độ GPS.",
      400
    );
  }

  const sessionCode = await generateUniqueActiveSessionCode();

  const created = await db.attendanceSession.create({
    data: {
      templateId,
      hostId: sessionOwnerHostId,
      activeHostId: hostId,
      sessionCode,
      title,
      roomName,
      latitude,
      longitude,
      radiusMeters,
      durationMinutes,
      status: SESSION_STATUS.ACTIVE,
    },
  });

  return serializeSession(created);
}

/**
 * Fetches currently active session context:
 * - For Host/Admin: returns the lecturer's active session (if any) + real-time attendance summary.
 * - For Guest (Student): returns active sessions open for 1-tap check-in (+ optional sessionCode filter).
 */
export async function getActiveSessions(user: SessionPayload, sessionCode?: string) {
  const now = new Date();

  if (user.role === USER_ROLES.HOST || user.role === USER_ROLES.ADMIN) {
    await expireStaleActiveSessions(user.userId);

    const active = await db.attendanceSession.findFirst({
      where: {
        status: SESSION_STATUS.ACTIVE,
        OR: [{ hostId: user.userId }, { activeHostId: user.userId }],
      },
      orderBy: { startedAt: "desc" },
      include: {
        attendances: {
          select: { status: true },
        },
      },
    });

    if (!active) {
      return { activeSession: null, summary: null };
    }

    return {
      activeSession: serializeSession(active, now),
      summary: summarizeAttendanceRecords(active.attendances),
    };
  }

  // Guest view: expire stale active sessions first, then return active sessions open for check-in
  await expireStaleActiveSessions();

  const trimmedCode = sessionCode?.trim();
  const activeSessions = await db.attendanceSession.findMany({
    where: {
      status: SESSION_STATUS.ACTIVE,
      ...(trimmedCode ? { sessionCode: trimmedCode } : {}),
    },
    orderBy: { startedAt: "desc" },
    include: {
      host: { select: { fullName: true } },
      attendances: {
        where: { guestId: user.userId },
        select: { status: true, checkedInAt: true },
      },
    },
  });

  return {
    sessions: activeSessions.map((s) => {
      const record = s.attendances[0];
      // Rejections are retained for review. Only accepted attempts block another check-in.
      const alreadyCheckedIn =
        record?.status === ATTENDANCE_STATUS.VALID || record?.status === ATTENDANCE_STATUS.FLAGGED;
      return {
        ...serializeSession(s, now),
        hostName: s.host.fullName,
        alreadyCheckedIn,
        myAttendanceStatus: record?.status ?? null,
        myCheckedInAt: alreadyCheckedIn ? record.checkedInAt.toISOString() : null,
      };
    }),
  };
}

/**
 * US06: Real-time attendance progress and student roster for a specific session.
 */
export async function getSessionAttendances(
  userId: number,
  sessionId: number
): Promise<{
  session: SessionDTO;
  summary: AttendanceSummary;
  attendances: AttendanceRecordDTO[];
  heartbeats: SessionHeartbeatAlert[];
}> {
  const now = new Date();
  let session = await db.attendanceSession.findUnique({
    where: { id: sessionId },
    include: {
      attendances: {
        orderBy: { checkedInAt: "desc" },
        include: {
          guest: {
            select: {
              userId: true,
              fullName: true,
              email: true,
            },
          },
        },
      },
    },
  });

  if (!session) {
    throw new DomainError("NOT_FOUND", "Không tìm thấy phiên điểm danh.", 404);
  }
  if (!canManageSession(session, userId)) {
    throw new DomainError("FORBIDDEN", "Bạn không có quyền xem danh sách phiên điểm danh này.", 403);
  }

  // Auto-close if scheduled time has elapsed
  if (
    session.status === SESSION_STATUS.ACTIVE &&
    isSessionExpired(session.startedAt, session.durationMinutes, now)
  ) {
    const scheduledEnd = computeSessionEndsAt(session.startedAt, session.durationMinutes);
    await db.attendanceSession.update({
      where: { id: session.id },
      data: { status: SESSION_STATUS.CLOSED, endedAt: scheduledEnd },
    });
    session = { ...session, status: SESSION_STATUS.CLOSED, endedAt: scheduledEnd };
  }

  const attendances: AttendanceRecordDTO[] = session.attendances.map((a) => ({
    id: a.id,
    sessionId: a.sessionId,
    guestId: a.guestId,
    deviceUuid: a.deviceUuid,
    status: a.status,
    distanceMeters: a.distanceMeters,
    isOfflineSync: a.isOfflineSync,
    checkedInAt: a.checkedInAt.toISOString(),
    guest: a.guest,
  }));

  return {
    session: serializeSession(session, now),
    summary: summarizeAttendanceRecords(session.attendances),
    attendances,
    heartbeats: getSessionHeartbeats(session.id),
  };
}

/**
 * US04/US06: Extend an active session's duration (default +5 minutes).
 */
export async function extendSession(
  userId: number,
  sessionId: number,
  input: unknown
): Promise<SessionDTO> {
  const parsed = extendSessionSchema.parse(input ?? {});
  const now = new Date();

  const session = await db.attendanceSession.findUnique({ where: { id: sessionId } });
  if (!session) {
    throw new DomainError("NOT_FOUND", "Không tìm thấy phiên điểm danh.", 404);
  }
  if (!canManageSession(session, userId)) {
    throw new DomainError("FORBIDDEN", "Bạn không có quyền gia hạn phiên điểm danh này.", 403);
  }
  if (session.status !== SESSION_STATUS.ACTIVE) {
    throw new DomainError("SESSION_CLOSED", "Phiên điểm danh đã đóng, không thể gia hạn.", 409);
  }
  if (isSessionExpired(session.startedAt, session.durationMinutes, now)) {
    const scheduledEnd = computeSessionEndsAt(session.startedAt, session.durationMinutes);
    await db.attendanceSession.update({
      where: { id: session.id },
      data: { status: SESSION_STATUS.CLOSED, endedAt: scheduledEnd },
    });
    throw new DomainError("SESSION_CLOSED", "Phiên điểm danh đã hết giờ và tự động đóng.", 409);
  }

  const nextDuration = session.durationMinutes + parsed.extraMinutes;
  if (nextDuration > MAX_SESSION_DURATION_MINUTES) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `Tổng thời lượng phiên không được vượt quá ${MAX_SESSION_DURATION_MINUTES} phút.`,
      400
    );
  }

  const updated = await db.attendanceSession.update({
    where: { id: session.id },
    data: { durationMinutes: nextDuration },
  });

  return serializeSession(updated, now);
}

/**
 * US04/US06: Close an active attendance session and return finalized attendance summary.
 */
export async function closeSession(
  userId: number,
  sessionId: number
): Promise<{ session: SessionDTO; summary: AttendanceSummary }> {
  const now = new Date();
  const session = await db.attendanceSession.findUnique({
    where: { id: sessionId },
    include: {
      attendances: { select: { status: true } },
    },
  });

  if (!session) {
    throw new DomainError("NOT_FOUND", "Không tìm thấy phiên điểm danh.", 404);
  }
  if (!canManageSession(session, userId)) {
    throw new DomainError("FORBIDDEN", "Bạn không có quyền đóng phiên điểm danh này.", 403);
  }
  if (session.status === SESSION_STATUS.CLOSED) {
    throw new DomainError("SESSION_CLOSED", "Phiên điểm danh này đã được đóng trước đó.", 409, {
      endedAt: session.endedAt?.toISOString() ?? null,
    });
  }

  const updated = await db.attendanceSession.update({
    where: { id: session.id },
    data: {
      status: SESSION_STATUS.CLOSED,
      endedAt: now,
    },
  });

  clearSessionHeartbeats(session.id);

  return {
    session: serializeSession(updated, now),
    summary: summarizeAttendanceRecords(session.attendances),
  };
}
