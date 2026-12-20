"use client";

import { useId } from "react";
import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { Trash2 } from "lucide-react";

const COMMON_LANGUAGES = [
  "text",
  "ts",
  "tsx",
  "js",
  "jsx",
  "bash",
  "powershell",
  "json",
  "css",
  "html",
  "sql",
  "yaml",
  "md",
];

export function CodeBlockView({
  node,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const inputId = useId();
  const listId = useId();
  const language =
    typeof node.attrs.language === "string" && node.attrs.language.trim()
      ? node.attrs.language.trim()
      : "text";

  return (
    <NodeViewWrapper
      className="relative overflow-hidden rounded-xl sm:rounded-2xl bg-[#222] -mx-4 sm:mx-0 mb-7"
      data-node-type="code-block"
    >
      <div
        contentEditable={false}
        className="flex items-center justify-between gap-2 px-4 sm:px-5 pt-2.5 pb-1.5 border-b border-white/10"
      >
        <div className="flex items-center gap-2 min-w-0">
          <label className="sr-only" htmlFor={inputId}>
            Code block language
          </label>
          <input
            id={inputId}
            list={listId}
            type="text"
            value={language}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^a-zA-Z0-9_-]/g, "");
              updateAttributes({ language: cleaned || "text" });
            }}
            onMouseDown={(e) => e.stopPropagation()}
            aria-label="Code language"
            className="w-28 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 focus:bg-white/10 text-base md:text-xs font-mono text-zinc-300 border border-white/10 focus-visible:outline-2 focus-visible:outline-white/40"
          />
          <datalist id={listId}>
            {COMMON_LANGUAGES.map((lang) => (
              <option key={lang} value={lang} />
            ))}
          </datalist>
        </div>

        <button
          type="button"
          onClick={() => deleteNode()}
          aria-label="Delete code block"
          className="studio-pressable inline-flex items-center justify-center size-8 md:size-7 rounded-md text-zinc-400 hover:text-red-300 hover:bg-white/10 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-white/40"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <pre className="m-0 px-4 sm:px-5 py-4 overflow-x-auto font-mono text-sm leading-relaxed tracking-[-0.5px] text-zinc-100">
        <NodeViewContent className="block min-h-[1.5em] outline-none font-mono" />
      </pre>
    </NodeViewWrapper>
  );
}
