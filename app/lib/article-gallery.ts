import { parseMarkdownBlocks } from "@/app/lib/content/markdown";

export interface GalleryImage {
  /** Full-resolution source used inside the lightbox. */
  src: string;
  /** Caption shown under the stage and used for accessible labels. */
  alt: string;
  kind: "cover" | "inline";
}

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const ZOOM_STEPS = [1, 2, 3] as const;

/**
 * Collect the cover (index 0, when present) followed by every inline image
 * in reading order. Mirrors what `ArticleRenderer` renders as `local_image`.
 */
export function collectArticleGalleryImages(input: {
  cover?: string;
  coverAlt?: string;
  body: string;
}): GalleryImage[] {
  const images: GalleryImage[] = [];
  if (input.cover) {
    images.push({
      src: input.cover,
      alt: input.coverAlt ?? "",
      kind: "cover",
    });
  }
  for (const block of parseMarkdownBlocks(input.body)) {
    if (block.type === "local_image") {
      images.push({ src: block.src, alt: block.alt, kind: "inline" });
    }
  }
  return images;
}

export function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.round(index), 0), length - 1);
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return ZOOM_MIN;
  return Math.min(Math.max(zoom, ZOOM_MIN), ZOOM_MAX);
}

/** Next preset step (1 → 2 → 3), wrapping back to 1 when `wrap` is true. */
export function nextZoomStep(zoom: number, wrap = false): number {
  const next = ZOOM_STEPS.find((step) => step > zoom + 0.01);
  if (next) return next;
  return wrap ? ZOOM_MIN : ZOOM_MAX;
}

export function prevZoomStep(zoom: number): number {
  const reversed = [...ZOOM_STEPS].reverse();
  return reversed.find((step) => step < zoom - 0.01) ?? ZOOM_MIN;
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Contain-fit a `ratio` (w/h) box inside `stage` minus padding. */
export function fitImage(
  ratio: number,
  stage: Size,
  pad: { top: number; bottom: number; x: number },
): Size {
  const safeRatio = ratio > 0 && Number.isFinite(ratio) ? ratio : 16 / 9;
  const availW = Math.max(stage.width - pad.x * 2, 1);
  const availH = Math.max(stage.height - pad.top - pad.bottom, 1);
  const width = Math.min(availW, availH * safeRatio);
  return { width, height: width / safeRatio };
}

/** Keep the pan inside the bounds where the zoomed image still covers its fit box edges. */
export function clampPan(
  pan: Point,
  zoom: number,
  image: Size,
  stage: Size,
): Point {
  if (zoom <= 1) return { x: 0, y: 0 };
  const maxX = Math.max(0, (image.width * zoom - stage.width) / 2);
  const maxY = Math.max(0, (image.height * zoom - stage.height) / 2);
  return {
    x: Math.min(Math.max(pan.x, -maxX), maxX),
    y: Math.min(Math.max(pan.y, -maxY), maxY),
  };
}

/**
 * Pan that keeps `point` (relative to the stage center) fixed while the zoom
 * changes from `from` to `to`.
 */
export function panAfterZoom(
  pan: Point,
  from: number,
  to: number,
  point: Point,
): Point {
  const ratio = to / from;
  return {
    x: point.x - (point.x - pan.x) * ratio,
    y: point.y - (point.y - pan.y) * ratio,
  };
}

/** Rubber-band resistance used at the first/last slide. */
export function edgeResistance(delta: number, factor = 0.3): number {
  return delta * factor;
}

/** Decide where a horizontal swipe release lands: -1 prev, 0 stay, 1 next. */
export function resolveSwipe(
  dx: number,
  velocityX: number,
  width: number,
): -1 | 0 | 1 {
  const far = Math.abs(dx) > width * 0.2;
  const fast = Math.abs(velocityX) > 0.5 && Math.abs(dx) > 24;
  if (!far && !fast) return 0;
  return dx < 0 ? 1 : -1;
}

export function shouldDismiss(dy: number, velocityY: number): boolean {
  return Math.abs(dy) > 120 || (Math.abs(velocityY) > 0.6 && Math.abs(dy) > 30);
}

/** Cheap optimized thumbnail URL for the filmstrip (animated gifs & private ngopi media stay raw). */
export function galleryThumbSrc(src: string): string {
  if (
    !src.startsWith("/") ||
    src.endsWith(".gif") ||
    src.startsWith("/ngopi/media/")
  ) {
    return src;
  }
  return `/_next/image?url=${encodeURIComponent(src)}&w=256&q=50`;
}

/** Replace `{name}` placeholders in a dictionary label. */
export function formatGalleryLabel(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

export type GalleryKeyAction =
  | "prev"
  | "next"
  | "first"
  | "last"
  | "zoom-in"
  | "zoom-out"
  | "zoom-reset"
  | null;

/** Map a lightbox keyboard event `key` to its gallery action. */
export function resolveGalleryKeyAction(key: string): GalleryKeyAction {
  switch (key) {
    case "ArrowLeft":
      return "prev";
    case "ArrowRight":
      return "next";
    case "Home":
      return "first";
    case "End":
      return "last";
    case "+":
    case "=":
    case "ArrowUp":
      return "zoom-in";
    case "-":
    case "_":
    case "ArrowDown":
      return "zoom-out";
    case "0":
      return "zoom-reset";
    default:
      return null;
  }
}
