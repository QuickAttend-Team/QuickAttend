import { useState, useEffect, useCallback, useRef } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { attendanceApi, type CheckInRequestDTO } from "../services/realtimeApi";
import { track } from "../services/monitoring";

export interface RealtimeOfflineRecord {
  id: string;
  sessionId: number;
  courseTitle: string;
  roomName: string;
  deviceUuid: string;
  latitude: number;
  longitude: number;
  isMocked: boolean;
  accuracy?: number;
  clientTimestamp: string;
  displayTime: string;
  retryCount: number;
}

const REALTIME_OFFLINE_STORAGE_KEY = "@quickattend:realtime_offline_queue_v1";

function reportSyncResults(succeeded: number, failed: number) {
  // The mobile metric counts records. HTTP telemetry separately counts batches.
  for (let i = 0; i < succeeded + failed; i++) {
    track("offline_sync", { mode: "live", result: i < succeeded ? "success" : "failed" });
  }
}

async function readQueue(strict = false): Promise<RealtimeOfflineRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(REALTIME_OFFLINE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Invalid offline queue");
    return parsed as RealtimeOfflineRecord[];
  } catch (error) {
    if (strict) throw error;
    return [];
  }
}

async function writeQueue(items: RealtimeOfflineRecord[]): Promise<void> {
  await AsyncStorage.setItem(REALTIME_OFFLINE_STORAGE_KEY, JSON.stringify(items));
}

export async function enqueueRealtimeOfflineCheckIn(
  record: Omit<RealtimeOfflineRecord, "id" | "retryCount">
): Promise<RealtimeOfflineRecord> {
  const existing = await readQueue(true);
  // Deduplicate by sessionId so repeated taps while offline don't duplicate entries
  const filtered = existing.filter((item) => item.sessionId !== record.sessionId);
  const nextItem: RealtimeOfflineRecord = {
    ...record,
    id: `rt-offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    retryCount: 0,
  };
  await writeQueue([...filtered, nextItem]);
  return nextItem;
}

export async function getRealtimeOfflineQueue(): Promise<RealtimeOfflineRecord[]> {
  return readQueue();
}

export interface RealtimeNetworkSyncState {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncMessage: string | null;
  syncNow: () => Promise<{ syncedCount: number; failedCount: number; rejectedCount: number }>;
  refreshPendingCount: () => Promise<number>;
}

/**
 * Monitors live network connectivity and syncs pending check-in records directly
 * against `POST /api/v1/attendance/sync-offline` when connectivity is restored.
 * Records are removed ONLY after server acknowledgement (`SYNCED`, `ALREADY_CHECKED_IN`, or terminal `REJECTED`).
 */
export function useRealtimeNetworkSync(
  token: string | null,
  onSyncComplete?: (summary: {
    syncedCount: number;
    rejectedCount: number;
    failedCount: number;
  }) => void
): RealtimeNetworkSyncState {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);

  const tokenRef = useRef(token);
  tokenRef.current = token;

  const onSyncCompleteRef = useRef(onSyncComplete);
  onSyncCompleteRef.current = onSyncComplete;

  const isSyncingRef = useRef(false);

  const refreshPendingCount = useCallback(async () => {
    const queue = await readQueue();
    setPendingCount(queue.length);
    return queue.length;
  }, []);

  const syncNow = useCallback(async () => {
    const activeToken = tokenRef.current;
    const queue = await readQueue();
    // Manual and automatic sync can await the same queue read.
    if (isSyncingRef.current || activeToken !== tokenRef.current) {
      return { syncedCount: 0, failedCount: 0, rejectedCount: 0 };
    }
    if (!activeToken || queue.length === 0) {
      setPendingCount(queue.length);
      return { syncedCount: 0, failedCount: 0, rejectedCount: 0 };
    }

    isSyncingRef.current = true;
    setIsSyncing(true);

    const summary = { syncedCount: 0, rejectedCount: 0, failedCount: 0 };
    try {
      const payloadRecords: CheckInRequestDTO[] = queue.map((item) => ({
        sessionId: item.sessionId,
        deviceUuid: item.deviceUuid,
        latitude: item.latitude,
        longitude: item.longitude,
        isMocked: item.isMocked,
        accuracy: item.accuracy,
        isOfflineSync: true,
        clientTimestamp: item.clientTimestamp,
      }));

      const batchResult = await attendanceApi.syncOffline(activeToken, payloadRecords);

      // The API acknowledges records in request order. Never discard an unacknowledged item.
      const retryIds = new Set<string>();
      const sentIds = new Set(queue.map(item => item.id));
      for (const [idx, item] of queue.entries()) {
        const result = batchResult.results[idx];
        const outcome = result?.sessionId === item.sessionId ? result.outcome : "FAILED";
        if (outcome === "SYNCED" || outcome === "ALREADY_CHECKED_IN") {
          summary.syncedCount++;
        } else if (outcome === "REJECTED") {
          summary.rejectedCount++;
        } else {
          retryIds.add(item.id);
          summary.failedCount++;
        }
      }

      // Preserve new check-ins queued while the request was in flight.
      const remaining = (await readQueue(true))
        .filter(item => !sentIds.has(item.id) || retryIds.has(item.id))
        .map(item => retryIds.has(item.id) ? { ...item, retryCount: item.retryCount + 1 } : item);
      await writeQueue(remaining);
      setPendingCount(remaining.length);
    } catch {
      reportSyncResults(0, queue.length);
      return { syncedCount: 0, failedCount: queue.length, rejectedCount: 0 };
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }

    reportSyncResults(summary.syncedCount, summary.rejectedCount + summary.failedCount);
    if (summary.syncedCount > 0) {
      setLastSyncMessage(`Đã đồng bộ ${summary.syncedCount} bản ghi lên máy chủ.`);
    } else if (summary.rejectedCount > 0) {
      setLastSyncMessage(`${summary.rejectedCount} bản ghi ngoại tuyến bị từ chối kiểm duyệt.`);
    }
    if (summary.syncedCount > 0 || summary.rejectedCount > 0) {
      onSyncCompleteRef.current?.(summary);
    }
    return summary;
  }, []);

  useEffect(() => {
    refreshPendingCount();

    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);
    });

    return () => unsubscribe();
  }, [refreshPendingCount]);

  // Retry on login or reconnect, not on every count change after a partial response.
  useEffect(() => {
    if (token && isOnline) void syncNow();
  }, [token, isOnline, syncNow]);

  return {
    isOnline,
    pendingCount,
    isSyncing,
    lastSyncMessage,
    syncNow,
    refreshPendingCount,
  };
}
