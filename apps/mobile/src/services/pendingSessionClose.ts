import AsyncStorage from "@react-native-async-storage/async-storage";
import { sessionsApi } from "./realtimeApi";

const PENDING_CLOSE_SESSION_KEY = "@quickattend:pending_close_session_id_v1";

export async function savePendingCloseSessionId(sessionId: number): Promise<void> {
  await AsyncStorage.setItem(PENDING_CLOSE_SESSION_KEY, String(sessionId));
}

export async function getPendingCloseSessionId(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_CLOSE_SESSION_KEY);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export async function clearPendingCloseSessionId(): Promise<void> {
  await AsyncStorage.removeItem(PENDING_CLOSE_SESSION_KEY);
}

/**
 * Retries closing a session that failed to close due to network loss.
 * Returns true if a pending session was successfully closed on the server.
 */
export async function flushPendingCloseSession(token: string | null): Promise<boolean> {
  if (!token) return false;
  const pendingId = await getPendingCloseSessionId();
  if (!pendingId) return false;

  try {
    await sessionsApi.close(token, pendingId);
    await clearPendingCloseSessionId();
    return true;
  } catch {
    return false;
  }
}
