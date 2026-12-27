import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import HomeScreen from "../app/index";
import { useSessionStore } from "../src/stores/sessionStore";
import { savePendingCloseSessionId } from "../src/services/pendingSessionClose";

const router = { replace: vi.fn() };
const secure = new Map<string, string>();
const local = new Map<string, string>();
vi.mock("expo-router", () => ({ useRouter: () => router }));
vi.mock("react-native", () => ({
  Platform: { OS: "android" }, StyleSheet: { create: (styles: unknown) => styles },
  View: "View", Text: "Text", ScrollView: "ScrollView",
  TouchableOpacity: "TouchableOpacity", ActivityIndicator: "ActivityIndicator",
}));
vi.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons", MaterialCommunityIcons: "MaterialCommunityIcons",
}));
vi.mock("react-native-safe-area-context", () => ({
  SafeAreaView: "SafeAreaView",
}));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => secure.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => secure.set(key, value),
  deleteItemAsync: async (key: string) => secure.delete(key),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => local.get(key) ?? null,
    setItem: async (key: string, value: string) => local.set(key, value),
    removeItem: async (key: string) => local.delete(key),
  },
}));

const host = {
  userId: 1, fullName: "Test Host", email: "host@example.edu", phone: null,
  role: "ROLE_HOST" as const, roles: [], device: null, createdAt: "2026-12-25T10:00:00Z",
};
const active = {
  id: 42, status: "ACTIVE", sessionCode: "123456", title: "QA", roomName: "Room",
  endsAt: "2026-12-25T10:10:00Z", remainingSeconds: 537, durationMinutes: 10,
};
const request = vi.fn<typeof fetch>();
const reply = (data: unknown, status = 200) =>
  Response.json({ success: status === 200, data }, { status });
let view: ReactTestRenderer;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-25T10:00:03Z"));
  vi.stubGlobal("fetch", request);
  request.mockReset();
  router.replace.mockReset();
  await useSessionStore.getState().setAuthSession("test-token", host);
  useSessionStore.getState().setActiveSession(active.id, active.endsAt);
});

async function restart() {
  // Keep only the two persisted stores. Exercise real API parsing, hydration and routing.
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  vi.setSystemTime(Date.now() + 60_000);
  await act(async () => { view = create(<HomeScreen />); });
  expect(router.replace).toHaveBeenCalledTimes(1);
}

afterEach(() => {
  act(() => view?.unmount());
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  secure.clear();
  local.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("#74 restores the server session after a cold start without creating a second one", async () => {
  request.mockResolvedValueOnce(reply(host)).mockResolvedValueOnce(reply({ activeSession: active }));
  await restart();
  expect(request.mock.calls.map(([url, options]) => [new URL(String(url)).pathname, options?.method ?? "GET"]))
    .toEqual([["/api/v1/auth/me", "GET"], ["/api/v1/sessions/active", "GET"]]);
  expect(router.replace).toHaveBeenCalledWith({
    pathname: "/(host)/session",
    params: expect.objectContaining({ sessionId: "42", endsAt: active.endsAt, sessionCode: active.sessionCode }),
  });
  expect(useSessionStore.getState().activeSessionId).toBe(42);
});

test.each([null, { ...active, status: "CLOSED" }, { ...active, remainingSeconds: 0 }])(
  "#74 discards persisted data when server session is absent, closed or expired (%#)",
  async (activeSession) => {
    request.mockResolvedValueOnce(reply(host)).mockResolvedValueOnce(reply({ activeSession }));
    await restart();
    expect(router.replace).toHaveBeenCalledWith("/(host)");
    expect(useSessionStore.getState().activeSessionId).toBeNull();
  }
);

test.each([401, 403])("#74 clears an invalid login on HTTP %i during session lookup", async (status) => {
  request.mockResolvedValueOnce(reply(host)).mockResolvedValueOnce(reply(null, status));
  await restart();
  expect(router.replace).toHaveBeenCalledWith({
    pathname: "/(auth)/login", params: { reason: "session_expired" },
  });
  expect(secure.size).toBe(0);
  expect(useSessionStore.getState().token).toBeNull();
});

test("#74 falls back to a known unexpired deadline while offline", async () => {
  request.mockRejectedValue(new TypeError("offline"));
  await restart();
  expect(router.replace).toHaveBeenCalledWith({
    pathname: "/(host)/session", params: { sessionId: "42", endsAt: active.endsAt },
  });
});

test("#74 does not reopen a pending offline close", async () => {
  await savePendingCloseSessionId(active.id);
  request.mockRejectedValue(new TypeError("offline"));
  await restart();
  expect(router.replace).toHaveBeenCalledWith("/(host)");
});

test("#74 clears an expired login before requesting host data", async () => {
  local.set("quickattend_auth_token_v1", "stale-fallback");
  request.mockResolvedValueOnce(reply(null, 401));
  await restart();
  expect(request).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith({
    pathname: "/(auth)/login", params: { reason: "session_expired" },
  });
  expect(secure.size).toBe(0);
  expect(local.has("quickattend_auth_token_v1")).toBe(false);
});

test("#74 never borrows another session's deadline when switching IDs", async () => {
  useSessionStore.getState().setActiveSession(43);
  request.mockRejectedValue(new TypeError("offline"));
  await restart();
  expect(router.replace).toHaveBeenCalledWith("/(host)");
});

test("#74 cannot infer a valid offline session without a deadline", async () => {
  useSessionStore.getState().setActiveSession(active.id, null);
  request.mockRejectedValue(new TypeError("offline"));
  await restart();
  expect(router.replace).toHaveBeenCalledWith("/(host)");
});
