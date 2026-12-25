import * as Sentry from "@sentry/react-native";
import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
import { safeEvent, type Metric, type Dimensions } from "@quickattend/contracts";

function getClient() {
  if (Platform.OS === "android") return isRunningInExpoGo() ? "expo_go_android" : "android";
  if (Platform.OS === "ios") return isRunningInExpoGo() ? "expo_go_ios" : "ios";
  return Platform.OS === "web" ? "web" : "other";
}

// Inspect errors locally. Only fixed labels can leave the device.
function errorKind(values: { value?: string }[]) {
  for (const { value } of values) {
    if (!value) continue;
    if (/\binternalMaybeHideAsync is not a function\b/.test(value)) return "splash_hide_unavailable";
    if (/\binternalPreventAutoHideAsync is not a function\b/.test(value)) return "splash_prevent_unavailable";
  }
  return "other";
}

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
if (dsn) {
  const client = getClient();
  Sentry.init({
    dsn,
    // Native reports bypass the JS privacy filter. Only collect JS errors and explicit events.
    enableNative: false,
    enableAutoSessionTracking: false,
    sendDefaultPii: false,
    maxBreadcrumbs: 0,
    attachStacktrace: false,
    integrations: defaults => defaults.filter(i => i.name !== "Dedupe"),
    beforeSend(event) {
      const clean = safeEvent(event);
      if (!clean) return null;
      const exceptions = event.exception?.values;
      return {
        ...clean,
        tags: {
          ...clean.tags,
          client,
          ...(exceptions ? { error_kind: errorKind(exceptions) } : {}),
        },
      };
    },
  });
  track("app_started");
}

export function track(message: Metric, tags: Dimensions = {}) {
  if (dsn) Sentry.captureEvent({ message, tags });
}
