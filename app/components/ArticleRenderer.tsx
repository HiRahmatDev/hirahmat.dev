import { Fragment, type ReactNode } from "react";
import clsx from "clsx";
import Image from "next/image";

import { CopyButton } from "@/app/(main)/components/CopyButton";
import { GalleryTrigger } from "@/app/components/article-gallery/ArticleGallery";
import {
  type BlockNode,
  type InlineNode,
  type ListBlockNode,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from "@/app/lib/content/markdown";
import { highlightCode } from "@/app/lib/prism";

const CALLOUT_COLOR_MAP: Record<string, string> = {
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

function renderInlineNodes(nodes: InlineNode[], keyPrefix = "in"): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case "text":
        return <Fragment key={key}>{node.value}</Fragment>;
      case "br":
        return <br key={key} />;
      case "code":
        return (
          <code
            key={key}
            className="tracking-[-0.7px] font-semibold leading-none inline text-sm sm:text-base bg-gray-100 border border-gray-200 text-amber-600 rounded-md px-1 pt-0.5 pb-[0.2px] wrap-break-word"
          >
            {node.value}
          </code>
        );
      case "bold":
        return (
          <strong key={key}>
            {renderInlineNodes(node.children, `${key}-b`)}
          </strong>
        );
      case "italic":
        return (
          <em key={key}>{renderInlineNodes(node.children, `${key}-i`)}</em>
        );
      case "strikethrough":
        return (
          <del key={key}>{renderInlineNodes(node.children, `${key}-s`)}</del>
        );
      case "highlight":
        return (
          <mark key={key} className="bg-yellow-100 text-inherit rounded-xs px-0.5">
            {renderInlineNodes(node.children, `${key}-hl`)}
          </mark>
        );
      case "muted":
        return (
          <span key={key} className="text-gray-500">
            {renderInlineNodes(node.children, `${key}-m`)}
          </span>
        );
      case "link": {
        const isExternal = /^https?:\/\//i.test(node.href);
        return (
          <a
            key={key}
            href={node.href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            className="text-text-accent hover:text-accent-hover underline transition animate-hover inline"
          >
            {renderInlineNodes(node.children, `${key}-a`)}
          </a>
        );
      }
    }
  });
}

export function InlineMarkdown({ text }: { text?: string | null }) {
  if (!text) return null;
  return <>{renderInlineNodes(parseInlineMarkdown(text))}</>;
}

function resolveArticleImageSizes(maxWidth?: string): string {
  const match = maxWidth?.trim().match(/^(\d+)px$/i);
  if (match) {
    const px = Number.parseInt(match[1], 10);
    if (px > 0 && px < 680) {
      return `(max-width: ${px + 48}px) calc(100vw - 48px), ${px}px`;
    }
  }
  return "(max-width: 768px) calc(100vw - 48px), 680px";
}

function renderList(node: ListBlockNode, key: string, depth = 0): ReactNode {
  const Tag = node.ordered ? "ol" : "ul";
  const listClass = clsx(
    node.ordered ? "list-decimal" : "list-disc",
    "pl-8 text-base/relaxed sm:text-lg/relaxed -tracking-[.2px]",
    depth === 0 ? "mb-7 sm:mb-9 space-y-1.5" : "mt-2 space-y-1",
  );

  return (
    <Tag key={key} className={listClass}>
      {node.items.map((item, idx) => (
        <li key={`${key}-li-${idx}`}>
          {renderInlineNodes(item.inlines, `${key}-li-${idx}`)}
          {item.children?.map((childList, childIdx) =>
            renderList(childList, `${key}-li-${idx}-sub-${childIdx}`, depth + 1),
          )}
        </li>
      ))}
    </Tag>
  );
}

function renderBlock(
  block: BlockNode,
  index: number,
  previewMode: boolean,
  resolveImageSrc?: (src: string) => string,
  galleryIndex?: number,
): ReactNode {
  const key = `blk-${index}`;

  switch (block.type) {
    case "heading": {
      if (block.level === 1) {
        return (
          <h2
            key={key}
            id={block.plainText}
            className="font-bold text-2xl/normal sm:text-3xl/normal -tracking-[.2px] mt-12 mb-5"
          >
            {renderInlineNodes(block.inlines, key)}
          </h2>
        );
      }
      if (block.level === 2) {
        return (
          <h3
            key={key}
            id={block.plainText}
            className="font-bold text-xl/normal sm:text-2xl/normal -tracking-[.2px] mt-12 mb-5"
          >
            {renderInlineNodes(block.inlines, key)}
          </h3>
        );
      }
      return (
        <h3
          key={key}
          id={block.plainText}
          className="font-bold text-lg/normal sm:text-xl/normal -tracking-[.2px] mt-12 mb-5"
        >
          {renderInlineNodes(block.inlines, key)}
        </h3>
      );
    }

    case "paragraph":
      return (
        <p
          key={key}
          className="text-base/relaxed sm:text-lg/relaxed -tracking-[.2px] mb-7 sm:mb-9"
        >
          {renderInlineNodes(block.inlines, key)}
        </p>
      );

    case "local_image": {
      const style = block.maxWidth ? { maxWidth: block.maxWidth } : undefined;
      const imageClass = clsx(
        "rounded-xl overflow-hidden mx-auto w-full border border-gray-200",
        galleryIndex === undefined && "mb-7",
      );
      const useRawImg =
        previewMode || block.src.endsWith(".gif") || !block.src.startsWith("/");
      const image = useRawImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={key}
          width={680}
          height={382}
          src={resolveImageSrc ? resolveImageSrc(block.src) : block.src}
          alt={block.alt}
          loading="lazy"
          className={imageClass}
          style={style}
        />
      ) : (
        <Image
          key={key}
          width={680}
          height={382}
          src={block.src}
          alt={block.alt}
          priority={false}
          loading="lazy"
          quality={85}
          sizes={resolveArticleImageSizes(block.maxWidth)}
          className={imageClass}
          style={style}
        />
      );
      if (galleryIndex === undefined) return image;
      return (
        <GalleryTrigger key={key} index={galleryIndex} className="mb-7">
          {image}
        </GalleryTrigger>
      );
    }

    case "callout": {
      const colorClass =
        CALLOUT_COLOR_MAP[block.color] || "bg-yellow-100";
      return (
        <div
          key={key}
          className={clsx(
            "flex gap-1.5 sm:gap-2.5 pt-4 sm:pt-5 pb-5 sm:pb-6 pl-3 sm:pl-4 pr-3 sm:pr-5 rounded-2xl mb-7",
            colorClass,
          )}
        >
          {block.icon ? (
            <span className="text-xl sm:text-2xl -mt-0.5 sm:-mt-1 shrink-0">
              {block.icon}
            </span>
          ) : null}
          <div className="space-y-3 text-sm/[22px] sm:text-base/[26px] tracking-[-0.35px] [&>p:first-of-type>strong:first-of-type]:text-lg sm:[&>p:first-of-type>strong:first-of-type]:text-xl">
            {block.paragraphs.map((para, pIdx) => (
              <p key={`${key}-p-${pIdx}`}>
                {renderInlineNodes(para, `${key}-p-${pIdx}`)}
              </p>
            ))}
          </div>
        </div>
      );
    }

    case "blockquote":
      return (
        <blockquote
          key={key}
          className="relative my-8 px-8 font-light text-lg/[26px] sm:text-xl/[28px] text-zinc-700 tracking-[-0.4px] before:content-['“'] before:absolute before:-left-2 before:-top-4 before:text-8xl before:leading-none before:font-serif before:font-bold before:-z-10 before:text-zinc-100 before:pointer-events-none before:select-none"
        >
          {block.lines.map((line, lIdx) => (
            <Fragment key={`${key}-ql-${lIdx}`}>
              {lIdx > 0 ? <br /> : null}
              {renderInlineNodes(line, `${key}-ql-${lIdx}`)}
            </Fragment>
          ))}
        </blockquote>
      );

    case "list":
      return renderList(block, key, 0);

    case "code": {
      const highlighted = highlightCode(block.code, block.language);
      return (
        <div
          key={key}
          className="relative overflow-hidden rounded-xl sm:rounded-2xl bg-[#222] -mx-4 sm:mx-0 mb-7"
        >
          <pre className={`language-${block.language} -mx-6`}>
            <div className="code-block__header">
              <span className="lang">{block.language}</span>
              <CopyButton
                text={block.code}
                className="code-block__button-copy"
              />
            </div>
            <code
              dangerouslySetInnerHTML={{ __html: highlighted }}
              className={`language-${block.language}`}
            />
          </pre>
        </div>
      );
    }

    case "hr":
      return <hr key={key} className="my-8 border-zinc-200" />;
  }
}

export function ArticleRenderer({
  markdown,
  previewMode = false,
  resolveImageSrc,
  galleryStartIndex,
}: {
  markdown: string;
  previewMode?: boolean;
  /** Preview-only hook to rewrite image URLs (e.g. Studio raw media route). */
  resolveImageSrc?: (src: string) => string;
  /**
   * Gallery index of the first inline image. When set (and not in preview
   * mode), every inline image becomes a trigger for the article gallery.
   */
  galleryStartIndex?: number;
}) {
  const blocks = parseMarkdownBlocks(markdown);
  const galleryEnabled = !previewMode && galleryStartIndex !== undefined;
  let nextGalleryIndex = galleryStartIndex ?? 0;

  return (
    <div className="[&>h2,&>h3]:scroll-mt-20">
      {blocks.map((block, index) =>
        renderBlock(
          block,
          index,
          previewMode,
          resolveImageSrc,
          galleryEnabled && block.type === "local_image"
            ? nextGalleryIndex++
            : undefined,
        ),
      )}
    </div>
  );
}
