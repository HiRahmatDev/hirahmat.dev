"use client";

import {
  Mark,
  Node,
  ReactNodeViewRenderer,
  markInputRule,
  markPasteRule,
  mergeAttributes,
  textblockTypeInputRule,
} from "@tiptap/react";
import Highlight from "@tiptap/extension-highlight";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";

import { isSafeHref } from "@/app/lib/content/markdown";
import { CalloutView } from "./CalloutView";
import { CodeBlockView } from "./CodeBlockView";
import { LocalImageView } from "./LocalImageView";
import { LocalVideoView } from "./LocalVideoView";

const CODE_INPUT_REGEX = /(?:^|\s)(`(?!\s+`)((?:[^`]+))`(?!\s+`))$/;
const CODE_PASTE_REGEX = /(?:^|\s)(`(?!\s+`)((?:[^`]+))`(?!\s+`))/g;

/**
 * Custom inline code mark with `excludes: ""` so inline code can coexist with
 * bold, italic, link, highlight, and muted — matching `app/lib/content/markdown.ts`.
 */
export const InlineCodeMark = Mark.create({
  name: "code",
  code: true,
  excludes: "",

  parseHTML() {
    return [{ tag: "code" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["code", mergeAttributes(HTMLAttributes), 0];
  },

  addKeyboardShortcuts() {
    return {
      "Mod-e": () => this.editor.commands.toggleMark(this.name),
    };
  },

  addInputRules() {
    return [
      markInputRule({
        find: CODE_INPUT_REGEX,
        type: this.type,
      }),
    ];
  },

  addPasteRules() {
    return [
      markPasteRule({
        find: CODE_PASTE_REGEX,
        type: this.type,
      }),
    ];
  },
});

export const MutedMark = Mark.create({
  name: "muted",

  parseHTML() {
    return [{ tag: 'span[data-muted="true"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-muted": "true",
        class: "text-gray-500",
      }),
      0,
    ];
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-m": () => this.editor.commands.toggleMark(this.name),
    };
  },
});

function stopMediaNodeEvent({ event }: { event: Event }): boolean {
  return !event.type.startsWith("drag") && event.type !== "drop";
}

export const LocalImageNode = Node.create({
  name: "localImage",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: "" },
      alt: { default: "" },
      maxWidth: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'figure[data-local-image="true"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "figure",
      mergeAttributes(HTMLAttributes, { "data-local-image": "true" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(LocalImageView, {
      stopEvent: stopMediaNodeEvent,
    });
  },
});

export const LocalVideoNode = Node.create({
  name: "localVideo",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: "" },
      poster: { default: null },
      alt: { default: "" },
      maxWidth: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'figure[data-local-video="true"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "figure",
      mergeAttributes(HTMLAttributes, { "data-local-video": "true" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(LocalVideoView, {
      stopEvent: stopMediaNodeEvent,
    });
  },
});

export const CalloutNode = Node.create({
  name: "callout",
  group: "block",
  content: "paragraph+",
  defining: true,

  addAttributes() {
    return {
      icon: { default: "💡" },
      color: { default: "yellow_background" },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout="true"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-callout": "true" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView);
  },
});

const CODE_BLOCK_FENCE_REGEX = /^```([a-zA-Z0-9_-]*)[\s\n]$/;

export const CodeBlockNode = Node.create({
  name: "codeBlock",
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  defining: true,

  addAttributes() {
    return {
      language: { default: "text" },
    };
  },

  parseHTML() {
    return [
      {
        tag: "pre",
        preserveWhitespace: "full",
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["pre", mergeAttributes(HTMLAttributes), ["code", {}, 0]];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Alt-c": () =>
        this.editor.commands.toggleNode(this.name, "paragraph", {
          language: "text",
        }),
      "Mod-Enter": () => {
        if (!this.editor.isActive(this.name)) return false;
        return this.editor.commands.exitCode();
      },
      Backspace: () => {
        const { empty, $anchor } = this.editor.state.selection;
        if (!empty || $anchor.parent.type.name !== this.name) return false;
        if ($anchor.parentOffset === 0 && $anchor.parent.textContent.length === 0) {
          return this.editor.commands.clearNodes();
        }
        return false;
      },
    };
  },

  addInputRules() {
    return [
      textblockTypeInputRule({
        find: CODE_BLOCK_FENCE_REGEX,
        type: this.type,
        getAttributes: (match) => ({
          language: match[1] || "text",
        }),
      }),
    ];
  },
});

export function createArticleExtensions(placeholder: string) {
  return [
    StarterKit.configure({
      link: false,
      code: false,
      codeBlock: false,
      heading: { levels: [1, 2, 3] },
    }),
    InlineCodeMark,
    MutedMark,
    Highlight.configure({ multicolor: false }),
    Link.configure({
      openOnClick: false,
      autolink: true,
      validate: (href) => isSafeHref(href),
      HTMLAttributes: {
        rel: "noopener noreferrer",
      },
    }),
    LocalImageNode,
    LocalVideoNode,
    CalloutNode,
    CodeBlockNode,
    Placeholder.configure({
      placeholder,
      showOnlyWhenEditable: true,
    }),
  ];
}
