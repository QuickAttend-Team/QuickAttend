import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useRealtimeCountdown } from "../src/hooks/useRealtimeCountdown";

const listeners = new Set<(state: string) => void>();
vi.mock("react-native", () => ({
  AppState: {
    addEventListener(event: string, callback: (state: string) => void) {
      expect(event).toBe("change");
      listeners.add(callback);
      return { remove: () => listeners.delete(callback) };
    },
  },
}));

const expire = vi.fn();
let view: ReactTestRenderer;
let display: string;

function Timer({ endsAt }: { endsAt: string }) {
  display = useRealtimeCountdown({ endsAt, onExpire: expire }).formatted;
  return null;
}

function changeState(state: string) {
  act(() => listeners.forEach((notify) => notify(state)));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T10:00:45Z"));
  expire.mockClear();
  act(() => { view = create(<Timer endsAt="2026-12-25T10:10:00Z" />); });
});

afterEach(() => {
  act(() => view.unmount());
  vi.useRealTimers();
  expect(listeners.size).toBe(0);
});

test("#73 accounts for a full minute with no JS ticks, then resumes ticking", () => {
  expect(display).toBe("09:15");
  changeState("background");
  // Jump the clock without firing any intervals, as when Android suspends JS.
  vi.setSystemTime(Date.now() + 60_000);
  changeState("active");
  expect(display).toBe("08:15");
  act(() => { vi.advanceTimersByTime(3000); });
  expect(display).toBe("08:12");
  expect(expire).not.toHaveBeenCalled();
});

test("#73 expires exactly once across repeated foreground notifications and ticks", () => {
  changeState("background");
  vi.setSystemTime(Date.now() + 600_000);
  changeState("active");
  changeState("active");
  act(() => { vi.advanceTimersByTime(2000); });
  expect(display).toBe("00:00");
  expect(expire).toHaveBeenCalledTimes(1);
});

test("#73 uses the updated server deadline after an extension", () => {
  act(() => view.update(<Timer endsAt="2026-12-25T10:15:00Z" />));
  changeState("background");
  vi.setSystemTime(Date.now() + 600_000);
  changeState("active");
  expect(display).toBe("04:15");
  expect(expire).not.toHaveBeenCalled();
});
