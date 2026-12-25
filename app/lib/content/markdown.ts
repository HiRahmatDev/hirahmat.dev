import type { TOCItem } from "./types";

export type InlineNode =
  | { type: "text"; value: string }
  | { type: "br" }
  | { type: "code"; value: string }
  | { type: "bold"; children: InlineNode[] }
  | { type: "italic"; children: InlineNode[] }
  | { type: "strikethrough"; children: InlineNode[] }
  | { type: "highlight"; children: InlineNode[] }
  | { type: "muted"; children: InlineNode[] }
  | { type: "link"; href: string; children: InlineNode[] };

export interface ListItemNode {
  inlines: InlineNode[];
  children?: ListBlockNode[];
}

export interface ListBlockNode {
  type: "list";
  ordered: boolean;
  items: ListItemNode[];
}

export type BlockNode =
  | {
      type: "heading";
      level: 1 | 2 | 3;
      plainText: string;
      inlines: InlineNode[];
    }
  | { type: "paragraph"; inlines: InlineNode[] }
  | { type: "local_image"; src: string; alt: string; maxWidth?: string }
  | {
      type: "local_video";
      src: string;
      poster?: string;
      alt: string;
      maxWidth?: string;
    }
  | { type: "youtube"; videoId: string; start: number }
  | {
      type: "callout";
      icon: string;
      color: string;
      paragraphs: InlineNode[][];
    }
  | { type: "blockquote"; lines: InlineNode[][] }
  | ListBlockNode
  | { type: "code"; language: string; code: string }
  | { type: "hr" };

export function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return false;
  // Protocol-relative ("//host", "/\\host") hrefs would leave the site.
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return false;
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

export function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return false;
  if (trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const SAFE_VIDEO_SRC_RE = /^\/(?:images|content)\/[A-Za-z0-9._-]+\.(?:mp4|webm)$/i;
const SAFE_CSS_LENGTH_RE = /^\d+(?:\.\d+)?(?:px|%|rem|em|ch|vw)$/;

export function isSafeVideoSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed || trimmed.includes("..")) return false;
  return SAFE_VIDEO_SRC_RE.test(trimmed);
}

export function isSafeCssLength(value: string): boolean {
  return SAFE_CSS_LENGTH_RE.test(value.trim());
}

function findBalancedParenEnd(text: string, openParenIdx: number): number {
  let depth = 0;
  for (let i = openParenIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingBracketEnd(text: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function parseInlineMarkdown(input: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let i = 0;
  let buffer = "";

  const flush = () => {
    if (buffer) {
      nodes.push({ type: "text", value: buffer });
      buffer = "";
    }
  };

  while (i < input.length) {
    const ch = input[i];

    // Newline -> explicit line break
    if (ch === "\n") {
      flush();
      nodes.push({ type: "br" });
      i++;
      continue;
    }

    // Backslash escape for markdown punctuation
    if (ch === "\\" && i + 1 < input.length && /[*_`~[\]()<>\\=]/.test(input[i + 1])) {
      buffer += input[i + 1];
      i += 2;
      continue;
    }

    // Inline code (`...` or ``...``)
    if (ch === "`") {
      const tickLen = input.startsWith("``", i) ? 2 : 1;
      const delim = tickLen === 2 ? "``" : "`";
      const endIdx = input.indexOf(delim, i + tickLen);
      if (endIdx !== -1 && endIdx > i + tickLen) {
        flush();
        nodes.push({
          type: "code",
          value: input.slice(i + tickLen, endIdx),
        });
        i = endIdx + tickLen;
        continue;
      }
    }

    // <Muted>...</Muted>
    if (input.startsWith("<Muted>", i)) {
      const closeIdx = input.indexOf("</Muted>", i + 7);
      if (closeIdx !== -1) {
        flush();
        nodes.push({
          type: "muted",
          children: parseInlineMarkdown(input.slice(i + 7, closeIdx)),
        });
        i = closeIdx + 8;
        continue;
      }
    }

    // Highlight ==...==
    if (input.startsWith("==", i)) {
      const closeIdx = input.indexOf("==", i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flush();
        nodes.push({
          type: "highlight",
          children: parseInlineMarkdown(input.slice(i + 2, closeIdx)),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Link [label](url) with balanced parentheses in url
    if (ch === "[") {
      const bracketEnd = findMatchingBracketEnd(input, i);
      if (bracketEnd !== -1 && input[bracketEnd + 1] === "(") {
        const parenEnd = findBalancedParenEnd(input, bracketEnd + 1);
        if (parenEnd !== -1) {
          const label = input.slice(i + 1, bracketEnd);
          const href = input.slice(bracketEnd + 2, parenEnd).trim();
          if (isSafeHref(href)) {
            flush();
            nodes.push({
              type: "link",
              href,
              children: parseInlineMarkdown(label),
            });
            i = parenEnd + 1;
            continue;
          }
        }
      }
    }

    // Strikethrough ~~...~~
    if (input.startsWith("~~", i)) {
      const closeIdx = input.indexOf("~~", i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flush();
        nodes.push({
          type: "strikethrough",
          children: parseInlineMarkdown(input.slice(i + 2, closeIdx)),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Bold + Italic ***...***
    if (input.startsWith("***", i)) {
      const closeIdx = input.indexOf("***", i + 3);
      if (closeIdx !== -1 && closeIdx > i + 3) {
        flush();
        nodes.push({
          type: "bold",
          children: [
            {
              type: "italic",
              children: parseInlineMarkdown(input.slice(i + 3, closeIdx)),
            },
          ],
        });
        i = closeIdx + 3;
        continue;
      }
    }

    // Bold **...**
    if (input.startsWith("**", i)) {
      const closeIdx = input.indexOf("**", i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flush();
        nodes.push({
          type: "bold",
          children: parseInlineMarkdown(input.slice(i + 2, closeIdx)),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Italic *...* (avoid matching standalone * followed by space)
    if (ch === "*" && input[i + 1] !== "*" && input[i + 1] !== " ") {
      let closeIdx = -1;
      for (let j = i + 1; j < input.length; j++) {
        if (input[j] === "`") {
          const endCode = input.indexOf("`", j + 1);
          if (endCode !== -1) {
            j = endCode;
            continue;
          }
        }
        if (input[j] === "*" && input[j + 1] === "*") {
          // Skip bold markers inside italic like *“Mau terus **update**.”*
          const endBold = input.indexOf("**", j + 2);
          if (endBold !== -1) {
            j = endBold + 1;
            continue;
          }
        }
        if (input[j] === "*" && input[j - 1] !== " ") {
          closeIdx = j;
          break;
        }
      }
      if (closeIdx !== -1 && closeIdx > i + 1) {
        flush();
        nodes.push({
          type: "italic",
          children: parseInlineMarkdown(input.slice(i + 1, closeIdx)),
        });
        i = closeIdx + 1;
        continue;
      }
    }

    buffer += ch;
    i++;
  }

  flush();
  return nodes;
}

export function inlineNodesToPlainText(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
        case "code":
          return node.value;
        case "br":
          return " ";
        case "bold":
        case "italic":
        case "strikethrough":
        case "highlight":
        case "muted":
        case "link":
          return inlineNodesToPlainText(node.children);
      }
    })
    .join("");
}

export function stripInlineMarkdown(input: string): string {
  return inlineNodesToPlainText(parseInlineMarkdown(input)).trim();
}

const LOCAL_IMAGE_REGEX =
  /^<LocalImage\s+src="([^"]+)"\s+alt="([^"]*)"(?:\s+maxWidth="([^"]+)")?\s*\/>$/;
const JSX_ATTR_TOKEN_REGEX = /^([A-Za-z][A-Za-z0-9]*)="([^"]*)"(?:\s+|$)/;
const YOUTUBE_REGEX =
  /^<YouTube\s+id="([A-Za-z0-9_-]{11})"(?:\s+start="(\d+)")?\s*\/>$/;
const MD_IMAGE_REGEX = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
const CALLOUT_OPEN_REGEX =
  /^<Callout(?:\s+icon="([^"]*)")?(?:\s+color="([^"]*)")?\s*>$/;

function decodeJsxAttr(value: string): string {
  return value.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

export type ParsedLocalVideoBlock = Extract<BlockNode, { type: "local_video" }>;

const ALLOWED_LOCAL_VIDEO_ATTRS = new Set(["src", "alt", "poster", "maxWidth"]);

/**
 * Parses a self-closing `<LocalVideo ... />` line with attributes in any order.
 * Returns:
 * - `{ matched: false }` when the line is not a syntactically valid `<LocalVideo ... />` tag.
 * - `{ matched: true, block }` when all attributes are valid and safe.
 * - `{ matched: true, block: null }` when syntactically matched as `<LocalVideo ... />`
 *   but rejected due to missing required attributes or unsafe/invalid attribute values.
 */
export function parseLocalVideoLine(
  line: string,
):
  | { matched: false }
  | { matched: true; block: ParsedLocalVideoBlock | null } {
  if (!line.startsWith("<LocalVideo") || !line.endsWith("/>")) {
    return { matched: false };
  }
  const inner = line.slice("<LocalVideo".length, -2);
  if (!/^\s/.test(inner)) {
    return { matched: false };
  }

  let rest = inner.trim();
  if (!rest) {
    return { matched: false };
  }
  const attrs: Record<string, string> = {};

  while (rest.length > 0) {
    const attrMatch = rest.match(JSX_ATTR_TOKEN_REGEX);
    if (!attrMatch) return { matched: false };
    const key = attrMatch[1];
    const value = decodeJsxAttr(attrMatch[2]);
    if (!ALLOWED_LOCAL_VIDEO_ATTRS.has(key) || key in attrs) {
      return { matched: true, block: null };
    }
    attrs[key] = value;
    rest = rest.slice(attrMatch[0].length);
  }

  if (!("src" in attrs) || !("alt" in attrs)) {
    return { matched: true, block: null };
  }

  const src = attrs.src.trim();
  if (!isSafeVideoSrc(src)) {
    return { matched: true, block: null };
  }

  let poster: string | undefined;
  if ("poster" in attrs) {
    const rawPoster = attrs.poster.trim();
    if (rawPoster) {
      if (!isSafeImageSrc(rawPoster)) {
        return { matched: true, block: null };
      }
      poster = rawPoster;
    }
  }

  let maxWidth: string | undefined;
  if ("maxWidth" in attrs) {
    const rawMaxWidth = attrs.maxWidth.trim();
    if (rawMaxWidth) {
      if (!isSafeCssLength(rawMaxWidth)) {
        return { matched: true, block: null };
      }
      maxWidth = rawMaxWidth;
    }
  }

  return {
    matched: true,
    block: {
      type: "local_video",
      src,
      ...(poster ? { poster } : {}),
      alt: attrs.alt,
      ...(maxWidth ? { maxWidth } : {}),
    },
  };
}

function getListLineInfo(line: string): {
  indent: number;
  ordered: boolean;
  content: string;
} | null {
  const ulMatch = line.match(/^(\s*)[-*]\s+(.*)$/);
  if (ulMatch) {
    return {
      indent: ulMatch[1].length,
      ordered: false,
      content: ulMatch[2],
    };
  }
  const olMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);
  if (olMatch) {
    return {
      indent: olMatch[1].length,
      ordered: true,
      content: olMatch[2],
    };
  }
  return null;
}

function parseListBlock(
  lines: string[],
  startIndex: number,
  baseIndent: number,
  ordered: boolean,
): { node: ListBlockNode; nextIndex: number } {
  const items: ListItemNode[] = [];
  let i = startIndex;

  while (i < lines.length) {
    const info = getListLineInfo(lines[i]);
    if (!info) break;
    if (info.indent < baseIndent) break;

    if (info.indent === baseIndent) {
      if (info.ordered !== ordered) break;
      const item: ListItemNode = {
        inlines: parseInlineMarkdown(info.content.trim()),
      };
      items.push(item);
      i++;
    } else {
      // Nested sublist attached to the last item
      const nested = parseListBlock(lines, i, info.indent, info.ordered);
      const lastItem = items[items.length - 1];
      if (lastItem) {
        lastItem.children = lastItem.children || [];
        lastItem.children.push(nested.node);
      }
      i = nested.nextIndex;
    }
  }

  return {
    node: { type: "list", ordered, items },
    nextIndex: i,
  };
}

export function parseMarkdownBlocks(markdown: string): BlockNode[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (variable-length backtick fences >= 3)
    const fenceMatch = trimmed.match(/^(`{3,})([a-zA-Z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const fenceLen = fenceMatch[1].length;
      const language = fenceMatch[2] || "text";
      const closeFenceRegex = new RegExp(`^\`{${fenceLen},}\\s*$`);
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !closeFenceRegex.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume closing fence
      blocks.push({
        type: "code",
        language,
        code: codeLines.join("\n"),
      });
      continue;
    }

    // Callout block
    const calloutMatch = trimmed.match(CALLOUT_OPEN_REGEX);
    if (calloutMatch) {
      const icon = decodeJsxAttr(calloutMatch[1] || "");
      const color = decodeJsxAttr(calloutMatch[2] || "yellow_background");
      const calloutLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== "</Callout>") {
        calloutLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume </Callout>

      const paragraphs = calloutLines
        .join("\n")
        .trim()
        .split(/\n{2,}/)
        .filter((p) => p.trim().length > 0)
        .map((p) => parseInlineMarkdown(p.trim()));

      blocks.push({
        type: "callout",
        icon,
        color,
        paragraphs,
      });
      continue;
    }

    // LocalImage component tag
    const localImgMatch = trimmed.match(LOCAL_IMAGE_REGEX);
    if (localImgMatch) {
      const src = decodeJsxAttr(localImgMatch[1]);
      const alt = decodeJsxAttr(localImgMatch[2]);
      const maxWidth = localImgMatch[3]
        ? decodeJsxAttr(localImgMatch[3])
        : undefined;
      if (isSafeImageSrc(src)) {
        blocks.push({ type: "local_image", src, alt, maxWidth });
      }
      i++;
      continue;
    }

    // LocalVideo component tag
    const localVideoResult = parseLocalVideoLine(trimmed);
    if (localVideoResult.matched) {
      if (localVideoResult.block) {
        blocks.push(localVideoResult.block);
      }
      i++;
      continue;
    }

    // YouTube embed tag
    const youtubeMatch = trimmed.match(YOUTUBE_REGEX);
    if (youtubeMatch) {
      const videoId = youtubeMatch[1];
      const start = youtubeMatch[2] ? Number.parseInt(youtubeMatch[2], 10) || 0 : 0;
      blocks.push({ type: "youtube", videoId, start });
      i++;
      continue;
    }

    // Standard standalone Markdown image ![alt](src)
    const mdImgMatch = trimmed.match(MD_IMAGE_REGEX);
    if (mdImgMatch) {
      const [, alt, src] = mdImgMatch;
      if (isSafeImageSrc(src)) {
        blocks.push({ type: "local_image", src, alt });
      }
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const inlines = parseInlineMarkdown(headingMatch[2].trim());
      blocks.push({
        type: "heading",
        level,
        plainText: inlineNodesToPlainText(inlines).trim(),
        inlines,
      });
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: InlineNode[][] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        const content = lines[i].trim().replace(/^>\s?/, "");
        quoteLines.push(parseInlineMarkdown(content));
        i++;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Unordered or ordered list
    const listInfo = getListLineInfo(rawLine);
    if (listInfo) {
      const parsed = parseListBlock(lines, i, listInfo.indent, listInfo.ordered);
      blocks.push(parsed.node);
      i = parsed.nextIndex;
      continue;
    }

    // Paragraph (consume contiguous lines until blank or block starter)
    const paraLines: string[] = [rawLine.trim()];
    i++;
    while (i < lines.length) {
      const nextTrimmed = lines[i].trim();
      if (
        !nextTrimmed ||
        nextTrimmed.startsWith("```") ||
        nextTrimmed.startsWith("#") ||
        nextTrimmed.startsWith(">") ||
        LOCAL_IMAGE_REGEX.test(nextTrimmed) ||
        parseLocalVideoLine(nextTrimmed).matched ||
        YOUTUBE_REGEX.test(nextTrimmed) ||
        MD_IMAGE_REGEX.test(nextTrimmed) ||
        CALLOUT_OPEN_REGEX.test(nextTrimmed) ||
        /^(?:---|\*\*\*|___)\s*$/.test(nextTrimmed) ||
        getListLineInfo(lines[i]) !== null
      ) {
        break;
      }
      paraLines.push(nextTrimmed);
      i++;
    }

    blocks.push({
      type: "paragraph",
      inlines: parseInlineMarkdown(paraLines.join("\n")),
    });
  }

  return blocks;
}

export function extractTocFromMarkdown(markdown: string): TOCItem[] {
  const blocks = parseMarkdownBlocks(markdown);
  const toc: TOCItem[] = [];
  let currentH1: TOCItem | null = null;
  let currentH2: TOCItem | null = null;

  for (const block of blocks) {
    if (block.type !== "heading") continue;

    if (block.level === 1) {
      const item: TOCItem = {
        title: block.plainText,
        level: 1,
        children: [],
      };
      currentH1 = item;
      currentH2 = null;
      toc.push(item);
    } else if (block.level === 2) {
      const item: TOCItem = {
        title: block.plainText,
        level: 2,
        children: [],
      };
      currentH2 = item;
      if (currentH1) {
        currentH1.children.push(item);
      } else {
        toc.push(item);
      }
    } else if (block.level === 3) {
      const item: TOCItem = {
        title: block.plainText,
        level: 3,
        children: [],
      };
      if (currentH2) {
        currentH2.children.push(item);
      } else if (currentH1) {
        currentH1.children.push(item);
      } else {
        toc.push(item);
      }
    }
  }

  return toc;
}
