"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import {
  isTrackingDisabledByBrowser,
  trackEvent,
  trackPageview,
} from "@/app/lib/analytics/client";
import { stripLocalePrefix } from "@/app/lib/i18n/config";

const ARTICLE_READ_MIN_ENGAGED_SEC = 15;
const ARTICLE_READ_MIN_SCROLL_DEPTH = 60;

export function extractArticleSlug(pathname: string): string | null {
  const { pathname: normalized } = stripLocalePrefix(pathname);
  if (!normalized.startsWith("/articles/")) return null;
  const rest = normalized.slice("/articles/".length);
  if (!rest || rest.includes("/")) return null;
  return rest;
}

/**
 * Tiny non-blocking first-party analytics tracker for public & /lab routes.
 * Never mounted on Studio routes; uses zero cookies and zero localStorage.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const lastTrackedPathRef = useRef<string | null>(null);
  const lastTrackedAtRef = useRef<number>(0);

  // 1. Pageview tracking on initial load and App Router client transitions
  useEffect(() => {
    if (!pathname || pathname === "/studio" || pathname.startsWith("/studio/")) {
      return;
    }

    // Deduplicate immediate StrictMode double-effects for the exact same route
    const now = Date.now();
    if (
      lastTrackedPathRef.current === pathname &&
      now - lastTrackedAtRef.current < 1_000
    ) {
      return;
    }
    lastTrackedPathRef.current = pathname;
    lastTrackedAtRef.current = now;

    trackPageview(pathname);
  }, [pathname]);

  // 2. Delegated outbound, WhatsApp, and LinkedIn link tracking
  useEffect(() => {
    if (isTrackingDisabledByBrowser()) return;

    function handleClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.dataset.analyticsHandled === "true") return;

      const rawHref = anchor.getAttribute("href") || "";
      if (!rawHref) return;

      if (rawHref.startsWith("/api/contact/whatsapp")) {
        trackEvent("whatsapp_click", { location: "link" });
        return;
      }

      if (!rawHref.startsWith("http://") && !rawHref.startsWith("https://")) {
        return;
      }

      let parsed: URL;
      try {
        parsed = new URL(rawHref);
      } catch {
        return;
      }

      const currentHost = window.location.hostname.toLowerCase();
      const targetHost = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (!targetHost || targetHost === currentHost) return;

      if (targetHost === "linkedin.com" || targetHost.endsWith(".linkedin.com")) {
        trackEvent("linkedin_click", { target: targetHost });
        return;
      }

      if (targetHost === "wa.me" || targetHost === "api.whatsapp.com") {
        trackEvent("whatsapp_click", { target: targetHost });
        return;
      }

      trackEvent("outbound_click", { target: targetHost });
    }

    document.addEventListener("click", handleClick, { passive: true });
    return () => {
      document.removeEventListener("click", handleClick);
    };
  }, []);

  // 3. Engaged article_read tracking on /articles/[slug]
  useEffect(() => {
    const slug = extractArticleSlug(pathname || "");
    if (!slug || isTrackingDisabledByBrowser()) return;

    let fired = false;
    let maxDepth = 0;
    let engagedMs = 0;
    let visibleSince =
      document.visibilityState === "visible" ? Date.now() : null;

    const flushVisibleTime = () => {
      if (visibleSince !== null) {
        engagedMs += Date.now() - visibleSince;
        visibleSince = document.visibilityState === "visible" ? Date.now() : null;
      }
    };

    const computeScrollDepth = (): number => {
      const articleEl = document.querySelector("article");
      if (articleEl) {
        const rect = articleEl.getBoundingClientRect();
        const total = Math.max(1, articleEl.scrollHeight);
        const viewed = Math.min(total, Math.max(0, window.innerHeight - rect.top));
        return Math.min(100, Math.round((viewed / total) * 100));
      }
      const docHeight = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      return Math.min(100, Math.round((window.scrollY / docHeight) * 100));
    };

    const maybeEmitRead = () => {
      if (fired) return;
      flushVisibleTime();
      const depth = computeScrollDepth();
      if (depth > maxDepth) maxDepth = depth;
      const engagedSec = Math.floor(engagedMs / 1000);

      if (
        maxDepth >= ARTICLE_READ_MIN_SCROLL_DEPTH &&
        engagedSec >= ARTICLE_READ_MIN_ENGAGED_SEC
      ) {
        fired = true;
        trackEvent(
          "article_read",
          {
            slug,
            depth: maxDepth,
            engagedSec: Math.min(3600, engagedSec),
          },
          pathname,
        );
      }
    };

    const handleScroll = () => {
      const depth = computeScrollDepth();
      if (depth > maxDepth) maxDepth = depth;
      maybeEmitRead();
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        visibleSince = Date.now();
      } else {
        flushVisibleTime();
        visibleSince = null;
      }
    };

    const timerId = window.setInterval(maybeEmitRead, 5_000);
    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(timerId);
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [pathname]);

  return null;
}
