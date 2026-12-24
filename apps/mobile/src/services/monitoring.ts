import * as Sentry from "@sentry/react-native";
import { safeEvent, type Metric, type Dimensions } from "@quickattend/contracts";

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
if (dsn) {
  Sentry.init({
    dsn,
    // Native reports bypass the JS privacy filter. Only collect JS errors and explicit events.
    enableNative: false,
    enableAutoSessionTracking: false,
    sendDefaultPii: false,
    maxBreadcrumbs: 0,
    attachStacktrace: false,
    integrations: defaults => defaults.filter(i => i.name !== "Dedupe"),
    beforeSend: safeEvent,
  });
  track("app_started");
}

export function track(message: Metric, tags: Dimensions = {}) {
  if (dsn) Sentry.captureEvent({ message, tags });
}
