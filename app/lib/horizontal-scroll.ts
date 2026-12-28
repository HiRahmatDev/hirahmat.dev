export const HORIZONTAL_SCROLL_EDGE_THRESHOLD = 4;
export const HORIZONTAL_SCROLL_FADE_RAMP_PX = 48;

export interface HorizontalScrollMetrics {
  scrollLeft: number;
  clientWidth: number;
  scrollWidth: number;
}

export interface HorizontalScrollBounds {
  canScrollLeft: boolean;
  canScrollRight: boolean;
}

export interface HorizontalScrollProgress extends HorizontalScrollBounds {
  leftProgress: number;
  rightProgress: number;
}

/**
 * Compute boolean scroll bounds (for arrow visibility) alongside progressive
 * `0..1` edge-fade intensities ramped over `rampPx` pixels.
 * Returns all false / 0 when the content does not overflow past `threshold`.
 */
export function computeHorizontalScrollProgress(
  metrics: HorizontalScrollMetrics,
  rampPx = HORIZONTAL_SCROLL_FADE_RAMP_PX,
  threshold = HORIZONTAL_SCROLL_EDGE_THRESHOLD,
): HorizontalScrollProgress {
  const { scrollLeft, clientWidth, scrollWidth } = metrics;
  if (
    !Number.isFinite(scrollLeft) ||
    !Number.isFinite(clientWidth) ||
    !Number.isFinite(scrollWidth) ||
    clientWidth <= 0 ||
    scrollWidth <= 0
  ) {
    return {
      canScrollLeft: false,
      canScrollRight: false,
      leftProgress: 0,
      rightProgress: 0,
    };
  }

  const safeThreshold =
    Number.isFinite(threshold) && threshold >= 0
      ? threshold
      : HORIZONTAL_SCROLL_EDGE_THRESHOLD;
  const safeRamp =
    Number.isFinite(rampPx) && rampPx > 0
      ? rampPx
      : HORIZONTAL_SCROLL_FADE_RAMP_PX;
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  if (maxScroll <= safeThreshold) {
    return {
      canScrollLeft: false,
      canScrollRight: false,
      leftProgress: 0,
      rightProgress: 0,
    };
  }

  const clampedLeft = Math.min(Math.max(scrollLeft, 0), maxScroll);
  const remainingRight = maxScroll - clampedLeft;
  const leftProgress = Math.min(Math.max(clampedLeft / safeRamp, 0), 1);
  const rightProgress = Math.min(Math.max(remainingRight / safeRamp, 0), 1);

  return {
    canScrollLeft: clampedLeft > safeThreshold,
    canScrollRight: remainingRight > safeThreshold,
    leftProgress,
    rightProgress,
  };
}

/**
 * Determine whether a horizontal scroll track can scroll further left or right.
 * Returns both `false` when the content does not overflow past `threshold`.
 */
export function computeHorizontalScrollBounds(
  metrics: HorizontalScrollMetrics,
  threshold = HORIZONTAL_SCROLL_EDGE_THRESHOLD,
): HorizontalScrollBounds {
  const { canScrollLeft, canScrollRight } = computeHorizontalScrollProgress(
    metrics,
    HORIZONTAL_SCROLL_FADE_RAMP_PX,
    threshold,
  );
  return { canScrollLeft, canScrollRight };
}

export function getScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return "auto";
  }
  return "smooth";
}
