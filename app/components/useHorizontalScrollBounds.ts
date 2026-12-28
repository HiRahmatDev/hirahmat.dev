"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

import {
  computeHorizontalScrollProgress,
  HORIZONTAL_SCROLL_EDGE_THRESHOLD,
  HORIZONTAL_SCROLL_FADE_RAMP_PX,
  type HorizontalScrollBounds,
} from "@/app/lib/horizontal-scroll";

const INITIAL_BOUNDS: HorizontalScrollBounds = {
  canScrollLeft: false,
  canScrollRight: false,
};

type ScrollTarget = RefObject<HTMLElement | null> | HTMLElement | null;

interface UseHorizontalScrollBoundsOptions {
  threshold?: number;
  rampPx?: number;
  /** Re-measure whenever layout-affecting inputs (item count, active index, viewport) change. */
  recalcKey?: string | number;
}

function resolveTarget(target: ScrollTarget): HTMLElement | null {
  if (!target) return null;
  return "current" in target ? target.current : target;
}

function formatFadeProgress(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

export function useHorizontalScrollBounds(
  target: ScrollTarget,
  options: UseHorizontalScrollBoundsOptions = {},
) {
  const {
    threshold = HORIZONTAL_SCROLL_EDGE_THRESHOLD,
    rampPx = HORIZONTAL_SCROLL_FADE_RAMP_PX,
    recalcKey,
  } = options;
  const [bounds, setBounds] = useState<HorizontalScrollBounds>(INITIAL_BOUNDS);

  const updateScrollBounds = useCallback(() => {
    const el = resolveTarget(target);
    if (!el) return;
    const next = computeHorizontalScrollProgress(
      {
        scrollLeft: el.scrollLeft,
        clientWidth: el.clientWidth,
        scrollWidth: el.scrollWidth,
      },
      rampPx,
      threshold,
    );

    const leftStr = formatFadeProgress(next.leftProgress);
    const rightStr = formatFadeProgress(next.rightProgress);
    if (el.style.getPropertyValue("--scroll-fade-left") !== leftStr) {
      el.style.setProperty("--scroll-fade-left", leftStr);
    }
    if (el.style.getPropertyValue("--scroll-fade-right") !== rightStr) {
      el.style.setProperty("--scroll-fade-right", rightStr);
    }

    setBounds((prev) =>
      prev.canScrollLeft === next.canScrollLeft &&
      prev.canScrollRight === next.canScrollRight
        ? prev
        : {
            canScrollLeft: next.canScrollLeft,
            canScrollRight: next.canScrollRight,
          },
    );
  }, [target, rampPx, threshold]);

  useEffect(() => {
    const el = resolveTarget(target);
    if (!el) return;

    const rafId = window.requestAnimationFrame(updateScrollBounds);
    const onScrollEnd = () => updateScrollBounds();
    el.addEventListener("scrollend", onScrollEnd, { passive: true });

    if (typeof ResizeObserver === "undefined") {
      return () => {
        window.cancelAnimationFrame(rafId);
        el.removeEventListener("scrollend", onScrollEnd);
      };
    }

    const observer = new ResizeObserver(updateScrollBounds);
    observer.observe(el);
    if (el.firstElementChild) {
      observer.observe(el.firstElementChild);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener("scrollend", onScrollEnd);
      observer.disconnect();
    };
  }, [target, updateScrollBounds, recalcKey]);

  return {
    canScrollLeft: bounds.canScrollLeft,
    canScrollRight: bounds.canScrollRight,
    updateScrollBounds,
  };
}
