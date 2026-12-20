"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import { EditorContent, useEditor } from "@tiptap/react";

import {
  markdownToTiptapDoc,
  tiptapDocToMarkdown,
  type TiptapDoc,
} from "@/app/lib/studio/mdx-tiptap";
import { Textarea } from "@/components/ui/textarea";
import {
  EditorNodeActionsContext,
  type ReplaceImagePayload,
} from "./EditorContext";
import { EditorBubbleMenu } from "./EditorBubbleMenu";
import { EditorToolbar, type EditorMode } from "./EditorToolbar";
import { createArticleExtensions } from "./extensions";

export interface ArticleWysiwygCanvasHandle {
  insertImage: (src: string, alt: string) => void;
}

interface ArticleWysiwygCanvasProps {
  /** Current Markdown/MDX body string from `drafts[activeLocale].body`. */
  body: string;
  /**
   * Changes only when external state replaces the document (load, locale switch,
   * save, or switching MDX -> Visual). Prevents false dirty triggers on hydration.
   */
  docKey: string;
  mode: EditorMode;
  visualDisabled?: boolean;
  onModeChange: (nextMode: EditorMode) => void;
  placeholder: string;
  onChange: (nextBody: string) => void;
  onRequestInsertImage: () => void;
  onRequestReplaceImage: (payload: ReplaceImagePayload) => void;
}

export const ArticleWysiwygCanvas = forwardRef<
  ArticleWysiwygCanvasHandle,
  ArticleWysiwygCanvasProps
>(function ArticleWysiwygCanvas(
  {
    body,
    docKey,
    mode,
    visualDisabled = false,
    onModeChange,
    placeholder,
    onChange,
    onRequestInsertImage,
    onRequestReplaceImage,
  },
  ref,
) {
  const mdxTextareaRef = useRef<HTMLTextAreaElement>(null);
  const isHydratingRef = useRef(false);
  const lastAppliedDocKeyRef = useRef(docKey);
  const prevModeRef = useRef<EditorMode>(mode);
  const lastKnownMarkdownRef = useRef(body);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const initialContent = useMemo(() => markdownToTiptapDoc(body), // eslint-disable-next-line react-hooks/exhaustive-deps
  []);

  const extensions = useMemo(
    () => createArticleExtensions(placeholder),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const editor = useEditor({
    extensions,
    content: initialContent,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "studio-article-prose outline-none min-h-[360px]",
        "aria-label": "Article Body Editor",
        spellcheck: "true",
      },
    },
    onUpdate({ editor: ed, transaction }) {
      if (isHydratingRef.current || !transaction.docChanged) return;
      const nextMarkdown = tiptapDocToMarkdown(ed.getJSON() as TiptapDoc);
      if (nextMarkdown === lastKnownMarkdownRef.current) return;
      lastKnownMarkdownRef.current = nextMarkdown;
      onChangeRef.current(nextMarkdown);
    },
  });

  // Sync external document replacements (locale switch, article reload, MDX -> Visual)
  // without ever firing onUpdate or marking the article dirty.
  useEffect(() => {
    const modeBecameVisual = mode === "visual" && prevModeRef.current !== "visual";
    prevModeRef.current = mode;

    if (!editor || mode !== "visual") return;
    if (lastAppliedDocKeyRef.current === docKey && !modeBecameVisual) return;
    lastAppliedDocKeyRef.current = docKey;
    lastKnownMarkdownRef.current = body;

    isHydratingRef.current = true;
    try {
      editor.commands.setContent(markdownToTiptapDoc(body), {
        emitUpdate: false,
      });
      editor.commands.setTextSelection(1);
    } finally {
      isHydratingRef.current = false;
    }
  }, [editor, docKey, body, mode]);

  // Keep lastKnownMarkdownRef synced while typing in MDX source mode
  useEffect(() => {
    if (mode === "mdx") {
      lastKnownMarkdownRef.current = body;
    }
  }, [mode, body]);

  useImperativeHandle(
    ref,
    () => ({
      insertImage(src: string, alt: string) {
        if (mode === "visual" && editor) {
          editor
            .chain()
            .focus()
            .insertContent({
              type: "localImage",
              attrs: { src, alt, maxWidth: null },
            })
            .run();
          return;
        }
        const safeAlt = alt.replace(/\r?\n/g, " ").replace(/"/g, "&quot;");
        const snippet = `\n<LocalImage src="${src}" alt="${safeAlt}" />\n`;
        const el = mdxTextareaRef.current;
        if (!el) {
          onChange(body ? `${body}\n\n${snippet.trim()}` : snippet.trim());
          return;
        }
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const next = body.slice(0, start) + snippet + body.slice(end);
        onChange(next);
        requestAnimationFrame(() => {
          el.focus();
          const cursor = start + snippet.length;
          el.setSelectionRange(cursor, cursor);
        });
      },
    }),
    [mode, editor, body, onChange],
  );

  const nodeActionsValue = useMemo(
    () => ({ requestReplaceImage: onRequestReplaceImage }),
    [onRequestReplaceImage],
  );

  return (
    <EditorNodeActionsContext.Provider value={nodeActionsValue}>
      <EditorToolbar
        editor={editor}
        mode={mode}
        visualDisabled={visualDisabled}
        onModeChange={onModeChange}
        onInsertImage={onRequestInsertImage}
      />

      {mode === "visual" ? (
        <div className="px-5 sm:px-10 pt-4 pb-10">
          <div className="max-w-[780px] mx-auto">
            {editor ? <EditorBubbleMenu editor={editor} /> : null}
            <EditorContent editor={editor} />
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-6">
          <Textarea
            id="article-body"
            ref={mdxTextareaRef}
            value={body}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Tulis artikel dalam Markdown / MDX di sini…"
            aria-label="Article Markdown Body"
            spellCheck
            className="min-h-[460px] sm:min-h-[600px] p-4 sm:p-5 font-mono text-base md:text-sm rounded-xl border-zinc-200 bg-zinc-50/60 focus:bg-white"
          />
        </div>
      )}
    </EditorNodeActionsContext.Provider>
  );
});
