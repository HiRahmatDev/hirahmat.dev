"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { useHorizontalScrollBounds } from "@/app/components/useHorizontalScrollBounds";
import {
  type GalleryImage,
  type Point,
  clampIndex,
  clampPan,
  clampZoom,
  edgeResistance,
  fitImage,
  formatGalleryLabel,
  galleryThumbSrc,
  nextZoomStep,
  panAfterZoom,
  prevZoomStep,
  resolveGalleryKeyAction,
  resolveSwipe,
  shouldDismiss,
} from "@/app/lib/article-gallery";

import type { GalleryLabels } from "./ArticleGallery";
import "./gallery-lightbox.css";

const SILKY = "cubic-bezier(0.5, 0.5, 0, 1)";
const FRAME_RADIUS = 12;
const TAP_MS = 300;
const TAP_SLOP = 8;

interface View {
  zoom: number;
  x: number;
  y: number;
}

const RESET_VIEW: View = { zoom: 1, x: 0, y: 0 };

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function sourceImage(el: HTMLElement | null): HTMLImageElement | null {
  if (!el) return null;
  return el.querySelector("img") ?? null;
}

function mostlyVisible(rect: DOMRect): boolean {
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const w = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
  const h = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
  return w * h >= rect.width * rect.height * 0.5;
}

export function GalleryLightbox({
  items,
  labels,
  initialIndex,
  getSource,
  onExited,
}: {
  items: GalleryImage[];
  labels: GalleryLabels;
  initialIndex: number;
  getSource: (index: number) => HTMLElement | null;
  onExited: () => void;
}) {
  const multi = items.length > 1;
  const [dialogOpen, setDialogOpen] = useState(true);
  const [index, setIndex] = useState(() => clampIndex(initialIndex, items.length));
  const [view, setView] = useState<View>(RESET_VIEW);
  const [viewAnimated, setViewAnimated] = useState(false);
  const [stage, setStage] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const [loaded, setLoaded] = useState<Record<number, boolean>>({});
  const [reduced, setReduced] = useState(() => prefersReducedMotion());
  const [frameEl, setFrameEl] = useState<HTMLDivElement | null>(null);
  const [railEl, setRailEl] = useState<HTMLDivElement | null>(null);

  const popupRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const setRailNode = useCallback((el: HTMLDivElement | null) => {
    railRef.current = el;
    setRailEl(el);
  }, []);
  const {
    canScrollLeft: canScrollRailLeft,
    canScrollRight: canScrollRailRight,
    updateScrollBounds: updateRailScrollBounds,
  } = useHorizontalScrollBounds(railEl, {
    recalcKey: `${items.length}-${index}-${stage.width}`,
  });
  const thumbRefs = useRef(new Map<number, HTMLButtonElement>());
  const frameElRef = useRef<HTMLDivElement | null>(null);
  const openedRef = useRef(false);
  const closingRef = useRef(false);

  const indexRef = useRef(index);
  const viewRef = useRef(view);
  useLayoutEffect(() => {
    indexRef.current = index;
    viewRef.current = view;
  });

  const slideDur = reduced ? 0 : 300;

  // Track reduced-motion changes and viewport size.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => setReduced(mq.matches);
    const onResize = () =>
      setStage({ width: window.innerWidth, height: window.innerHeight });
    mq.addEventListener("change", onMq);
    window.addEventListener("resize", onResize);
    return () => {
      mq.removeEventListener("change", onMq);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Remember the cached thumbnail of each source so the stage has something to
  // show while the full-resolution file streams in.
  const thumbFor = (i: number): string => {
    return sourceImage(getSource(i))?.currentSrc || "";
  };

  const ratioFor = (i: number): number => {
    if (ratios[i]) return ratios[i];
    const img = sourceImage(getSource(i));
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      return img.naturalWidth / img.naturalHeight;
    }
    return 16 / 9;
  };

  const pad = {
    top: 72,
    bottom: multi ? 168 : 100,
    x: stage.width >= 768 ? 80 : 12,
  };

  // Hide the in-article source while its slide is on stage (restored on change/unmount).
  useLayoutEffect(() => {
    const img = sourceImage(getSource(index));
    if (!img) return;
    img.style.visibility = "hidden";
    return () => {
      img.style.visibility = "";
    };
  }, [index, getSource]);

  // Shared-element open morph.
  useLayoutEffect(() => {
    if (!frameEl || openedRef.current) return;
    openedRef.current = true;
    const src = sourceImage(getSource(indexRef.current));
    const backdrop = backdropRef.current;
    const popup = popupRef.current;
    const reducedNow = prefersReducedMotion();

    backdrop?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: reducedNow ? 150 : 260,
      easing: "ease-out",
      fill: "backwards",
    });
    popup
      ?.querySelectorAll("[data-chrome]")
      .forEach((el) =>
        el.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: reducedNow ? 150 : 180,
          delay: reducedNow ? 0 : 180,
          easing: "ease-out",
          fill: "backwards",
        }),
      );

    if (reducedNow || !src) {
      frameEl.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 150,
        easing: "ease-out",
      });
      return;
    }
    const from = src.getBoundingClientRect();
    const to = frameEl.getBoundingClientRect();
    if (!to.width || !from.width) return;
    const scale = from.width / to.width;
    const radius =
      parseFloat(getComputedStyle(src).borderTopLeftRadius) || FRAME_RADIUS;
    frameEl.animate(
      [
        {
          transformOrigin: "0 0",
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`,
          borderRadius: `${radius / scale}px`,
        },
        {
          transformOrigin: "0 0",
          transform: "translate(0px, 0px) scale(1)",
          borderRadius: `${FRAME_RADIUS}px`,
        },
      ],
      { duration: 300, easing: SILKY, fill: "backwards" },
    );
  }, [frameEl, getSource]);

  const frameRef = useCallback((el: HTMLDivElement | null) => {
    frameElRef.current = el;
    setFrameEl(el);
  }, []);

  const finish = useCallback(() => {
    setDialogOpen(false);
    onExited();
  }, [onExited]);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    const frame = frameElRef.current;
    const popup = popupRef.current;
    const backdrop = backdropRef.current;
    const reducedNow = prefersReducedMotion();
    const src = sourceImage(getSource(indexRef.current));

    const startOpacity = backdrop
      ? Number(getComputedStyle(backdrop).opacity) || 1
      : 1;
    backdrop?.animate([{ opacity: startOpacity }, { opacity: 0 }], {
      duration: reducedNow ? 150 : 220,
      easing: "ease-out",
      fill: "forwards",
    });
    popup?.querySelectorAll("[data-chrome]").forEach((el) => {
      el.animate([{ opacity: Number(getComputedStyle(el).opacity) || 1 }, { opacity: 0 }], {
        duration: 120,
        easing: "ease-out",
        fill: "forwards",
      });
    });

    if (!frame) {
      finish();
      return;
    }

    const srcRect = src?.getBoundingClientRect();
    const canMorph =
      !reducedNow &&
      src &&
      srcRect &&
      srcRect.width > 0 &&
      mostlyVisible(srcRect) &&
      viewRef.current.zoom <= 1.01;

    let anim: Animation;
    if (canMorph && srcRect && src) {
      const cur = frame.getBoundingClientRect();
      const scale = srcRect.width / cur.width;
      const radius =
        parseFloat(getComputedStyle(src).borderTopLeftRadius) || FRAME_RADIUS;
      anim = frame.animate(
        [
          {
            transformOrigin: "0 0",
            transform: "translate(0px, 0px) scale(1)",
            borderRadius: `${FRAME_RADIUS}px`,
          },
          {
            transformOrigin: "0 0",
            transform: `translate(${srcRect.left - cur.left}px, ${srcRect.top - cur.top}px) scale(${scale})`,
            borderRadius: `${radius / scale}px`,
          },
        ],
        { duration: 240, easing: SILKY, fill: "forwards" },
      );
    } else if (reducedNow) {
      anim = frame.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 150,
        easing: "ease-out",
        fill: "forwards",
      });
    } else {
      // Source is off-screen or zoomed: crisp fade with a hint of scale.
      anim = frame.animate(
        [
          { opacity: 1, transform: "scale(1)", transformOrigin: "50% 50%" },
          { opacity: 0, transform: "scale(0.96)", transformOrigin: "50% 50%" },
        ],
        { duration: 190, easing: "ease-out", fill: "forwards" },
      );
    }
    anim.onfinish = () => requestAnimationFrame(finish);
    anim.oncancel = finish;
  }, [getSource, finish]);

  // --- Navigation & zoom -------------------------------------------------

  const imageSizeFor = useCallback(
    (i: number) => fitImage(ratioFor(i), stage, pad),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ratios, stage, pad.top, pad.bottom, pad.x],
  );

  const goTo = useCallback(
    (target: number, ms?: number) => {
      const next = clampIndex(target, items.length);
      if (next === indexRef.current) return;
      const track = trackRef.current;
      track?.style.setProperty(
        "--g-slide-dur",
        `${prefersReducedMotion() ? 0 : (ms ?? 300)}ms`,
      );
      track?.style.setProperty("--drag-x", "0px");
      setViewAnimated(false);
      setView(RESET_VIEW);
      setIndex(next);
    },
    [items.length],
  );

  const applyZoom = useCallback(
    (nextZoom: number, point: Point = { x: 0, y: 0 }, animated = true) => {
      const current = viewRef.current;
      const zoom = clampZoom(nextZoom);
      if (zoom === current.zoom) return;
      const size = imageSizeFor(indexRef.current);
      const pan = clampPan(
        panAfterZoom({ x: current.x, y: current.y }, current.zoom, zoom, point),
        zoom,
        size,
        stage,
      );
      setViewAnimated(animated && !prefersReducedMotion());
      setView({ zoom, x: pan.x, y: pan.y });
    },
    [imageSizeFor, stage],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    const action = resolveGalleryKeyAction(e.key);
    if (!action) return;
    e.preventDefault();
    switch (action) {
      case "prev":
        goTo(indexRef.current - 1, 180);
        break;
      case "next":
        goTo(indexRef.current + 1, 180);
        break;
      case "first":
        goTo(0, 180);
        break;
      case "last":
        goTo(items.length - 1, 180);
        break;
      case "zoom-in":
        applyZoom(nextZoomStep(viewRef.current.zoom));
        break;
      case "zoom-out":
        applyZoom(prevZoomStep(viewRef.current.zoom));
        break;
      case "zoom-reset":
        applyZoom(1);
        break;
    }
  };

  // Ctrl/meta wheel (and trackpad pinch) zoom, plain wheel pans when zoomed.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const rect = el.getBoundingClientRect();
      const point = {
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2,
      };
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        applyZoom(viewRef.current.zoom * Math.exp(-e.deltaY * 0.01), point, false);
      } else if (viewRef.current.zoom > 1) {
        e.preventDefault();
        const cur = viewRef.current;
        const pan = clampPan(
          { x: cur.x - e.deltaX, y: cur.y - e.deltaY },
          cur.zoom,
          imageSizeFor(indexRef.current),
          stage,
        );
        setViewAnimated(false);
        setView({ ...cur, x: pan.x, y: pan.y });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom, imageSizeFor, stage]);

  // Keep the active thumbnail centered in the filmstrip.
  useEffect(() => {
    const rail = railEl;
    const thumb = thumbRefs.current.get(index);
    if (!rail || !thumb) return;
    rail.scrollTo({
      left: thumb.offsetLeft - rail.clientWidth / 2 + thumb.clientWidth / 2,
      behavior: reduced || !openedRef.current ? "auto" : "smooth",
    });
    const rafId = window.requestAnimationFrame(updateRailScrollBounds);
    return () => window.cancelAnimationFrame(rafId);
  }, [railEl, index, reduced, updateRailScrollBounds]);

  // --- Pointer gestures --------------------------------------------------

  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef({
    mode: "none" as "none" | "pan" | "swipe" | "dismiss" | "pinch",
    startX: 0,
    startY: 0,
    startT: 0,
    startPan: { x: 0, y: 0 } as Point,
    startZoom: 1,
    startDist: 1,
    startMid: { x: 0, y: 0 } as Point,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    vx: 0,
    vy: 0,
    dx: 0,
    dy: 0,
    maxMove: 0,
  });
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);

  const centerPoint = (clientX: number, clientY: number): Point => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: clientX - rect.left - rect.width / 2,
      y: clientY - rect.top - rect.height / 2,
    };
  };

  const setDragging = (dragging: boolean) => {
    trackRef.current?.style.setProperty(
      "--g-slide-dur",
      dragging ? "0ms" : `${slideDur}ms`,
    );
  };

  const setDismissProgress = (dy: number) => {
    const progress = Math.min(Math.abs(dy) / (stage.height * 0.5), 1);
    if (backdropRef.current) {
      backdropRef.current.style.opacity = String(1 - progress * 0.85);
    }
    popupRef.current?.style.setProperty(
      "--g-chrome",
      String(Math.max(0, 1 - Math.abs(dy) / 140)),
    );
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const cur = viewRef.current;

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.mode = "pinch";
      g.startDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      g.startMid = centerPoint((a.x + b.x) / 2, (a.y + b.y) / 2);
      g.startZoom = cur.zoom;
      g.startPan = { x: cur.x, y: cur.y };
      lastTap.current = null;
      return;
    }
    g.mode = "none";
    g.startX = g.lastX = e.clientX;
    g.startY = g.lastY = e.clientY;
    g.startT = g.lastT = performance.now();
    g.startPan = { x: cur.x, y: cur.y };
    g.vx = g.vy = g.dx = g.dy = 0;
    g.maxMove = 0;
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;

    if (g.mode === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = centerPoint((a.x + b.x) / 2, (a.y + b.y) / 2);
      const zoom = clampZoom(g.startZoom * (dist / g.startDist));
      const base = panAfterZoom(g.startPan, g.startZoom, zoom, g.startMid);
      const pan = clampPan(
        { x: base.x + (mid.x - g.startMid.x), y: base.y + (mid.y - g.startMid.y) },
        zoom,
        imageSizeFor(indexRef.current),
        stage,
      );
      setViewAnimated(false);
      setView({ zoom, x: pan.x, y: pan.y });
      return;
    }
    if (pointers.current.size !== 1) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const now = performance.now();
    const dt = Math.max(now - g.lastT, 1);
    g.vx = 0.8 * ((e.clientX - g.lastX) / dt) + 0.2 * g.vx;
    g.vy = 0.8 * ((e.clientY - g.lastY) / dt) + 0.2 * g.vy;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    g.lastT = now;
    g.dx = dx;
    g.dy = dy;
    g.maxMove = Math.max(g.maxMove, Math.hypot(dx, dy));

    if (g.mode === "none" && g.maxMove > TAP_SLOP) {
      if (viewRef.current.zoom > 1.01) g.mode = "pan";
      else g.mode = Math.abs(dx) > Math.abs(dy) ? "swipe" : "dismiss";
      if (g.mode !== "pan") setDragging(true);
      setViewAnimated(false);
    }

    const track = trackRef.current;
    if (g.mode === "pan") {
      const cur = viewRef.current;
      const pan = clampPan(
        { x: g.startPan.x + dx, y: g.startPan.y + dy },
        cur.zoom,
        imageSizeFor(indexRef.current),
        stage,
      );
      setView({ ...cur, x: pan.x, y: pan.y });
    } else if (g.mode === "swipe") {
      const i = indexRef.current;
      const hasNeighbor = dx < 0 ? i < items.length - 1 : i > 0;
      track?.style.setProperty(
        "--drag-x",
        `${hasNeighbor ? dx : edgeResistance(dx)}px`,
      );
    } else if (g.mode === "dismiss") {
      track?.style.setProperty("--drag-y", `${dy}px`);
      setDismissProgress(dy);
    }
  };

  const endPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;

    if (g.mode === "pinch") {
      if (pointers.current.size === 0) {
        g.mode = "none";
        if (viewRef.current.zoom < 1.05) {
          setViewAnimated(true);
          setView(RESET_VIEW);
        }
      } else {
        // One finger left: continue as a pan from the current state.
        const [rest] = [...pointers.current.values()];
        const cur = viewRef.current;
        g.mode = "none";
        g.startX = g.lastX = rest.x;
        g.startY = g.lastY = rest.y;
        g.startPan = { x: cur.x, y: cur.y };
        g.maxMove = TAP_SLOP + 1;
      }
      return;
    }

    const track = trackRef.current;
    if (g.mode === "swipe") {
      setDragging(false);
      const i = indexRef.current;
      const dir = resolveSwipe(g.dx, g.vx, stage.width);
      const target = i + dir;
      if (dir !== 0 && target >= 0 && target < items.length) {
        goTo(target, 300);
      } else {
        track?.style.setProperty("--drag-x", "0px");
      }
    } else if (g.mode === "dismiss") {
      if (e.type !== "pointercancel" && shouldDismiss(g.dy, g.vy)) {
        requestClose();
      } else {
        setDragging(false);
        track?.style.setProperty("--drag-y", "0px");
        if (backdropRef.current) {
          backdropRef.current.animate(
            [{ opacity: backdropRef.current.style.opacity || "1" }, { opacity: 1 }],
            { duration: slideDur ? 240 : 0, easing: SILKY },
          );
          backdropRef.current.style.opacity = "";
        }
        popupRef.current?.style.setProperty("--g-chrome", "1");
      }
    } else if (
      g.mode === "none" &&
      g.maxMove <= TAP_SLOP &&
      e.type === "pointerup"
    ) {
      const onImage = (e.target as HTMLElement).closest("[data-gallery-frame]");
      const now = performance.now();
      const prev = lastTap.current;
      if (
        onImage &&
        prev &&
        now - prev.t < TAP_MS &&
        Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 30
      ) {
        lastTap.current = null;
        const cur = viewRef.current;
        applyZoom(
          cur.zoom > 1.01 ? 1 : 2,
          centerPoint(e.clientX, e.clientY),
        );
      } else if (!onImage) {
        requestClose();
      } else {
        lastTap.current = { t: now, x: e.clientX, y: e.clientY };
      }
    }
    g.mode = "none";
  };

  // --- Render ------------------------------------------------------------

  const current = items[index];
  const caption = current?.alt ?? "";
  const zoomed = view.zoom > 1.01;
  const windowed = [index - 1, index, index + 1].filter(
    (i) => i >= 0 && i < items.length,
  );

  const iconButton =
    "inline-flex size-10 items-center justify-center rounded-full text-white/85 outline-none transition-colors duration-150 hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-[#028141] focus-visible:ring-offset-2 focus-visible:ring-offset-black/60 disabled:pointer-events-none disabled:opacity-30";

  const trackStyle = {
    "--g-slide-dur": `${slideDur}ms`,
  } as CSSProperties;

  return (
    <Dialog.Root
      open={dialogOpen}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop
          ref={backdropRef}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md"
        />
        <Dialog.Popup
          ref={popupRef}
          aria-label={labels.dialogLabel}
          initialFocus={popupRef}
          onKeyDown={onKeyDown}
          tabIndex={-1}
          className="fixed inset-0 z-[101] overflow-hidden text-white outline-none select-none"
          style={{ "--g-chrome": 1 } as CSSProperties}
        >
          <div
            ref={stageRef}
            data-gallery-stage
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            className="absolute inset-0 touch-none"
          >
            <div ref={trackRef} className="absolute inset-0" style={trackStyle}>
              {windowed.map((i) => {
                const item = items[i];
                const isCurrent = i === index;
                const size = imageSizeFor(i);
                const thumb = thumbFor(i);
                const isGif = item.src.endsWith(".gif");
                return (
                  <div
                    key={i}
                    aria-hidden={!isCurrent}
                    className="absolute inset-0 flex items-center justify-center"
                    style={{
                      paddingTop: pad.top,
                      paddingBottom: pad.bottom,
                      transform: `translate3d(calc(${(i - index) * 100}% + var(--drag-x, 0px)), 0, 0)`,
                      transition: `transform var(--g-slide-dur, 300ms) ${SILKY}`,
                      willChange: "transform",
                    }}
                  >
                    <div
                      style={{
                        transform: isCurrent
                          ? "translate3d(0, var(--drag-y, 0px), 0)"
                          : undefined,
                        transition: isCurrent
                          ? `transform var(--g-slide-dur, 300ms) ${SILKY}`
                          : undefined,
                      }}
                    >
                      <div
                        style={{
                          transform: isCurrent
                            ? `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.zoom})`
                            : undefined,
                          transition:
                            isCurrent && viewAnimated
                              ? `transform 240ms ${SILKY}`
                              : "none",
                        }}
                      >
                        <div
                          ref={isCurrent ? frameRef : undefined}
                          data-gallery-frame
                          className="relative overflow-hidden bg-white/5 shadow-2xl"
                          style={{
                            width: size.width,
                            height: size.height,
                            borderRadius: FRAME_RADIUS,
                            cursor: zoomed ? "grab" : "zoom-in",
                          }}
                        >
                          {thumb && !isGif ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt=""
                              draggable={false}
                              className="pointer-events-none absolute inset-0 size-full object-contain"
                            />
                          ) : null}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.src}
                            alt={isCurrent ? item.alt : ""}
                            draggable={false}
                            decoding="async"
                            onLoad={(ev) => {
                              const img = ev.currentTarget;
                              if (img.naturalWidth && img.naturalHeight) {
                                setRatios((prev) => ({
                                  ...prev,
                                  [i]: img.naturalWidth / img.naturalHeight,
                                }));
                              }
                              setLoaded((prev) => ({ ...prev, [i]: true }));
                            }}
                            className="pointer-events-none absolute inset-0 size-full object-contain"
                            style={{
                              opacity: loaded[i] ? 1 : 0,
                              transition: "opacity 180ms ease-out",
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top bar */}
          <div
            data-chrome
            className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-3 pt-[max(env(safe-area-inset-top),0.75rem)] pr-[max(env(safe-area-inset-right),0.75rem)] pl-[max(env(safe-area-inset-left),0.75rem)] sm:px-5"
            style={{ opacity: "var(--g-chrome, 1)" }}
          >
            <div className="pointer-events-auto flex h-10 min-w-10 items-center">
              {multi ? (
                <span
                  aria-live="polite"
                  aria-label={formatGalleryLabel(labels.counter, {
                    index: index + 1,
                    total: items.length,
                  })}
                  className="inline-flex h-9 items-center rounded-full bg-black/55 px-3 font-mono text-sm tabular-nums text-white/90"
                >
                  {index + 1} / {items.length}
                </span>
              ) : null}
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <div
                role="group"
                aria-label={labels.zoomLevel}
                className="flex items-center rounded-full bg-black/55 p-0.5"
              >
                <button
                  type="button"
                  aria-label={labels.zoomOut}
                  title={`${labels.zoomOut} (- / ↓)`}
                  disabled={view.zoom <= 1.01}
                  onClick={() => applyZoom(prevZoomStep(view.zoom))}
                  className={iconButton + " size-9"}
                >
                  <Minus className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={labels.resetZoom}
                  title={`${labels.resetZoom} (0)`}
                  onClick={() => applyZoom(1)}
                  className="h-9 min-w-10 rounded-full px-1 font-mono text-sm tabular-nums text-white/90 outline-none transition-colors duration-150 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-[#028141]"
                >
                  {Math.round(view.zoom * 10) / 10}×
                </button>
                <button
                  type="button"
                  aria-label={labels.zoomIn}
                  title={`${labels.zoomIn} (+ / ↑)`}
                  disabled={view.zoom >= 2.99}
                  onClick={() => applyZoom(nextZoomStep(view.zoom))}
                  className={iconButton + " size-9"}
                >
                  <Plus className="size-4" aria-hidden />
                </button>
              </div>
              <Dialog.Close
                aria-label={labels.close}
                title={`${labels.close} (Esc)`}
                className={iconButton + " bg-black/55"}
              >
                <X className="size-5" aria-hidden />
              </Dialog.Close>
            </div>
          </div>

          {/* Prev / next */}
          {multi ? (
            <>
              <button
                type="button"
                data-chrome
                aria-label={labels.previous}
                title={`${labels.previous} (←)`}
                disabled={index === 0}
                onClick={() => goTo(index - 1, 300)}
                className={
                  iconButton +
                  " absolute left-4 top-1/2 z-20 -translate-y-1/2 bg-black/55 max-md:hidden"
                }
                style={{ opacity: "var(--g-chrome, 1)" }}
              >
                <ChevronLeft className="size-6" aria-hidden />
              </button>
              <button
                type="button"
                data-chrome
                aria-label={labels.next}
                title={`${labels.next} (→)`}
                disabled={index === items.length - 1}
                onClick={() => goTo(index + 1, 300)}
                className={
                  iconButton +
                  " absolute right-4 top-1/2 z-20 -translate-y-1/2 bg-black/55 max-md:hidden"
                }
                style={{ opacity: "var(--g-chrome, 1)" }}
              >
                <ChevronRight className="size-6" aria-hidden />
              </button>
            </>
          ) : null}

          {/* Caption + filmstrip */}
          <div
            data-chrome
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]"
            style={{ opacity: "var(--g-chrome, 1)" }}
          >
            <div
              aria-hidden={zoomed || undefined}
              className="flex w-full flex-col items-center gap-3"
              style={{
                opacity: zoomed ? 0 : 1,
                transition: "opacity 180ms ease-out",
              }}
            >
              {caption ? (
                <p
                  className={
                    (zoomed ? "pointer-events-none" : "pointer-events-auto") +
                    " line-clamp-3 max-w-[min(42rem,calc(100%-2rem))] text-center text-sm/[20px] text-white/85 [text-wrap:pretty]"
                  }
                >
                  {caption}
                </p>
              ) : null}
              {multi ? (
                <div
                  data-gallery-rail-wrapper
                  className={
                    (zoomed ? "pointer-events-none" : "pointer-events-auto") +
                    " relative mx-auto w-fit max-w-[min(48rem,100%)]"
                  }
                >
                  <div
                    ref={setRailNode}
                    role="group"
                    aria-label={labels.thumbnails}
                    data-fade-left={canScrollRailLeft ? "true" : "false"}
                    data-fade-right={canScrollRailRight ? "true" : "false"}
                    onScroll={updateRailScrollBounds}
                    className="gallery-thumb-rail flex max-w-full gap-2 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {items.map((item, i) => (
                      <button
                        key={i}
                        ref={(el) => {
                          if (el) thumbRefs.current.set(i, el);
                          else thumbRefs.current.delete(i);
                        }}
                        type="button"
                        aria-label={formatGalleryLabel(labels.showImage, {
                          index: i + 1,
                        })}
                        aria-current={i === index}
                        onClick={() => goTo(i, 300)}
                        className={
                          "relative h-10 w-14 shrink-0 overflow-hidden rounded-md outline-none transition-[opacity,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-white " +
                          (i === index
                            ? "opacity-100 ring-2 ring-[#028141] ring-offset-2 ring-offset-black/80"
                            : "opacity-55 hover:opacity-90")
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={galleryThumbSrc(item.src)}
                          alt=""
                          loading="lazy"
                          draggable={false}
                          className="size-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
