"use client";

import { useState, type FormEvent } from "react";
import { NodeSelection } from "@tiptap/pm/state";
import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  Bold,
  Check,
  Code,
  EyeOff,
  Highlighter,
  Italic,
  Link2,
  Strikethrough,
  Unlink,
  X,
} from "lucide-react";

import { isSafeHref } from "@/app/lib/content/markdown";
import { cn } from "@/lib/utils";

export function EditorBubbleMenu({ editor }: { editor: Editor }) {
  const [editingLink, setEditingLink] = useState(false);
  const [hrefInput, setHrefInput] = useState("");
  const [hrefError, setHrefError] = useState("");

  const marks = useEditorState({
    editor,
    selector: (ctx) => ({
      bold: ctx.editor.isActive("bold"),
      italic: ctx.editor.isActive("italic"),
      strike: ctx.editor.isActive("strike"),
      code: ctx.editor.isActive("code"),
      highlight: ctx.editor.isActive("highlight"),
      muted: ctx.editor.isActive("muted"),
      link: ctx.editor.isActive("link"),
      linkHref:
        typeof ctx.editor.getAttributes("link").href === "string"
          ? ctx.editor.getAttributes("link").href
          : "",
    }),
  });

  function openLinkInput() {
    setHrefInput(marks.linkHref || "https://");
    setHrefError("");
    setEditingLink(true);
  }

  function submitLink(e: FormEvent) {
    e.preventDefault();
    const trimmed = hrefInput.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setEditingLink(false);
      return;
    }
    if (!isSafeHref(trimmed)) {
      setHrefError("Invalid URL");
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: trimmed })
      .run();
    setEditingLink(false);
    setHrefError("");
  }

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ editor: ed, state }) => {
        if (!ed.isEditable) return false;
        if (state.selection.empty) return false;
        if (state.selection instanceof NodeSelection) return false;
        if (ed.isActive("codeBlock")) return false;
        return true;
      }}
      options={{
        placement: "top",
        offset: 8,
      }}
    >
      <div className="bg-white border border-zinc-200 rounded-xl shadow-lg p-1 flex flex-col gap-1">
        {editingLink ? (
          <form onSubmit={submitLink} className="flex items-center gap-1 px-0.5">
            <input
              type="url"
              value={hrefInput}
              onChange={(e) => {
                setHrefInput(e.target.value);
                setHrefError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setEditingLink(false);
                }
              }}
              placeholder="https://..."
              aria-label="Selection link URL"
              autoFocus
              className="w-48 sm:w-56 min-h-8 px-2 py-1 rounded-lg border border-zinc-200 bg-zinc-50 text-base md:text-xs font-mono text-zinc-900 focus-visible:outline-2 focus-visible:outline-zinc-900"
            />
            <button
              type="submit"
              aria-label="Apply link"
              className="studio-pressable size-8 rounded-lg bg-zinc-900 text-white inline-flex items-center justify-center cursor-pointer select-none"
            >
              <Check className="size-3.5" aria-hidden="true" />
            </button>
            {marks.link ? (
              <button
                type="button"
                aria-label="Remove link"
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .extendMarkRange("link")
                    .unsetLink()
                    .run();
                  setEditingLink(false);
                }}
                className="studio-pressable size-8 rounded-lg text-zinc-600 hover:bg-zinc-100 inline-flex items-center justify-center cursor-pointer select-none"
              >
                <Unlink className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Cancel link edit"
              onClick={() => setEditingLink(false)}
              className="studio-pressable size-8 rounded-lg text-zinc-500 hover:bg-zinc-100 inline-flex items-center justify-center cursor-pointer select-none"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-0.5">
            {(
              [
                {
                  label: "Bold",
                  active: marks.bold,
                  icon: Bold,
                  action: () => editor.chain().focus().toggleBold().run(),
                },
                {
                  label: "Italic",
                  active: marks.italic,
                  icon: Italic,
                  action: () => editor.chain().focus().toggleItalic().run(),
                },
                {
                  label: "Strikethrough",
                  active: marks.strike,
                  icon: Strikethrough,
                  action: () => editor.chain().focus().toggleStrike().run(),
                },
                {
                  label: "Inline code",
                  active: marks.code,
                  icon: Code,
                  action: () =>
                    editor.chain().focus().toggleMark("code").run(),
                },
                {
                  label: "Highlight",
                  active: marks.highlight,
                  icon: Highlighter,
                  action: () => editor.chain().focus().toggleHighlight().run(),
                },
                {
                  label: "Muted text",
                  active: marks.muted,
                  icon: EyeOff,
                  action: () =>
                    editor.chain().focus().toggleMark("muted").run(),
                },
              ] as const
            ).map(({ label, active, icon: Icon, action }) => (
              <button
                key={label}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={action}
                className={cn(
                  "studio-pressable size-8 rounded-lg inline-flex items-center justify-center cursor-pointer select-none",
                  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900",
                  active
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100",
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
              </button>
            ))}

            <span
              aria-hidden="true"
              className="w-px h-4 bg-zinc-200 mx-0.5"
            />

            <button
              type="button"
              title="Link"
              aria-label="Link"
              aria-pressed={marks.link}
              onMouseDown={(e) => e.preventDefault()}
              onClick={openLinkInput}
              className={cn(
                "studio-pressable size-8 rounded-lg inline-flex items-center justify-center cursor-pointer select-none",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900",
                marks.link
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100",
              )}
            >
              <Link2 className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
        {hrefError ? (
          <p className="px-1.5 text-xs text-red-600">{hrefError}</p>
        ) : null}
      </div>
    </BubbleMenu>
  );
}
