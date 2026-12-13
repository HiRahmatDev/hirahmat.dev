import { promises as fs } from "node:fs";
import path from "node:path";

import { isValidSlug, parseArticleMdx } from "./frontmatter";
import { extractTocFromMarkdown, stripInlineMarkdown } from "./markdown";
import type { ContentRepository } from "./repository";
import type {
  Article,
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

    let files: string[] = [];
    try {
      files = await fs.readdir(this.articlesDir);
    } catch {
      return [];
    }

    const mdxFiles = files.filter((file) => file.endsWith(".mdx"));
    const loaded = await Promise.all(
      mdxFiles.map(async (file): Promise<ArticleSummary | null> => {
        const fileSlug = file.slice(0, -4);
        if (!isValidSlug(fileSlug)) return null;
        const raw = await fs.readFile(path.join(this.articlesDir, file), "utf8");
        const { frontmatter } = parseArticleMdx(raw, fileSlug);
        return {
          ...frontmatter,
          slug: frontmatter.slug || fileSlug,
          plainTitle: stripInlineMarkdown(frontmatter.title),
          plainDesc: stripInlineMarkdown(frontmatter.desc),
        };
      }),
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
    options?: { includeDrafts?: boolean },
  ): Promise<Article | null> {
    if (!isValidSlug(slug)) return null;

    const filePath = path.join(this.articlesDir, `${slug}.mdx`);
    let raw: string;
    try {
      raw = await fs.readFile(filePath, "utf8");
    } catch {
      return null;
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
