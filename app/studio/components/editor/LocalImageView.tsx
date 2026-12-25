"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ImagePlus, Trash2 } from "lucide-react";

import { sanitizeMaxWidth } from "@/app/lib/studio/mdx-tiptap";
import { toStudioPreviewSrc } from "@/app/lib/studio/preview";
import { cn } from "@/lib/utils";
import { useEditorNodeActions } from "./EditorContext";

const WIDTH_PRESETS: Array<{ label: string; value: string | null }> = [
  { label: "Full", value: null },
  { label: "480px", value: "480px" },
  { label: "408px", value: "408px" },
  { label: "360px", value: "360px" },
  { label: "240px", value: "240px" },
];

export function LocalImageView({
  node,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const { requestReplaceImage } = useEditorNodeActions();
  const altInputId = useId();
  const figureRef = useRef<HTMLElement | null>(null);
  const altInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAltSelRef = useRef<{ start: number; end: number } | null>(null);
  const src = typeof node.attrs.src === "string" ? node.attrs.src : "";
  const alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";
  const maxWidth =
    typeof node.attrs.maxWidth === "string" && node.attrs.maxWidth.trim()
      ? node.attrs.maxWidth.trim()
      : null;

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
      data-node-type="local-image"
      contentEditable={false}
    >
      <figure
        ref={figureRef}
        className={cn(
          "group/img relative rounded-xl transition-shadow",
          controlsOpen && "ring-2 ring-accent/50 ring-offset-2",
        )}
      >
        <div
          role="button"
          tabIndex={0}
          aria-expanded={controlsOpen}
          aria-label={controlsOpen ? "Hide image settings" : "Edit image settings"}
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
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={toStudioPreviewSrc(src)}
              alt={alt}
              loading="lazy"
              className="rounded-xl overflow-hidden mx-auto w-full border border-gray-200 block"
              style={maxWidth ? { maxWidth } : undefined}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 py-10 text-center text-sm text-zinc-500">
              Missing image source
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
                  aria-label="Custom image max width"
                  className="w-24 min-h-9 md:min-h-7 px-2 py-1 rounded-lg border border-zinc-200 bg-zinc-50 text-base md:text-xs font-mono text-zinc-800 focus-visible:outline-2 focus-visible:outline-zinc-900"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    requestReplaceImage({
                      currentSrc: src,
                      onSelect: (url, altSuggestion) => {
                        updateAttributes({
                          src: url,
                          alt: alt || altSuggestion,
                        });
                      },
                    });
                  }}
                  className="studio-pressable inline-flex items-center gap-1.5 min-h-9 md:min-h-7 px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-700 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
                >
                  <ImagePlus className="size-3.5" aria-hidden="true" />
                  <span>Replace</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteNode()}
                  aria-label="Remove image"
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
                placeholder="Describe this image for accessibility…"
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
