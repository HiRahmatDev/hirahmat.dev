import type {
  ArticleCategory,
  ArticleFrontmatter,
  ArticleLocale,
  ArticleStatus,
} from "./types";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(slug: string): boolean {
  return (
    typeof slug === "string" &&
    slug.length > 0 &&
    slug.length <= 160 &&
    SLUG_PATTERN.test(slug)
  );
}

export function parseArticleFilename(
  filename: string,
): { slug: string; locale: ArticleLocale } | null {
  if (filename.endsWith(".en.mdx")) {
    const slug = filename.slice(0, -7);
    return isValidSlug(slug) ? { slug, locale: "en" } : null;
  }
  if (filename.endsWith(".mdx")) {
    const slug = filename.slice(0, -4);
    return isValidSlug(slug) ? { slug, locale: "id" } : null;
  }
  return null;
}

export function getArticleFilename(slug: string, locale: ArticleLocale): string {
  return locale === "en" ? `${slug}.en.mdx` : `${slug}.mdx`;
}

export function getArticleRepoPath(slug: string, locale: ArticleLocale): string {
  return `content/articles/${getArticleFilename(slug, locale)}`;
}

function parseYamlScalar(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "string") return parsed;
    } catch {
      return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
  }

  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }

  return trimmed;
}

function normalizeCategory(value: string): ArticleCategory {
  return value === "Jurnal Proyek" ? "Jurnal Proyek" : "Blog";
}

function normalizeStatus(value: string): ArticleStatus {
  return value.toLowerCase() === "draft" ? "draft" : "published";
}

export interface ParsedArticleMdx {
  frontmatter: ArticleFrontmatter;
  body: string;
}

export function parseArticleMdx(
  raw: string,
  fallbackSlug = "",
): ParsedArticleMdx {
  const normalized = raw.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);

  const fields: Record<string, string> = {};
  let body = normalized;

  if (match) {
    const [, fmBlock, rest] = match;
    body = rest;
    for (const line of fmBlock.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const colonIdx = trimmed.indexOf(":");
      if (colonIdx === -1) continue;
      const key = trimmed.slice(0, colonIdx).trim();
      const val = trimmed.slice(colonIdx + 1);
      fields[key] = parseYamlScalar(val);
    }
  }

  const frontmatter: ArticleFrontmatter = {
    slug: fields.slug || fallbackSlug,
    title: fields.title || "",
    desc: fields.desc || "",
    cover: fields.cover || "",
    coverAlt: fields.coverAlt || "",
    category: normalizeCategory(fields.category || "Blog"),
    status: normalizeStatus(fields.status || "published"),
    publishedOn: fields.publishedOn || "",
    updatedOn: fields.updatedOn || "",
  };

  return {
    frontmatter,
    body: body.replace(/^\n+/, ""),
  };
}

export function serializeArticleMdx(
  frontmatter: ArticleFrontmatter,
  body: string,
): string {
  const cleanBody = body.replace(/\r\n/g, "\n").trim();
  const lines = [
    "---",
    `slug: ${JSON.stringify(frontmatter.slug)}`,
    `title: ${JSON.stringify(frontmatter.title)}`,
    `desc: ${JSON.stringify(frontmatter.desc)}`,
    `cover: ${JSON.stringify(frontmatter.cover)}`,
    `coverAlt: ${JSON.stringify(frontmatter.coverAlt)}`,
    `category: ${JSON.stringify(frontmatter.category)}`,
    `status: ${JSON.stringify(frontmatter.status)}`,
    `publishedOn: ${JSON.stringify(frontmatter.publishedOn)}`,
    `updatedOn: ${JSON.stringify(frontmatter.updatedOn)}`,
    "---",
  ];

  return cleanBody ? `${lines.join("\n")}\n${cleanBody}\n` : `${lines.join("\n")}\n`;
}
