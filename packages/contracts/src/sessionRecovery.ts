export interface RecoverableSessionCandidate {
  id: number;
  status: string;
  endsAt?: string | null;
  remainingSeconds?: number | null;
}

/**
 * Checks whether a server-returned host session is still valid to restore after force-stop.
 * Rejects closed sessions, expired sessions, or sessions queued for offline close.
 */
export function isRecoverableHostSession(
  session: RecoverableSessionCandidate | null | undefined,
  pendingCloseSessionId: number | null = null,
  nowMs: number = Date.now()
): boolean {
  if (!session || session.id <= 0) return false;
  if (pendingCloseSessionId !== null && session.id === pendingCloseSessionId) return false;
  if (session.status !== "ACTIVE") return false;

  if (typeof session.remainingSeconds === "number" && session.remainingSeconds <= 0) {
    return false;
  }

  if (session.endsAt) {
    const endsAtMs = Date.parse(session.endsAt);
    if (!Number.isFinite(endsAtMs) || endsAtMs <= nowMs) {
      return false;
    }
  }

  return true;
}

/**
 * Checks whether a locally persisted activeSessionId is safe to reopen when offline.
 */
export function isPersistedSessionStillValid(
  activeSessionId: number | null,
  activeSessionEndsAt: string | null | undefined,
  pendingCloseSessionId: number | null = null,
  nowMs: number = Date.now()
): boolean {
  if (!activeSessionId || !Number.isSafeInteger(activeSessionId) || activeSessionId <= 0) return false;
  if (pendingCloseSessionId !== null && activeSessionId === pendingCloseSessionId) return false;

  if (!activeSessionEndsAt) return false;
  const endsAtMs = Date.parse(activeSessionEndsAt);
  return Number.isFinite(endsAtMs) && endsAtMs > nowMs;
}
