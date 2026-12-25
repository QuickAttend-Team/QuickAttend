import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { track } from "../src/services/monitoring";
import {
  enqueueRealtimeOfflineCheckIn, getRealtimeOfflineQueue, useRealtimeNetworkSync,
} from "../src/hooks/useRealtimeNetworkSync";

let storage: string | null;
let online: (state: { isConnected: boolean }) => void;
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async () => storage,
    setItem: async (_: string, value: string) => { storage = value; },
  },
}));
vi.mock("@react-native-community/netinfo", () => ({
  default: {
    addEventListener: (notify: typeof online) => {
      online = notify;
      return () => {};
    },
  },
}));
vi.mock("../src/services/monitoring", () => ({ track: vi.fn() }));

const request = vi.fn<typeof fetch>();
let view: ReactTestRenderer;
let sync: ReturnType<typeof useRealtimeNetworkSync>["syncNow"];
function Consumer() {
  sync = useRealtimeNetworkSync("test-token").syncNow;
  return null;
}
function queue(sessionId: number) {
  return enqueueRealtimeOfflineCheckIn({
    sessionId, clientTimestamp: new Date().toISOString(), displayTime: "10:00",
    courseTitle: "Test", roomName: "Room", deviceUuid: "device-test",
    latitude: 10, longitude: 106, isMocked: false,
  });
}
beforeEach(async () => {
  storage = null;
  vi.clearAllMocks();
  vi.stubGlobal("fetch", request);
  await act(async () => { view = create(<Consumer />); });
});
afterEach(() => {
  act(() => view.unmount());
  vi.unstubAllGlobals();
});

test("a mixed batch reports each record and keeps only unconfirmed items for retry", async () => {
  for (const id of [1, 2, 3, 4, 5]) await queue(id);
  request.mockImplementation(async () => {
    await queue(6);
    return Response.json({ success: true, data: { results: [
      { sessionId: 1, outcome: "SYNCED" },
      { sessionId: 2, outcome: "ALREADY_CHECKED_IN" },
      { sessionId: 3, outcome: "REJECTED" },
      { sessionId: 4, outcome: "FAILED" },
      // No acknowledgement for session 5. Session 6 arrived after the request.
    ] } });
  });
  await act(async () => {
    expect(await sync()).toEqual({ syncedCount: 2, rejectedCount: 1, failedCount: 2 });
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect((await getRealtimeOfflineQueue()).map(item => [item.sessionId, item.retryCount]))
    .toEqual([[4, 1], [5, 1], [6, 0]]);
  const calls = vi.mocked(track).mock.calls;
  expect(calls).toHaveLength(5);
  expect(calls.filter(([, tags]) => tags?.result === "success")).toHaveLength(2);
  expect(calls.filter(([, tags]) => tags?.result === "failed")).toHaveLength(3);
  for (const [name, tags] of calls) {
    expect(name).toBe("offline_sync");
    expect(tags).toEqual({ mode: "live", result: expect.any(String) });
  }
});

test("concurrent sync triggers send once and a network failure keeps both records", async () => {
  await queue(1);
  await queue(2);
  request.mockRejectedValue(new TypeError("offline"));
  await act(async () => { await Promise.all([sync(), sync()]); });
  expect(request).toHaveBeenCalledTimes(1);
  expect(await getRealtimeOfflineQueue()).toHaveLength(2);
  expect(track).toHaveBeenCalledTimes(2);
  expect(track).toHaveBeenCalledWith("offline_sync", { mode: "live", result: "failed" });
});

test("reconnection sends one queued item only once across two reconnects", async () => {
  await act(async () => online({ isConnected: false }));
  await queue(7);
  request.mockResolvedValue(Response.json({
    success: true, data: { results: [{ sessionId: 7, outcome: "SYNCED" }] },
  }));
  for (const isConnected of [true, false, true]) {
    await act(async () => online({ isConnected }));
  }
  expect(request).toHaveBeenCalledTimes(1);
  expect(await getRealtimeOfflineQueue()).toHaveLength(0);
  expect(track).toHaveBeenCalledTimes(1);
});
