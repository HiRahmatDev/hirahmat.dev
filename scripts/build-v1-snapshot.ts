#!/usr/bin/env node
/**
 * Builds a static, zero-Notion JSON snapshot from `content/articles/*.mdx`
 * shaped to drop straight into the frozen v1 branch (`a80c79a`) for
 * `v1.hirahmat.dev` once Notion is retired.
 *
 * Usage:
 *   node scripts/build-v1-snapshot.ts [outputPath]
 */

import { promises as fs } from "node:fs";
import path from "node:path";

import { LocalMdxContentRepository } from "../app/lib/content/local-mdx-repository";
import {
  type BlockNode,
  type InlineNode,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from "../app/lib/content/markdown";

interface V1RichTextAnnotations {
  bold: boolean;
  italic: boolean;
  strikethrough: boolean;
  underline: boolean;
  code: boolean;
  color: string;
}

interface V1RichTextItem {
  type: "text";
  text: { content: string; link: { url: string } | null };
  annotations: V1RichTextAnnotations;
  plain_text: string;
  href: string | null;
}

const DEFAULT_ANNOTATIONS: V1RichTextAnnotations = {
  bold: false,
  italic: false,
  strikethrough: false,
  underline: false,
  code: false,
  color: "default",
};

function inlineNodesToV1RichText(
  nodes: InlineNode[],
  inherited: V1RichTextAnnotations = DEFAULT_ANNOTATIONS,
  href: string | null = null,
): V1RichTextItem[] {
  const out: V1RichTextItem[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "text":
        out.push({
          type: "text",
          text: { content: node.value, link: href ? { url: href } : null },
          annotations: { ...inherited },
          plain_text: node.value,
          href,
        });
        break;
      case "br":
        out.push({
          type: "text",
          text: { content: "\n", link: null },
          annotations: { ...DEFAULT_ANNOTATIONS },
          plain_text: "\n",
          href: null,
        });
        break;
      case "code":
        out.push({
          type: "text",
          text: { content: node.value, link: href ? { url: href } : null },
          annotations: { ...inherited, code: true },
          plain_text: node.value,
          href,
        });
        break;
      case "bold":
        out.push(
          ...inlineNodesToV1RichText(
            node.children,
            { ...inherited, bold: true },
            href,
          ),
        );
        break;
      case "italic":
        out.push(
          ...inlineNodesToV1RichText(
            node.children,
            { ...inherited, italic: true },
            href,
          ),
        );
        break;
      case "strikethrough":
        out.push(
          ...inlineNodesToV1RichText(
            node.children,
            { ...inherited, strikethrough: true },
            href,
          ),
        );
        break;
      case "highlight":
        out.push(
          ...inlineNodesToV1RichText(
            node.children,
            { ...inherited, color: "yellow_background" },
            href,
          ),
        );
        break;
      case "muted":
        out.push(
          ...inlineNodesToV1RichText(
            node.children,
            { ...inherited, color: "gray" },
            href,
          ),
        );
        break;
      case "link":
        out.push(
          ...inlineNodesToV1RichText(node.children, inherited, node.href),
        );
        break;
    }
  }

  return out;
}

function blocksToV1NotionBlocks(slug: string, blocks: BlockNode[]) {
  const results: Record<string, unknown>[] = [];
  let seq = 0;
  const nextId = () => `${slug}-blk-${++seq}`;

  for (const block of blocks) {
    switch (block.type) {
      case "heading": {
        const type = `heading_${block.level}`;
        results.push({
          object: "block",
          id: nextId(),
          type,
          [type]: {
            rich_text: inlineNodesToV1RichText(block.inlines),
          },
        });
        break;
      }
      case "paragraph":
        results.push({
          object: "block",
          id: nextId(),
          type: "paragraph",
          paragraph: {
            rich_text: inlineNodesToV1RichText(block.inlines),
          },
        });
        break;
      case "local_image": {
        const mw = block.maxWidth ? ` maxWidth="${block.maxWidth}"` : "";
        const tag = `<LocalImage src="${block.src}" alt="${block.alt}"${mw} />`;
        results.push({
          object: "block",
          id: nextId(),
          type: "paragraph",
          paragraph: {
            rich_text: [
              {
                type: "text",
                text: { content: tag, link: null },
                annotations: { ...DEFAULT_ANNOTATIONS },
                plain_text: tag,
                href: null,
              },
            ],
          },
        });
        break;
      }
      case "blockquote": {
        const combined: V1RichTextItem[] = [];
        block.lines.forEach((line, idx) => {
          if (idx > 0) {
            combined.push({
              type: "text",
              text: { content: "\n", link: null },
              annotations: { ...DEFAULT_ANNOTATIONS },
              plain_text: "\n",
              href: null,
            });
          }
          combined.push(...inlineNodesToV1RichText(line));
        });
        results.push({
          object: "block",
          id: nextId(),
          type: "quote",
          quote: { rich_text: combined },
        });
        break;
      }
      case "list": {
        for (const item of block.items) {
          results.push({
            object: "block",
            id: nextId(),
            type: "bulleted_list_item",
            bulleted_list_item: {
              rich_text: inlineNodesToV1RichText(item.inlines),
            },
          });
        }
        break;
      }
      case "code":
        results.push({
          object: "block",
          id: nextId(),
          type: "code",
          code: {
            language: block.language,
            rich_text: [
              {
                type: "text",
                text: { content: block.code, link: null },
                annotations: { ...DEFAULT_ANNOTATIONS },
                plain_text: block.code,
                href: null,
              },
            ],
          },
        });
        break;
      case "callout": {
        const combined: V1RichTextItem[] = [];
        block.paragraphs.forEach((para, idx) => {
          if (idx > 0) {
            combined.push({
              type: "text",
              text: { content: "\n\n", link: null },
              annotations: { ...DEFAULT_ANNOTATIONS },
              plain_text: "\n\n",
              href: null,
            });
          }
          combined.push(...inlineNodesToV1RichText(para));
        });
        results.push({
          object: "block",
          id: nextId(),
          type: "callout",
          callout: {
            icon: block.icon
              ? { type: "emoji", emoji: block.icon }
              : null,
            color: block.color || "yellow_background",
            rich_text: combined,
          },
        });
        break;
      }
      case "hr":
        break;
    }
  }

  return {
    object: "list",
    results,
    has_more: false,
    next_cursor: null,
  };
}

async function main() {
  const repo = new LocalMdxContentRepository();
  const summaries = await repo.listArticles({ includeDrafts: false });

  const articles = await Promise.all(
    summaries.map(async (summary) => {
      const full = await repo.getArticleBySlug(summary.slug);
      if (!full) return null;
      const blocks = parseMarkdownBlocks(full.body);
      return {
        blockId: `v1-${full.slug}`,
        slug: full.slug,
        title: full.plainTitle,
        rawTitle: inlineNodesToV1RichText(parseInlineMarkdown(full.title)),
        desc: full.plainDesc,
        rawDesc: inlineNodesToV1RichText(parseInlineMarkdown(full.desc)),
        cover: full.cover,
        cover_alt: full.coverAlt,
        category: full.category,
        publishedOn: full.publishedOn,
        updatedOn: full.updatedOn,
        blocks: blocksToV1NotionBlocks(full.slug, blocks),
      };
    }),
  );

  const snapshot = {
    generatedAt: new Date().toISOString(),
    sourceCommit: "a80c79a",
    articleCount: articles.filter(Boolean).length,
    articles: articles.filter(Boolean),
  };

  const outPath =
    process.argv[2] ||
    path.join(process.cwd(), "v1-archive-snapshot.json");
  await fs.writeFile(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  console.log(
    `Wrote ${snapshot.articleCount} published articles to ${outPath}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
