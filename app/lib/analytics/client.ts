"use client";

import { isPreviewClientHostname } from "@/app/lib/preview-host";

import type {
  AnalyticsEventMeta,
  AnalyticsEventName,
  CollectPayload,
} from "./types";
import { extractCampaignSource } from "./validation";

const COLLECT_ENDPOINT = "/api/collect";

interface PrivacyNavigator extends Navigator {
  globalPrivacyControl?: boolean;
  msDoNotTrack?: string;
}

interface PrivacyWindow extends Window {
  doNotTrack?: string;
}

/**
 * Checks browser privacy signals (DNT, Sec-GPC), headless webdriver signal,
 * and Studio host/path exclusions. Uses zero cookies and zero localStorage.
 */
export function isTrackingDisabledByBrowser(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return true;
  }

  const hostname = window.location.hostname.toLowerCase();
  if (hostname.startsWith("studio.") || isPreviewClientHostname(hostname)) {
    return true;
  }

  const pathname = window.location.pathname;
  if (pathname === "/studio" || pathname.startsWith("/studio/")) {
    return true;
  }

  const nav = navigator as PrivacyNavigator;
  const win = window as PrivacyWindow;

  if (
    nav.doNotTrack === "1" ||
    win.doNotTrack === "1" ||
    nav.msDoNotTrack === "1" ||
    nav.globalPrivacyControl === true
  ) {
    return true;
  }

  if (nav.webdriver === true) {
    return true;
  }

  return false;
}

function dispatchCollect(payload: CollectPayload): void {
  if (isTrackingDisabledByBrowser()) return;

  try {
    const serialized = JSON.stringify(payload);

    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([serialized], { type: "application/json" });
      if (navigator.sendBeacon(COLLECT_ENDPOINT, blob)) {
        return;
      }
    }

    void fetch(COLLECT_ENDPOINT, {
      method: "POST",
      body: serialized,
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      credentials: "omit",
    }).catch(() => {
      // Never surface analytics network errors to visitors
    });
  } catch {
    // Non-blocking best-effort telemetry
  }
}

export function trackPageview(pathname?: string): void {
  if (typeof window === "undefined") return;
  const path = pathname ?? window.location.pathname;
  if (!path || path === "/studio" || path.startsWith("/studio/")) return;

  const source = extractCampaignSource(window.location.search);

  dispatchCollect({
    type: "pageview",
    path,
    ...(document.referrer ? { referrer: document.referrer } : {}),
    ...(source ? { source } : {}),
  });
}

export function trackEvent(
  name: AnalyticsEventName,
  meta?: AnalyticsEventMeta,
  pathname?: string,
): void {
  if (typeof window === "undefined") return;
  const path = pathname ?? window.location.pathname;
  if (!path || path === "/studio" || path.startsWith("/studio/")) return;

  const source = extractCampaignSource(window.location.search);

  dispatchCollect({
    type: "event",
    name,
    path,
    ...(document.referrer ? { referrer: document.referrer } : {}),
    ...(source ? { source } : {}),
    ...(meta ? { meta } : {}),
  });
}
