import {
  type BlockNode,
  type InlineNode,
  type ListBlockNode,
  isSafeHref,
  isSafeImageSrc,
  isSafeVideoSrc,
  parseLocalVideoLine,
  parseMarkdownBlocks,
} from "@/app/lib/content/markdown";

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export interface TiptapDoc {
  type: "doc";
  content: TiptapNode[];
}

const VALID_CALLOUT_COLORS = new Set([
  "gray_background",
  "brown_background",
  "orange_background",
  "yellow_background",
  "green_background",
  "blue_background",
  "purple_background",
  "pink_background",
  "red_background",
  "yellow",
  "green",
  "blue",
  "gray",
  "red",
]);

const SAFE_CSS_LENGTH = /^\d+(?:\.\d+)?(?:px|%|rem|em|ch|vw)$/;

export function sanitizeCalloutColor(color: unknown): string {
  if (typeof color === "string" && VALID_CALLOUT_COLORS.has(color)) {
    return color;
  }
  return "yellow_background";
}

export function sanitizeMaxWidth(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return SAFE_CSS_LENGTH.test(trimmed) ? trimmed : undefined;
}

function escapeJsxAttr(value: string): string {
  return value
    .replace(/\r?\n/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;");
}

function inlineNodesToTiptap(
  nodes: InlineNode[],
  activeMarks: TiptapMark[] = [],
): TiptapNode[] {
  const out: TiptapNode[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "text":
        if (node.value) {
          out.push(
            activeMarks.length > 0
              ? { type: "text", text: node.value, marks: activeMarks }
              : { type: "text", text: node.value },
          );
        }
        break;
      case "br":
        out.push({ type: "hardBreak" });
        break;
      case "code":
        if (node.value) {
          out.push({
            type: "text",
            text: node.value,
            marks: [...activeMarks, { type: "code" }],
          });
        }
        break;
      case "bold":
        out.push(
          ...inlineNodesToTiptap(node.children, [
            ...activeMarks,
            { type: "bold" },
          ]),
        );
        break;
      case "italic":
        out.push(
          ...inlineNodesToTiptap(node.children, [
            ...activeMarks,
            { type: "italic" },
          ]),
        );
        break;
      case "strikethrough":
        out.push(
          ...inlineNodesToTiptap(node.children, [
            ...activeMarks,
            { type: "strike" },
          ]),
        );
        break;
      case "highlight":
        out.push(
          ...inlineNodesToTiptap(node.children, [
            ...activeMarks,
            { type: "highlight" },
          ]),
        );
        break;
      case "muted":
        out.push(
          ...inlineNodesToTiptap(node.children, [
            ...activeMarks,
            { type: "muted" },
          ]),
        );
        break;
      case "link":
        if (isSafeHref(node.href)) {
          out.push(
            ...inlineNodesToTiptap(node.children, [
              ...activeMarks,
              { type: "link", attrs: { href: node.href } },
            ]),
          );
        } else {
          out.push(...inlineNodesToTiptap(node.children, activeMarks));
        }
        break;
    }
  }

  return out;
}

function paragraphFromInlines(inlines: InlineNode[]): TiptapNode {
  const content = inlineNodesToTiptap(inlines);
  return content.length > 0
    ? { type: "paragraph", content }
    : { type: "paragraph" };
}

function listBlockToTiptap(block: ListBlockNode): TiptapNode {
  return {
    type: block.ordered ? "orderedList" : "bulletList",
    content: block.items.map((item) => {
      const content: TiptapNode[] = [paragraphFromInlines(item.inlines)];
      if (item.children) {
        for (const childList of item.children) {
          content.push(listBlockToTiptap(childList));
        }
      }
      return {
        type: "listItem",
        content,
      };
    }),
  };
}

function blockToTiptap(block: BlockNode): TiptapNode {
  switch (block.type) {
    case "heading": {
      const content = inlineNodesToTiptap(block.inlines);
      return {
        type: "heading",
        attrs: { level: block.level },
        ...(content.length > 0 ? { content } : {}),
      };
    }
    case "paragraph":
      return paragraphFromInlines(block.inlines);
    case "local_image":
      return {
        type: "localImage",
        attrs: {
          src: block.src,
          alt: block.alt,
          maxWidth: block.maxWidth ?? null,
        },
      };
    case "local_video":
      return {
        type: "localVideo",
        attrs: {
          src: block.src,
          poster: block.poster ?? null,
          alt: block.alt,
          maxWidth: block.maxWidth ?? null,
        },
      };
    case "youtube": {
      const startAttr = block.start > 0 ? ` start="${block.start}"` : "";
      return {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: `<YouTube id="${block.videoId}"${startAttr} />`,
          },
        ],
      };
    }
    case "callout": {
      const paragraphs =
        block.paragraphs.length > 0
          ? block.paragraphs.map(paragraphFromInlines)
          : [{ type: "paragraph" }];
      return {
        type: "callout",
        attrs: {
          icon: block.icon,
          color: block.color || "yellow_background",
        },
        content: paragraphs,
      };
    }
    case "blockquote": {
      const paragraphs =
        block.lines.length > 0
          ? block.lines.map(paragraphFromInlines)
          : [{ type: "paragraph" }];
      return {
        type: "blockquote",
        content: paragraphs,
      };
    }
    case "list":
      return listBlockToTiptap(block);
    case "code":
      return {
        type: "codeBlock",
        attrs: { language: block.language || "text" },
        ...(block.code
          ? { content: [{ type: "text", text: block.code }] }
          : {}),
      };
    case "hr":
      return { type: "horizontalRule" };
  }
}

export function markdownToTiptapDoc(markdown: string): TiptapDoc {
  const blocks = parseMarkdownBlocks(markdown);
  if (blocks.length === 0) {
    return {
      type: "doc",
      content: [{ type: "paragraph" }],
    };
  }
  return {
    type: "doc",
    content: blocks.map(blockToTiptap),
  };
}

/* ---------------- Serialization: Tiptap JSON -> Canonical MDX ---------------- */

const MARK_PRIORITY: Record<string, number> = {
  muted: 1,
  highlight: 2,
  link: 3,
  strike: 4,
  bold: 5,
  italic: 6,
  code: 7,
};

function markKey(mark: TiptapMark): string {
  if (mark.type === "link") {
    const href =
      typeof mark.attrs?.href === "string" ? mark.attrs.href.trim() : "";
    return `link:${href}`;
  }
  return mark.type;
}

function getNormalizedMarks(marks?: TiptapMark[]): TiptapMark[] {
  if (!marks || marks.length === 0) return [];
  const seen = new Set<string>();
  const filtered: TiptapMark[] = [];
  for (const m of marks) {
    if (!(m.type in MARK_PRIORITY)) continue;
    if (m.type === "link") {
      const href = typeof m.attrs?.href === "string" ? m.attrs.href.trim() : "";
      if (!isSafeHref(href)) continue;
      const key = `link:${href}`;
      if (seen.has(key)) continue;
      seen.add(key);
      filtered.push({ type: "link", attrs: { href } });
    } else {
      if (seen.has(m.type)) continue;
      seen.add(m.type);
      filtered.push({ type: m.type });
    }
  }
  return filtered;
}

function escapePlainText(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (
      ch === "\\" &&
      i + 1 < text.length &&
      /[*_`~[\]()<>\\=]/.test(text[i + 1])
    ) {
      out += "\\\\";
      continue;
    }
    if (ch === "`") {
      out += "\\`";
      continue;
    }
    if (text.startsWith("<Muted>", i)) {
      out += "\\<Muted>";
      i += 6;
      continue;
    }
    if (text.startsWith("==", i)) {
      out += "\\==";
      i += 1;
      continue;
    }
    if (text.startsWith("~~", i)) {
      out += "\\~~";
      i += 1;
      continue;
    }
    if (ch === "*") {
      out += "\\*";
      continue;
    }
    if (ch === "[") {
      // Escape only if this could start a [label](url) link
      const closeBracket = text.indexOf("]", i + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === "(") {
        out += "\\[";
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function serializeCodeSpan(value: string): string {
  if (value.includes("`")) {
    return `\`\`${value}\`\``;
  }
  return `\`${value}\``;
}

function sanitizeHrefForMarkdown(href: string): string {
  let out = href.trim().replace(/\s+/g, "%20");
  // Ensure parentheses stay balanced for parseInlineMarkdown's findBalancedParenEnd
  let depth = 0;
  let balanced = true;
  for (const ch of out) {
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth < 0) {
        balanced = false;
        break;
      }
    }
  }
  if (!balanced || depth !== 0) {
    out = out.replace(/\(/g, "%28").replace(/\)/g, "%29");
  }
  return out;
}

interface InlineRun {
  kind: "text" | "br";
  text: string;
  marks: TiptapMark[];
}

function flattenInlineRuns(
  nodes: TiptapNode[] | undefined,
  allowHardBreak: boolean,
): InlineRun[] {
  if (!nodes || nodes.length === 0) return [];
  const runs: InlineRun[] = [];
  for (const node of nodes) {
    if (node.type === "text") {
      const text = node.text ?? "";
      if (!text) continue;
      runs.push({
        kind: "text",
        text,
        marks: getNormalizedMarks(node.marks),
      });
    } else if (node.type === "hardBreak") {
      if (allowHardBreak) {
        runs.push({ kind: "br", text: "\n", marks: [] });
      } else {
        runs.push({ kind: "text", text: " ", marks: [] });
      }
    }
  }
  return runs;
}

function runHasMark(run: InlineRun, key: string): boolean {
  return run.marks.some((m) => markKey(m) === key);
}

function stripMark(run: InlineRun, key: string): InlineRun {
  return {
    ...run,
    marks: run.marks.filter((m) => markKey(m) !== key),
  };
}

function serializeRuns(runs: InlineRun[]): string {
  let out = "";
  let i = 0;

  while (i < runs.length) {
    const run = runs[i];
    if (run.kind === "br") {
      out += "\n";
      i++;
      continue;
    }

    if (run.marks.length === 0) {
      out += escapePlainText(run.text);
      i++;
      continue;
    }

    // Inline code is always leaf-level in markdown.ts (cannot contain nested formatting)
    if (run.marks.length === 1 && run.marks[0].type === "code") {
      out += serializeCodeSpan(run.text);
      i++;
      continue;
    }

    // Choose the outer mark with the longest contiguous run from index i.
    // Tie-break by canonical priority (muted > highlight > link > strike > bold > italic > code).
    // Never choose `code` as an outer wrapper when other marks exist on the same run.
    const candidates = run.marks.filter((m) => m.type !== "code");
    let chosen = candidates[0] ?? run.marks[0];
    let bestSpan = 0;

    for (const candidate of candidates) {
      const key = markKey(candidate);
      let end = i + 1;
      while (
        end < runs.length &&
        runs[end].kind === "text" &&
        runHasMark(runs[end], key)
      ) {
        end++;
      }
      const span = end - i;
      const chosenPrio = MARK_PRIORITY[chosen.type] ?? 99;
      const candPrio = MARK_PRIORITY[candidate.type] ?? 99;

      if (span > bestSpan || (span === bestSpan && candPrio < chosenPrio)) {
        bestSpan = span;
        chosen = candidate;
      }
    }

    const chosenKey = markKey(chosen);
    let spanEnd = i + Math.max(1, bestSpan);

    // Special guard: in parseInlineMarkdown, `**a*b***` mis-parses because `indexOf("**")`
    // hits the closing `*` of italic plus the first `*` of bold. If a bold span > 1 ends
    // on a run that also has italic, close bold before the trailing italic+bold run so
    // `**a*****b***` -> wait: `**a**` followed by `***b***` parses cleanly only if separated,
    // or shrink to exclude trailing italic run only when `spanEnd - i > 1`.
    if (
      chosen.type === "bold" &&
      spanEnd - i > 1 &&
      runHasMark(runs[spanEnd - 1], "italic") &&
      !runHasMark(runs[i], "italic")
    ) {
      while (spanEnd - 1 > i && runHasMark(runs[spanEnd - 1], "italic")) {
        spanEnd--;
      }
    }

    const groupRuns = runs
      .slice(i, spanEnd)
      .map((r) => stripMark(r, chosenKey));

    // Special case: bold + italic spanning the exact same group -> `***...***`
    if (
      chosen.type === "bold" &&
      groupRuns.every((r) => runHasMark(r, "italic"))
    ) {
      const innerRuns = groupRuns.map((r) => stripMark(r, "italic"));
      const inner = serializeRuns(innerRuns);
      out += `***${inner}***`;
      i = spanEnd;
      continue;
    }

    const inner = serializeRuns(groupRuns);

    switch (chosen.type) {
      case "muted":
        out += `<Muted>${inner}</Muted>`;
        break;
      case "highlight":
        out += `==${inner}==`;
        break;
      case "link": {
        const href =
          typeof chosen.attrs?.href === "string"
            ? sanitizeHrefForMarkdown(chosen.attrs.href)
            : "";
        out += href ? `[${inner}](${href})` : inner;
        break;
      }
      case "strike":
        out += `~~${inner}~~`;
        break;
      case "bold":
        out += `**${inner}**`;
        break;
      case "italic": {
        // parseInlineMarkdown requires non-space right after opening `*` and before closing `*`
        const leadMatch = inner.match(/^(\s*)/);
        const trailMatch = inner.match(/(\s*)$/);
        const lead = leadMatch ? leadMatch[1] : "";
        const trail = trailMatch ? trailMatch[1] : "";
        const core = inner.slice(lead.length, inner.length - trail.length);
        out += core ? `${lead}*${core}*${trail}` : inner;
        break;
      }
      case "code":
        out += serializeCodeSpan(inner);
        break;
      default:
        out += inner;
    }

    i = spanEnd;
  }

  return out;
}

function serializeInlines(
  nodes: TiptapNode[] | undefined,
  allowHardBreak = true,
): string {
  const runs = flattenInlineRuns(nodes, allowHardBreak);
  return serializeRuns(runs);
}

function serializeList(node: TiptapNode, depth: number): string {
  const ordered = node.type === "orderedList";
  const items = node.content ?? [];
  const indent = "  ".repeat(depth);
  const lines: string[] = [];

  items.forEach((item, index) => {
    if (item.type !== "listItem") return;
    const children = item.content ?? [];
    const marker = ordered ? `${index + 1}. ` : "- ";

    const textParts: string[] = [];
    const nestedLists: TiptapNode[] = [];

    for (const child of children) {
      if (child.type === "bulletList" || child.type === "orderedList") {
        nestedLists.push(child);
      } else if (child.type === "paragraph") {
        const text = serializeInlines(child.content, false).trim();
        if (text) textParts.push(text);
      } else {
        const fallback = serializeBlock(child).replace(/\n+/g, " ").trim();
        if (fallback) textParts.push(fallback);
      }
    }

    lines.push(`${indent}${marker}${textParts.join(" ")}`.trimEnd());

    for (const nested of nestedLists) {
      const serializedNested = serializeList(nested, depth + 1);
      if (serializedNested) {
        lines.push(serializedNested);
      }
    }
  });

  return lines.join("\n");
}

function serializeBlock(node: TiptapNode): string {
  switch (node.type) {
    case "heading": {
      const rawLevel = Number(node.attrs?.level ?? 1);
      const level = Number.isFinite(rawLevel)
        ? Math.min(3, Math.max(1, Math.round(rawLevel)))
        : 1;
      const text = serializeInlines(node.content, false).trim();
      if (!text) return "";
      return `${"#".repeat(level)} ${text}`;
    }

    case "paragraph": {
      const text = serializeInlines(node.content, true);
      // Trim only leading/trailing spaces on single-line blank paragraphs
      return text.trim().length === 0 ? "" : text;
    }

    case "localImage": {
      const src =
        typeof node.attrs?.src === "string" ? node.attrs.src.trim() : "";
      if (!isSafeImageSrc(src)) return "";
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      const maxWidth = sanitizeMaxWidth(node.attrs?.maxWidth);
      const attrs = [
        `src="${escapeJsxAttr(src)}"`,
        `alt="${escapeJsxAttr(alt)}"`,
      ];
      if (maxWidth) {
        attrs.push(`maxWidth="${escapeJsxAttr(maxWidth)}"`);
      }
      return `<LocalImage ${attrs.join(" ")} />`;
    }

    case "localVideo": {
      const src =
        typeof node.attrs?.src === "string" ? node.attrs.src.trim() : "";
      if (!isSafeVideoSrc(src)) return "";
      const rawPoster =
        typeof node.attrs?.poster === "string" ? node.attrs.poster.trim() : "";
      const poster =
        rawPoster && isSafeImageSrc(rawPoster) ? rawPoster : undefined;
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      const maxWidth = sanitizeMaxWidth(node.attrs?.maxWidth);
      const attrs = [`src="${escapeJsxAttr(src)}"`];
      if (poster) {
        attrs.push(`poster="${escapeJsxAttr(poster)}"`);
      }
      attrs.push(`alt="${escapeJsxAttr(alt)}"`);
      if (maxWidth) {
        attrs.push(`maxWidth="${escapeJsxAttr(maxWidth)}"`);
      }
      return `<LocalVideo ${attrs.join(" ")} />`;
    }

    case "callout": {
      const icon =
        typeof node.attrs?.icon === "string" ? node.attrs.icon.trim() : "";
      const color = sanitizeCalloutColor(node.attrs?.color);
      const attrParts: string[] = [];
      if (icon) attrParts.push(`icon="${escapeJsxAttr(icon)}"`);
      attrParts.push(`color="${escapeJsxAttr(color)}"`);

      const innerParagraphs = (node.content ?? [])
        .map((child) => {
          if (child.type === "paragraph") {
            return serializeInlines(child.content, true).trim();
          }
          return serializeBlock(child).trim();
        })
        .filter((p) => p.length > 0);

      const body = innerParagraphs.join("\n\n");
      return `<Callout ${attrParts.join(" ")}>\n${body}\n</Callout>`;
    }

    case "blockquote": {
      const quoteLines: string[] = [];
      for (const child of node.content ?? []) {
        if (child.type === "paragraph") {
          const text = serializeInlines(child.content, true);
          for (const line of text.split("\n")) {
            quoteLines.push(line ? `> ${line}` : ">");
          }
        } else {
          const fallback = serializeBlock(child);
          for (const line of fallback.split("\n")) {
            quoteLines.push(line ? `> ${line}` : ">");
          }
        }
      }
      if (quoteLines.length === 0) return "";
      return quoteLines.join("\n");
    }

    case "bulletList":
    case "orderedList":
      return serializeList(node, 0);

    case "codeBlock": {
      const rawLang =
        typeof node.attrs?.language === "string"
          ? node.attrs.language.trim()
          : "";
      const safeLang = rawLang.replace(/[^a-zA-Z0-9_-]/g, "") || "text";
      const code = (node.content ?? [])
        .map((c) => (c.type === "text" ? (c.text ?? "") : ""))
        .join("");
      let maxBacktickRun = 0;
      for (const match of code.matchAll(/`+/g)) {
        if (match[0].length > maxBacktickRun) {
          maxBacktickRun = match[0].length;
        }
      }
      const fence = "`".repeat(Math.max(3, maxBacktickRun + 1));
      return `${fence}${safeLang}\n${code}\n${fence}`;
    }

    case "horizontalRule":
      return "---";

    default:
      return "";
  }
}

export function tiptapDocToMarkdown(doc: TiptapDoc): string {
  const blocks = (doc.content ?? [])
    .map(serializeBlock)
    .filter((block) => block.length > 0);

  return blocks.join("\n\n");
}

function deepEqualAst(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    typeof a !== typeof b ||
    a === null ||
    b === null ||
    typeof a !== "object"
  ) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (!deepEqualAst(a[i], b[i])) return false;
    }
    return true;
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA).filter((k) => objA[k] !== undefined);
  const keysB = Object.keys(objB).filter((k) => objB[k] !== undefined);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!(key in objB)) return false;
    if (!deepEqualAst(objA[key], objB[key])) return false;
  }
  return true;
}

const DROPPED_LOCAL_IMAGE_RE =
  /^<LocalImage\s+src="([^"]+)"\s+alt="([^"]*)"(?:\s+maxWidth="([^"]+)")?\s*\/>$/;
const DROPPED_MD_IMAGE_RE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
const RAW_MDX_BLOCK_RE = /^<([A-Z][A-Za-z0-9]*)\b/;
const VALID_CALLOUT_OPEN_RE =
  /^<Callout(?:\s+icon="([^"]*)")?(?:\s+color="([^"]*)")?\s*>$/;

function hasUnsupportedOrDroppedSyntax(markdown: string): boolean {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let inFenceLen = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (inFenceLen > 0) {
      if (new RegExp(`^\`{${inFenceLen},}\\s*$`).test(trimmed)) {
        inFenceLen = 0;
      }
      continue;
    }

    const fenceOpen = trimmed.match(/^(`{3,})([a-zA-Z0-9_-]*)\s*$/);
    if (fenceOpen) {
      inFenceLen = fenceOpen[1].length;
      continue;
    }

    if (!trimmed) continue;

    // Dropped <LocalImage> with unsafe src
    const localImg = trimmed.match(DROPPED_LOCAL_IMAGE_RE);
    if (localImg) {
      const src = localImg[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
      if (!isSafeImageSrc(src)) return true;
      continue;
    }

    // Valid or dropped <LocalVideo>
    if (trimmed.startsWith("<LocalVideo")) {
      const localVideo = parseLocalVideoLine(trimmed);
      if (!localVideo.matched || !localVideo.block) return true;
      continue;
    }

    // Dropped standard Markdown image with unsafe src
    const mdImg = trimmed.match(DROPPED_MD_IMAGE_RE);
    if (mdImg) {
      if (!isSafeImageSrc(mdImg[2])) return true;
      continue;
    }

    // Unsupported raw MDX/JSX block tag (anything other than valid <Callout>, <LocalImage>, or inline <Muted>)
    const jsxTag = trimmed.match(RAW_MDX_BLOCK_RE);
    if (jsxTag) {
      const tagName = jsxTag[1];
      if (tagName === "Muted") {
        // Inline <Muted> is supported
      } else if (tagName === "Callout") {
        if (!VALID_CALLOUT_OPEN_RE.test(trimmed)) return true;
      } else {
        // Unrecognized component (e.g. <CustomChart />) or malformed <LocalImage ...>
        return true;
      }
    }

    // Unsafe Markdown link syntax `[label](unsafeHref)` outside inline code
    const strippedCode = trimmed.replace(/``[^`]*``|`[^`]*`/g, "");
    for (const match of strippedCode.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
      if (!isSafeHref(match[1])) return true;
    }
  }

  return false;
}

/**
 * Returns `true` when converting `body` through Tiptap JSON and back to MDX
 * would drop or alter document structure or unsupported raw syntax.
 * Used by Studio's ArticleEditor to keep affected locales in safe MDX mode.
 */
export function hasLossyRoundTrip(body: string): boolean {
  if (!body.trim()) return false;
  if (hasUnsupportedOrDroppedSyntax(body)) return true;

  const originalAst = parseMarkdownBlocks(body);
  const roundTripped = tiptapDocToMarkdown(markdownToTiptapDoc(body));
  const roundTrippedAst = parseMarkdownBlocks(roundTripped);

  return !deepEqualAst(originalAst, roundTrippedAst);
}
