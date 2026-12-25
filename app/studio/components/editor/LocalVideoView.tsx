"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Trash2 } from "lucide-react";

import { isSafeImageSrc, isSafeVideoSrc } from "@/app/lib/content/markdown";
import { sanitizeMaxWidth } from "@/app/lib/studio/mdx-tiptap";
import { toStudioPreviewSrc } from "@/app/lib/studio/preview";
import { cn } from "@/lib/utils";

const WIDTH_PRESETS: Array<{ label: string; value: string | null }> = [
  { label: "Full", value: null },
  { label: "480px", value: "480px" },
  { label: "408px", value: "408px" },
  { label: "360px", value: "360px" },
  { label: "240px", value: "240px" },
];

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function LocalVideoView({
  node,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const altInputId = useId();
  const figureRef = useRef<HTMLElement | null>(null);
  const altInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAltSelRef = useRef<{ start: number; end: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rawSrc = typeof node.attrs.src === "string" ? node.attrs.src.trim() : "";
  const src = isSafeVideoSrc(rawSrc) ? rawSrc : "";
  const rawPoster =
    typeof node.attrs.poster === "string" ? node.attrs.poster.trim() : "";
  const poster = rawPoster && isSafeImageSrc(rawPoster) ? rawPoster : null;
  const alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";
  const maxWidth = sanitizeMaxWidth(node.attrs.maxWidth) ?? null;

  const [controlsOpen, setControlsOpen] = useState(false);
  const [customWidth, setCustomWidth] = useState(maxWidth ?? "");
  const [altValue, setAltValue] = useState(alt);
  const [prevAlt, setPrevAlt] = useState(alt);

  if (alt !== prevAlt) {
    setPrevAlt(alt);
    setAltValue(alt);
  }

  useLayoutEffect(() => {
    const sel = pendingAltSelRef.current;
    const input = altInputRef.current;
    if (!sel || !input || document.activeElement !== input) return;
    pendingAltSelRef.current = null;
    input.setSelectionRange(sel.start, sel.end);
  }, [altValue, alt]);
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const badgeLabel = src.toLowerCase().endsWith(".webm") ? "WEBM" : "MP4";

  useEffect(() => {
    if (!controlsOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (figureRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[role="dialog"]')) {
        return;
      }
      setControlsOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      setControlsOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [controlsOpen]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    if (prefersReducedMotion) {
      video.pause();
    } else {
      void video.play().catch(() => {});
    }
  }, [prefersReducedMotion, src]);

  function applyCustomWidth(raw: string) {
    setCustomWidth(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      updateAttributes({ maxWidth: null });
      return;
    }
    const normalized = /^\d+$/.test(trimmed) ? `${trimmed}px` : trimmed;
    const safe = sanitizeMaxWidth(normalized);
    if (safe) {
      updateAttributes({ maxWidth: safe });
    }
  }

  return (
    <NodeViewWrapper
      className="my-7"
      data-node-type="local-video"
      contentEditable={false}
    >
      <figure
        ref={figureRef}
        className={cn(
          "group/vid relative rounded-xl transition-shadow",
          controlsOpen && "ring-2 ring-accent/50 ring-offset-2",
        )}
      >
        <div
          role="button"
          tabIndex={0}
          aria-expanded={controlsOpen}
          aria-label={controlsOpen ? "Hide video settings" : "Edit video settings"}
          className="cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setControlsOpen((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setControlsOpen((prev) => !prev);
            }
          }}
        >
          {src ? (
            <div
              className="relative mx-auto w-full rounded-xl overflow-hidden border border-gray-200"
              style={maxWidth ? { maxWidth } : undefined}
            >
              {prefersReducedMotion && poster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={toStudioPreviewSrc(poster)}
                  alt={alt}
                  loading="lazy"
                  className="block w-full h-auto"
                />
              ) : (
                <video
                  ref={videoRef}
                  src={toStudioPreviewSrc(src)}
                  poster={poster ? toStudioPreviewSrc(poster) : undefined}
                  aria-label={alt}
                  autoPlay={!prefersReducedMotion}
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  className="block w-full h-auto"
                />
              )}
              <span
                className={cn(
                  "pointer-events-none select-none absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-zinc-900/75 text-white text-xs font-mono tracking-wide backdrop-blur-xs transition-opacity duration-150",
                  controlsOpen
                    ? "opacity-100"
                    : "opacity-0 group-hover/vid:opacity-100",
                )}
              >
                {badgeLabel}
              </span>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 py-10 text-center text-sm text-zinc-500">
              Missing video source
            </div>
          )}
        </div>

        {controlsOpen ? (
          <div
            data-media-controls="true"
            className="mt-2.5 p-2.5 rounded-xl bg-white border border-zinc-200 shadow-sm space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {WIDTH_PRESETS.map((preset) => {
                  const isActive = (maxWidth ?? null) === preset.value;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        updateAttributes({ maxWidth: preset.value });
                        setCustomWidth(preset.value ?? "");
                      }}
                      className={cn(
                        "studio-pressable min-h-9 md:min-h-7 px-2.5 py-1 rounded-lg text-xs font-mono cursor-pointer select-none",
                        "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900",
                        isActive
                          ? "bg-zinc-900 text-white"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200",
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <input
                  type="text"
                  value={customWidth}
                  onChange={(e) => applyCustomWidth(e.target.value)}
                  placeholder="Custom px"
                  aria-label="Custom video max width"
                  className="w-24 min-h-9 md:min-h-7 px-2 py-1 rounded-lg border border-zinc-200 bg-zinc-50 text-base md:text-xs font-mono text-zinc-800 focus-visible:outline-2 focus-visible:outline-zinc-900"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => deleteNode()}
                  aria-label="Remove video"
                  className="studio-pressable inline-flex items-center gap-1 min-h-9 md:min-h-7 px-2 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-red-50 text-xs font-medium text-red-600 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">Remove</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={altInputId}
                className="text-xs font-medium text-zinc-500 shrink-0"
              >
                Alt
              </label>
              <input
                ref={altInputRef}
                id={altInputId}
                type="text"
                value={altValue}
                onChange={(e) => {
                  const input = e.currentTarget;
                  const next = input.value;
                  if (input.selectionStart !== null && input.selectionEnd !== null) {
                    pendingAltSelRef.current = {
                      start: input.selectionStart,
                      end: input.selectionEnd,
                    };
                  }
                  setAltValue(next);
                  setPrevAlt(next);
                  updateAttributes({ alt: next });
                }}
                placeholder="Describe this video for accessibility…"
                className="flex-1 min-w-0 min-h-9 md:min-h-7 px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 text-base md:text-xs text-zinc-800 focus-visible:outline-2 focus-visible:outline-zinc-900"
              />
              <button
                type="button"
                onClick={() => setControlsOpen(false)}
                className="studio-pressable min-h-9 md:min-h-7 px-2 py-1 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer select-none"
              >
                Done
              </button>
            </div>
          </div>
        ) : null}
      </figure>
    </NodeViewWrapper>
  );
}
