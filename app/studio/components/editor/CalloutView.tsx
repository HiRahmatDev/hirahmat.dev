"use client";

import { useState } from "react";
import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { SlidersHorizontal, Trash2, Ungroup } from "lucide-react";

import { cn } from "@/lib/utils";

export const CALLOUT_COLOR_MAP: Record<string, string> = {
  gray_background: "bg-gray-200",
  brown_background: "bg-amber-100",
  orange_background: "bg-orange-100",
  yellow_background: "bg-yellow-100",
  green_background: "bg-green-100",
  blue_background: "bg-blue-100",
  purple_background: "bg-purple-100",
  pink_background: "bg-pink-100",
  red_background: "bg-red-100",
  yellow: "bg-yellow-100",
  green: "bg-green-100",
  blue: "bg-blue-100",
  gray: "bg-zinc-100",
  red: "bg-red-100",
};

const CALLOUT_SWATCHES: Array<{ key: string; label: string; dot: string }> = [
  { key: "yellow_background", label: "Yellow", dot: "bg-yellow-300" },
  { key: "blue_background", label: "Blue", dot: "bg-blue-300" },
  { key: "green_background", label: "Green", dot: "bg-green-300" },
  { key: "orange_background", label: "Orange", dot: "bg-orange-300" },
  { key: "red_background", label: "Red", dot: "bg-red-300" },
  { key: "purple_background", label: "Purple", dot: "bg-purple-300" },
  { key: "gray_background", label: "Gray", dot: "bg-gray-300" },
];

const ICON_PRESETS = ["💡", "⚠️", "📌", "✅", "📝"];

export function CalloutView({
  node,
  selected,
  editor,
  getPos,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const icon = typeof node.attrs.icon === "string" ? node.attrs.icon : "💡";
  const color =
    typeof node.attrs.color === "string" && CALLOUT_COLOR_MAP[node.attrs.color]
      ? node.attrs.color
      : "yellow_background";

  const [settingsOpen, setSettingsOpen] = useState(false);

  const colorClass = CALLOUT_COLOR_MAP[color] || "bg-yellow-100";

  function handleUnwrap() {
    const pos = typeof getPos === "function" ? getPos() : null;
    if (typeof pos !== "number") return;
    const from = pos + 1;
    const to = pos + node.nodeSize - 1;
    editor
      .chain()
      .focus()
      .setTextSelection({ from, to })
      .lift("callout")
      .run();
    setSettingsOpen(false);
  }

  return (
    <NodeViewWrapper className="mb-7" data-node-type="callout">
      <div
        className={cn(
          "group/callout relative flex gap-1.5 sm:gap-2.5 pt-4 sm:pt-5 pb-5 sm:pb-6 pl-3 sm:pl-4 pr-3 sm:pr-5 rounded-2xl transition-shadow",
          colorClass,
          selected && "ring-2 ring-accent/50 ring-offset-2",
        )}
      >
        <button
          type="button"
          contentEditable={false}
          onClick={() => setSettingsOpen((v) => !v)}
          title="Customize callout icon & color"
          aria-label="Customize callout icon and color"
          aria-expanded={settingsOpen}
          className="studio-pressable text-xl sm:text-2xl -mt-0.5 sm:-mt-1 shrink-0 size-8 inline-flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
        >
          {icon || "💡"}
        </button>

        <div className="flex-1 min-w-0">
          <NodeViewContent className="studio-callout-content space-y-3 text-sm/[22px] sm:text-base/[26px] tracking-[-0.35px]" />
        </div>

        <button
          type="button"
          contentEditable={false}
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label="Callout style options"
          aria-expanded={settingsOpen}
          className={cn(
            "studio-pressable absolute top-2 right-2 size-8 inline-flex items-center justify-center rounded-lg text-zinc-600 hover:text-zinc-900 hover:bg-black/5 cursor-pointer select-none transition-opacity focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-zinc-900",
            settingsOpen
              ? "opacity-100 bg-black/5"
              : "opacity-75 sm:opacity-0 sm:group-hover/callout:opacity-100 sm:group-focus-within/callout:opacity-100",
          )}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {settingsOpen ? (
        <div
          contentEditable={false}
          className="mt-2 p-2.5 rounded-xl bg-white border border-zinc-200 shadow-sm flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {ICON_PRESETS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => updateAttributes({ icon: emoji })}
                className={cn(
                  "studio-pressable size-9 md:size-7 rounded-lg text-sm inline-flex items-center justify-center cursor-pointer select-none",
                  icon === emoji
                    ? "bg-zinc-900/10 ring-1 ring-zinc-400"
                    : "hover:bg-zinc-100",
                )}
              >
                {emoji}
              </button>
            ))}
            <input
              type="text"
              value={icon}
              onChange={(e) => updateAttributes({ icon: e.target.value })}
              placeholder="Icon"
              aria-label="Custom callout icon"
              className="w-14 min-h-9 md:min-h-7 px-2 py-1 rounded-lg border border-zinc-200 bg-zinc-50 text-base md:text-xs text-center text-zinc-800 focus-visible:outline-2 focus-visible:outline-zinc-900"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {CALLOUT_SWATCHES.map((swatch) => (
              <button
                key={swatch.key}
                type="button"
                title={swatch.label}
                aria-label={`${swatch.label} callout color`}
                onClick={() => updateAttributes({ color: swatch.key })}
                className={cn(
                  "studio-pressable size-6 rounded-full border cursor-pointer select-none",
                  swatch.dot,
                  color === swatch.key
                    ? "border-zinc-900 ring-2 ring-zinc-900/20"
                    : "border-black/15",
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUnwrap}
              className="studio-pressable inline-flex items-center gap-1 min-h-9 md:min-h-7 px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-700 cursor-pointer select-none"
            >
              <Ungroup className="size-3.5" aria-hidden="true" />
              <span>Unwrap</span>
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              aria-label="Delete callout"
              className="studio-pressable inline-flex items-center gap-1 min-h-9 md:min-h-7 px-2 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-red-50 text-xs font-medium text-red-600 cursor-pointer select-none"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Delete</span>
            </button>
          </div>
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}
