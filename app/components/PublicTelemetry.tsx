"use client";

import { Activity, Suspense, useSyncExternalStore } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { AnalyticsTracker } from "@/app/components/AnalyticsTracker";
import { isTelemetryHostAllowed } from "@/app/lib/preview-host";

const emptySubscribe = () => () => {};

function getClientTelemetryEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return isTelemetryHostAllowed(window.location.hostname);
}

function getServerTelemetryEnabled(): boolean {
  return false;
}

/**
 * Mounts public first-party and Vercel telemetry only on non-preview, non-Studio hosts.
 * Keeps public routes statically prerendered (no server-side headers() read).
 */
export function PublicTelemetry() {
  const enabled = useSyncExternalStore(
    emptySubscribe,
    getClientTelemetryEnabled,
    getServerTelemetryEnabled,
  );

  if (!enabled) return null;

  return (
    <>
      <Suspense fallback={null}>
        <AnalyticsTracker />
      </Suspense>
      <Activity>
        <Analytics
          debug={false}
          beforeSend={(event) =>
            isTelemetryHostAllowed(window.location.hostname) ? event : null
          }
        />
        <SpeedInsights
          debug={false}
          beforeSend={(event) =>
            isTelemetryHostAllowed(window.location.hostname) ? event : null
          }
        />
      </Activity>
    </>
  );
}
