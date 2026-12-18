import type {
  Article,
  ArticleLocale,
  ArticleSummary,
  ListArticlesOptions,
  Project,
  ResumeData,
} from "./types";

/**
 * Storage-agnostic content repository boundary.
 *
 * Phase A uses LocalMdxContentRepository (`content/` on disk).
 * Phase B (Cloudflare D1 + R2) swaps only the instance exported by
 * `app/lib/content/index.ts`.
 */
export interface ContentRepository {
  listArticles(options?: ListArticlesOptions): Promise<ArticleSummary[]>;
  getArticleBySlug(
    slug: string,
    options?: { includeDrafts?: boolean; locale?: ArticleLocale },
  ): Promise<Article | null>;
  listProjects(): Promise<Project[]>;
  getResume(): Promise<ResumeData>;
}
