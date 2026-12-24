import crypto from "node:crypto";
import { ATTENDANCE_STATUS } from "@quickattend/contracts";

export interface AttendanceSummary {
  totalRecords: number;
  validCount: number;
  flaggedCount: number;
  rejectedCount: number;
}

/**
 * Generates a cryptographically random 6-digit numeric session code (e.g., "892401").
 */
export function generateSessionCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Computes the scheduled expiration timestamp of a session from `startedAt` + `durationMinutes`.
 */
export function computeSessionEndsAt(startedAt: Date, durationMinutes: number): Date {
  return new Date(startedAt.getTime() + durationMinutes * 60_000);
}

/**
 * Checks whether an ACTIVE session has passed its scheduled expiration time.
 */
export function isSessionExpired(
  startedAt: Date,
  durationMinutes: number,
  now: Date = new Date()
): boolean {
  return now.getTime() >= computeSessionEndsAt(startedAt, durationMinutes).getTime();
}

/**
 * Computes remaining whole seconds until scheduled session end (clamped at 0).
 */
export function computeRemainingSeconds(
  startedAt: Date,
  durationMinutes: number,
  now: Date = new Date()
): number {
  const diffMs = computeSessionEndsAt(startedAt, durationMinutes).getTime() - now.getTime();
  return Math.max(0, Math.floor(diffMs / 1000));
}

/**
 * Verifies whether `userId` is allowed to manage a session (original host or delegated active host).
 */
export function canManageSession(
  session: { hostId: number; activeHostId: number },
  userId: number
): boolean {
  return session.hostId === userId || session.activeHostId === userId;
}

/**
 * Aggregates attendance records into status counts for real-time Host monitoring (US06).
 */
export function summarizeAttendanceRecords(
  records: ReadonlyArray<{ status: string }>
): AttendanceSummary {
  let validCount = 0;
  let flaggedCount = 0;
  let rejectedCount = 0;

  for (const record of records) {
    if (record.status === ATTENDANCE_STATUS.VALID) {
      validCount += 1;
    } else if (record.status === ATTENDANCE_STATUS.FLAGGED) {
      flaggedCount += 1;
    } else if (record.status === ATTENDANCE_STATUS.REJECTED) {
      rejectedCount += 1;
    }
  }

  return {
    totalRecords: records.length,
    validCount,
    flaggedCount,
    rejectedCount,
  };
}
