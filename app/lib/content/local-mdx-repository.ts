import { promises as fs } from "node:fs";
import path from "node:path";

import {
  getArticleFilename,
  isValidSlug,
  parseArticleFilename,
  parseArticleMdx,
} from "./frontmatter";
import { extractTocFromMarkdown, stripInlineMarkdown } from "./markdown";
import type { ContentRepository } from "./repository";
import type {
  Article,
  ArticleLocale,
  ArticleSummary,
  ListArticlesOptions,
  Project,
  ResumeData,
} from "./types";

function toTimestamp(dateStr: string): number {
  if (!dateStr) return 0;
  const time = Date.parse(dateStr);
  return Number.isNaN(time) ? 0 : time;
}

async function readFileIfExists(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

export class LocalMdxContentRepository implements ContentRepository {
  private readonly contentRoot: string;

  constructor(contentRoot = path.join(process.cwd(), "content")) {
    this.contentRoot = contentRoot;
  }

  private get articlesDir(): string {
    return path.join(this.contentRoot, "articles");
  }

  async listArticles(options?: ListArticlesOptions): Promise<ArticleSummary[]> {
    const includeDrafts = options?.includeDrafts ?? false;
    const category = options?.category;
    const requestedLocale: ArticleLocale = options?.locale ?? "en";

    let files: string[] = [];
    try {
      files = await fs.readdir(this.articlesDir);
    } catch {
      return [];
    }

    const bySlug = new Map<string, Partial<Record<ArticleLocale, string>>>();
    for (const file of files) {
      const parsed = parseArticleFilename(file);
      if (!parsed) continue;
      const entry = bySlug.get(parsed.slug) ?? {};
      entry[parsed.locale] = file;
      bySlug.set(parsed.slug, entry);
    }

    const loaded = await Promise.all(
      Array.from(bySlug.entries()).map(
        async ([fileSlug, localeFiles]): Promise<ArticleSummary | null> => {
          const availableLocales: ArticleLocale[] = [];
          if (localeFiles.en) availableLocales.push("en");
          if (localeFiles.id) availableLocales.push("id");

          const chosenLocale: ArticleLocale | null =
            requestedLocale === "en"
              ? localeFiles.en
                ? "en"
                : localeFiles.id
                  ? "id"
                  : null
              : localeFiles.id
                ? "id"
                : localeFiles.en
                  ? "en"
                  : null;

          if (!chosenLocale) return null;
          const filename = localeFiles[chosenLocale];
          if (!filename) return null;

          const raw = await fs.readFile(
            path.join(this.articlesDir, filename),
            "utf8",
          );
          const { frontmatter } = parseArticleMdx(raw, fileSlug);
          return {
            ...frontmatter,
            slug: frontmatter.slug || fileSlug,
            plainTitle: stripInlineMarkdown(frontmatter.title),
            plainDesc: stripInlineMarkdown(frontmatter.desc),
            contentLocale: chosenLocale,
            availableLocales,
          };
        },
      ),
    );

    const filtered = loaded
      .filter((item): item is ArticleSummary => item !== null)
      .filter((item) => (includeDrafts ? true : item.status === "published"))
      .filter((item) =>
        !category || category === "All" ? true : item.category === category,
      )
      .sort((a, b) => {
        const diff = toTimestamp(b.publishedOn) - toTimestamp(a.publishedOn);
        if (diff !== 0) return diff;
        return a.slug.localeCompare(b.slug);
      });

    if (typeof options?.limit === "number" && options.limit >= 0) {
      return filtered.slice(0, options.limit);
    }

    return filtered;
  }

  async getArticleBySlug(
    slug: string,
    options?: { includeDrafts?: boolean; locale?: ArticleLocale },
  ): Promise<Article | null> {
    if (!isValidSlug(slug)) return null;

    const requestedLocale: ArticleLocale = options?.locale ?? "en";
    const [enRaw, idRaw] = await Promise.all([
      readFileIfExists(
        path.join(this.articlesDir, getArticleFilename(slug, "en")),
      ),
      readFileIfExists(
        path.join(this.articlesDir, getArticleFilename(slug, "id")),
      ),
    ]);

    const availableLocales: ArticleLocale[] = [];
    if (enRaw !== null) availableLocales.push("en");
    if (idRaw !== null) availableLocales.push("id");

    let chosenLocale: ArticleLocale;
    let raw: string;

    if (requestedLocale === "en") {
      if (enRaw !== null) {
        chosenLocale = "en";
        raw = enRaw;
      } else if (idRaw !== null) {
        chosenLocale = "id";
        raw = idRaw;
      } else {
        return null;
      }
    } else {
      if (idRaw !== null) {
        chosenLocale = "id";
        raw = idRaw;
      } else if (enRaw !== null) {
        chosenLocale = "en";
        raw = enRaw;
      } else {
        return null;
      }
    }

    const { frontmatter, body } = parseArticleMdx(raw, slug);
    const includeDrafts = options?.includeDrafts ?? false;
    if (!includeDrafts && frontmatter.status !== "published") {
      return null;
    }

    return {
      ...frontmatter,
      slug: frontmatter.slug || slug,
      plainTitle: stripInlineMarkdown(frontmatter.title),
      plainDesc: stripInlineMarkdown(frontmatter.desc),
      contentLocale: chosenLocale,
      availableLocales,
      body,
      toc: extractTocFromMarkdown(body),
    };
  }

  async listProjects(): Promise<Project[]> {
    const filePath = path.join(this.contentRoot, "projects.json");
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as Project[];
  }

  async getResume(): Promise<ResumeData> {
    const filePath = path.join(this.contentRoot, "resume.json");
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as ResumeData;
  }
}
