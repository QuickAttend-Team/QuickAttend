import { useState, useEffect, useCallback, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";

export interface UseRealtimeCountdownOptions {
  /** Authoritative ISO timestamp (e.g., `session.endsAt` from server). */
  endsAt?: string | null;
  /** Fallback initial duration in minutes when `endsAt` is not yet loaded. */
  initialMinutes?: number;
  /** Whether the countdown should actively tick. */
  active?: boolean;
  /** Invoked once when remaining time reaches 0. */
  onExpire?: () => void;
}

function parseEndsAtMs(endsAt?: string | null): number | null {
  if (!endsAt) return null;
  const parsed = new Date(endsAt).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function computeRemainingFromTarget(targetMs: number): number {
  return Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
}

/**
 * Wall-clock anchored countdown hook that recalculates remaining time immediately
 * whenever the phone wakes from lock screen or returns from background (Fixes QA Issue #73).
 */
export function useRealtimeCountdown({
  endsAt,
  initialMinutes = 10,
  active = true,
  onExpire,
}: UseRealtimeCountdownOptions) {
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const hasExpiredRef = useRef(false);

  const [targetMs, setTargetMs] = useState<number>(() => {
    const parsed = parseEndsAtMs(endsAt);
    return parsed ?? Date.now() + Math.max(0, initialMinutes) * 60_000;
  });

  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    computeRemainingFromTarget(targetMs)
  );

  // Sync whenever authoritative server `endsAt` changes (e.g. initial load or +5 min extend)
  useEffect(() => {
    const parsed = parseEndsAtMs(endsAt);
    if (parsed !== null) {
      setTargetMs(parsed);
      const remaining = computeRemainingFromTarget(parsed);
      setSecondsLeft(remaining);
      if (remaining > 0) {
        hasExpiredRef.current = false;
      }
    }
  }, [endsAt]);

  const syncRemaining = useCallback(() => {
    const remaining = computeRemainingFromTarget(targetMs);
    setSecondsLeft(remaining);
    if (remaining === 0 && active && !hasExpiredRef.current) {
      hasExpiredRef.current = true;
      onExpireRef.current?.();
    }
  }, [targetMs, active]);

  // Wall-clock interval tick
  useEffect(() => {
    if (!active) return;

    syncRemaining();
    const interval = setInterval(syncRemaining, 1000);
    return () => clearInterval(interval);
  }, [active, syncRemaining]);

  // Immediately resync when returning from screen lock / background (Issue #73)
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === "active") {
        syncRemaining();
      }
    };

    const subscription = AppState.addEventListener("change", handleAppStateChange);
    return () => subscription.remove();
  }, [syncRemaining]);

  const extendByMinutes = useCallback((minutes: number) => {
    setTargetMs((prev) => {
      const base = Math.max(prev, Date.now());
      const next = base + minutes * 60_000;
      hasExpiredRef.current = false;
      setSecondsLeft(computeRemainingFromTarget(next));
      return next;
    });
  }, []);

  const hours = Math.floor(secondsLeft / 3600);
  const minutes = Math.floor((secondsLeft % 3600) / 60);
  const seconds = secondsLeft % 60;
  const formatted =
    hours > 0
      ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  return {
    secondsLeft,
    formatted,
    isExpired: secondsLeft === 0,
    extendByMinutes,
    syncRemaining,
  };
}
