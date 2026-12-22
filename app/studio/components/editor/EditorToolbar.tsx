"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  Check,
  Code,
  Code2,
  EyeOff,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquareQuote,
  Quote,
  Redo2,
  Undo2,
  Unlink,
  X,
} from "lucide-react";

import { isSafeHref } from "@/app/lib/content/markdown";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export type EditorMode = "visual" | "mdx";

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
  className,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => {
        // Preserve editor text selection when clicking toolbar buttons
        e.preventDefault();
      }}
      onClick={onClick}
      className={cn(
        "studio-pressable shrink-0 inline-flex items-center justify-center min-w-9 md:min-w-7 min-h-11 md:min-h-8 px-2 md:px-1.5 rounded-lg text-xs font-medium cursor-pointer select-none",
        "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900",
        "disabled:opacity-40 disabled:pointer-events-none",
        active
          ? "bg-zinc-900 text-white"
          : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return (
    <span
      aria-hidden="true"
      className="shrink-0 w-px h-4 bg-zinc-200 mx-0.5"
    />
  );
}

export function EditorToolbar({
  editor,
  mode,
  visualDisabled = false,
  onModeChange,
  onInsertImage,
}: {
  editor: Editor | null;
  mode: EditorMode;
  visualDisabled?: boolean;
  onModeChange: (nextMode: EditorMode) => void;
  onInsertImage: () => void;
}) {
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState("");

  const state = useEditorState({
    editor,
    selector: (ctx) => {
      const ed = ctx.editor;
      if (!ed) {
        return {
          paragraph: false,
          h1: false,
          h2: false,
          h3: false,
          bold: false,
          italic: false,
          code: false,
          highlight: false,
          muted: false,
          link: false,
          linkHref: "",
          blockquote: false,
          bulletList: false,
          orderedList: false,
          callout: false,
          codeBlock: false,
          canUndo: false,
          canRedo: false,
        };
      }
      return {
        paragraph: ed.isActive("paragraph") && !ed.isActive("callout"),
        h1: ed.isActive("heading", { level: 1 }),
        h2: ed.isActive("heading", { level: 2 }),
        h3: ed.isActive("heading", { level: 3 }),
        bold: ed.isActive("bold"),
        italic: ed.isActive("italic"),
        code: ed.isActive("code"),
        highlight: ed.isActive("highlight"),
        muted: ed.isActive("muted"),
        link: ed.isActive("link"),
        linkHref:
          typeof ed.getAttributes("link").href === "string"
            ? ed.getAttributes("link").href
            : "",
        blockquote: ed.isActive("blockquote"),
        bulletList: ed.isActive("bulletList"),
        orderedList: ed.isActive("orderedList"),
        callout: ed.isActive("callout"),
        codeBlock: ed.isActive("codeBlock"),
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
      };
    },
  });

  const controlsDisabled = mode !== "visual" || !editor;

  function openLinkBar() {
    if (!editor) return;
    setLinkUrl(state?.linkHref || "https://");
    setLinkError("");
    setLinkBarOpen(true);
  }

  function applyLink(e: FormEvent) {
    e.preventDefault();
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkBarOpen(false);
      return;
    }
    if (!isSafeHref(trimmed)) {
      setLinkError("Use https://, http://, mailto:, /, or # URLs only.");
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: trimmed })
      .run();
    setLinkBarOpen(false);
    setLinkError("");
  }

  return (
    <div className="sticky top-[calc(7.05rem+env(safe-area-inset-top,0px))] md:top-14 z-15 bg-white/95 backdrop-blur-xs border-b border-zinc-200">
      <div className="px-4 sm:px-5 py-1.5 flex items-center justify-between gap-2">
        <div
          role="toolbar"
          aria-label="Formatting toolbar"
          className="flex items-center gap-0.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0"
        >
          {/* Block levels */}
          <ToolbarButton
            label="Paragraph"
            active={Boolean(state?.paragraph)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().setParagraph().run()}
            className="font-mono"
          >
            P
          </ToolbarButton>
          <ToolbarButton
            label="Heading 1"
            active={Boolean(state?.h1)}
            disabled={controlsDisabled}
            onClick={() =>
              editor?.chain().focus().toggleHeading({ level: 1 }).run()
            }
            className="font-mono"
          >
            H1
          </ToolbarButton>
          <ToolbarButton
            label="Heading 2"
            active={Boolean(state?.h2)}
            disabled={controlsDisabled}
            onClick={() =>
              editor?.chain().focus().toggleHeading({ level: 2 }).run()
            }
            className="font-mono"
          >
            H2
          </ToolbarButton>
          <ToolbarButton
            label="Heading 3"
            active={Boolean(state?.h3)}
            disabled={controlsDisabled}
            onClick={() =>
              editor?.chain().focus().toggleHeading({ level: 3 }).run()
            }
            className="font-mono"
          >
            H3
          </ToolbarButton>

          <Divider />

          {/* Inline marks */}
          <ToolbarButton
            label="Bold"
            active={Boolean(state?.bold)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <Bold className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Italic"
            active={Boolean(state?.italic)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <Italic className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Inline code"
            active={Boolean(state?.code)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleMark("code").run()}
          >
            <Code className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Highlight"
            active={Boolean(state?.highlight)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleHighlight().run()}
          >
            <Highlighter className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Muted text"
            active={Boolean(state?.muted)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleMark("muted").run()}
          >
            <EyeOff className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Link"
            active={Boolean(state?.link) || linkBarOpen}
            disabled={controlsDisabled}
            onClick={() => {
              if (linkBarOpen) {
                setLinkBarOpen(false);
              } else {
                openLinkBar();
              }
            }}
          >
            <Link2 className="size-3.5" aria-hidden="true" />
          </ToolbarButton>

          <Divider />

          {/* Block inserts */}
          <ToolbarButton
            label="Blockquote"
            active={Boolean(state?.blockquote)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Bullet list"
            active={Boolean(state?.bulletList)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            <List className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Ordered list"
            active={Boolean(state?.orderedList)}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Insert callout"
            active={Boolean(state?.callout)}
            disabled={controlsDisabled}
            onClick={() =>
              editor
                ?.chain()
                .focus()
                .insertContent({
                  type: "callout",
                  attrs: { icon: "💡", color: "yellow_background" },
                  content: [{ type: "paragraph" }],
                })
                .run()
            }
          >
            <MessageSquareQuote className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Code block"
            active={Boolean(state?.codeBlock)}
            disabled={controlsDisabled}
            onClick={() =>
              editor
                ?.chain()
                .focus()
                .toggleNode("codeBlock", "paragraph", { language: "text" })
                .run()
            }
          >
            <Code2 className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Insert image"
            disabled={!editor && mode === "visual"}
            onClick={onInsertImage}
            className="text-accent hover:text-accent hover:bg-emerald-50 gap-1 px-2"
          >
            <ImagePlus className="size-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Image</span>
          </ToolbarButton>

          <Divider />

          {/* History */}
          <ToolbarButton
            label="Undo"
            disabled={controlsDisabled || !state?.canUndo}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            <Undo2 className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label="Redo"
            disabled={controlsDisabled || !state?.canRedo}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            <Redo2 className="size-3.5" aria-hidden="true" />
          </ToolbarButton>
        </div>

        {/* Visual | MDX Mode Switcher */}
        <div className="shrink-0 pl-2 border-l border-zinc-200">
          <Tabs
            value={mode}
            onValueChange={(value) => {
              if (value === "visual" || value === "mdx") {
                setLinkBarOpen(false);
                onModeChange(value);
              }
            }}
          >
            <TabsList aria-label="Editor mode" className="h-9 md:h-8 p-0.5">
              <TabsTrigger
                value="visual"
                disabled={visualDisabled}
                className="min-h-8 md:min-h-7 px-2.5 py-1 text-xs"
              >
                Visual
              </TabsTrigger>
              <TabsTrigger
                value="mdx"
                className="min-h-8 md:min-h-7 px-2.5 py-1 text-xs font-mono"
              >
                MDX
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {/* Inline URL editor when Link is triggered from toolbar */}
      {linkBarOpen && mode === "visual" ? (
        <form
          onSubmit={applyLink}
          className="px-4 sm:px-5 py-2 border-t border-zinc-100 bg-zinc-50/80 flex flex-wrap items-center gap-2"
        >
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              setLinkError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setLinkBarOpen(false);
              }
            }}
            placeholder="https://example.com or /articles/..."
            aria-label="Link URL"
            autoFocus
            className="flex-1 min-w-44 min-h-9 md:min-h-8 px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-base md:text-xs font-mono text-zinc-900 focus-visible:outline-2 focus-visible:outline-zinc-900"
          />
          <button
            type="submit"
            className="studio-pressable inline-flex items-center gap-1 min-h-9 md:min-h-8 px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-xs font-medium cursor-pointer select-none"
          >
            <Check className="size-3.5" aria-hidden="true" />
            <span>Apply</span>
          </button>
          {state?.link ? (
            <button
              type="button"
              onClick={() => {
                editor?.chain().focus().extendMarkRange("link").unsetLink().run();
                setLinkBarOpen(false);
              }}
              className="studio-pressable inline-flex items-center gap-1 min-h-9 md:min-h-8 px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 text-xs font-medium cursor-pointer select-none"
            >
              <Unlink className="size-3.5" aria-hidden="true" />
              <span>Remove</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setLinkBarOpen(false)}
            aria-label="Close link editor"
            className="studio-pressable inline-flex items-center justify-center size-9 md:size-8 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 cursor-pointer select-none"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
          {linkError ? (
            <p className="w-full text-xs text-red-600">{linkError}</p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
