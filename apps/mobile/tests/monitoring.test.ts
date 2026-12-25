import { afterEach, beforeEach, expect, test, vi } from "vitest";

type Filter = (input: unknown) => { tags: Record<string, string> } | null;
const sdk = vi.hoisted(() => ({
  init: vi.fn<(options: { beforeSend: Filter }) => void>(),
  captureEvent: vi.fn(),
}));
vi.mock("@sentry/react-native", () => sdk);

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("EXPO_PUBLIC_SENTRY_DSN", "https://example@localhost/1");
});
afterEach(() => vi.unstubAllEnvs());

async function start(os: string, expoGo: boolean) {
  vi.doMock("react-native", () => ({ Platform: { OS: os } }));
  vi.doMock("expo", () => ({ isRunningInExpoGo: () => expoGo }));
  await vi.importActual("../src/services/monitoring");
}

test.each([
  ["android", true, "expo_go_android"],
  ["android", false, "android"],
  ["ios", true, "expo_go_ios"],
  ["ios", false, "ios"],
  ["web", false, "web"],
] as const)("startup reports %s (Expo Go %s) without accepting client overrides", async (os, go, client) => {
  await start(os, go);
  const { beforeSend } = sdk.init.mock.calls[0][0];
  expect(sdk.captureEvent).toHaveBeenCalledWith({ message: "app_started", tags: {} });
  const event = beforeSend({ message: "app_started", tags: { client: "secret", error_kind: "secret" } });
  expect(event?.tags).toEqual({ client, metric: "app_started" });
  expect(beforeSend({ message: "secret" })).toBeNull();
});

test.each([
  ["SplashModule.internalMaybeHideAsync is not a function", "splash_hide_unavailable"],
  ["SplashModule.internalPreventAutoHideAsync is not a function", "splash_prevent_unavailable"],
  ["unrelated error", "other"],
])("classifies %s locally and drops raw exception data", async (message, category) => {
  await start("android", true);
  const { beforeSend } = sdk.init.mock.calls[0][0];
  const event = beforeSend({
    exception: { values: [{ value: message + " private@example.edu", stacktrace: { frames: [] } }] },
    user: { id: "secret" }, extra: { latitude: 11, longitude: 106 },
  });
  expect(event?.tags).toEqual({
    metric: "js_error", error_kind: category, client: "expo_go_android",
  });
  expect(JSON.stringify(event)).not.toMatch(/private|example|secret|internalMaybe|internalPrevent|unrelated|latitude|longitude|stacktrace/);
});

test("without DSN the SDK stays disabled", async () => {
  vi.stubEnv("EXPO_PUBLIC_SENTRY_DSN", "");
  await start("android", false);
  expect(sdk.init).not.toHaveBeenCalled();
  expect(sdk.captureEvent).not.toHaveBeenCalled();
});
