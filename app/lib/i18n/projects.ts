import { isSafeHref } from "@/app/lib/content/markdown";
import type { Project } from "@/app/lib/content/types";
import { validateArticleSlug } from "@/app/lib/studio/validation";
import { type Locale, localizePath } from "./config";

export interface SelectedProjectDisplayItem {
  id: string;
  title: string;
  summary: string;
  cover: string;
  href?: string;
  isExternal: boolean;
  ctaKind: "detail" | "live" | "modal";
  year: string;
  status: Project["status"];
  kind: Project["kind"];
  role: string;
  outcome: string;
  stack: string[];
}

export interface SelectedProjectsResult {
  items: SelectedProjectDisplayItem[];
  hasMore: boolean;
}

export interface ResolveSelectedProjectsOptions {
  limit?: number;
  publishedArticleSlugs?: ReadonlySet<string>;
  hasPublishedProjectJournals?: boolean;
}

/**
 * Resolves featured projects from `content/projects.json` for the homepage carousel.
 * Displays featured projects with a visual cover and resolves each card's action
 * against published articles (draft articles fall back cleanly to `liveUrl` or modal).
 */
export function resolveSelectedProjects(
  projects: Project[],
  locale: Locale,
  limitOrOptions: number | ResolveSelectedProjectsOptions = 6,
): SelectedProjectsResult {
  const options: ResolveSelectedProjectsOptions =
    typeof limitOrOptions === "number"
      ? { limit: limitOrOptions }
      : limitOrOptions;
  const limit = options.limit ?? 6;
  const { publishedArticleSlugs, hasPublishedProjectJournals } = options;

  const featured = projects.filter((project) => project.featured);
  const displayable = featured.filter((project) => Boolean(project.cover));

  const items: SelectedProjectDisplayItem[] = displayable
    .slice(0, limit)
    .map((project) => {
      const hasValidArticleSlug =
        typeof project.articleSlug === "string" &&
        validateArticleSlug(project.articleSlug).ok;
      const hasPublishedArticle =
        hasValidArticleSlug &&
        (!publishedArticleSlugs ||
          publishedArticleSlugs.has(project.articleSlug!));
      const hasSafeLiveUrl =
        typeof project.liveUrl === "string" && isSafeHref(project.liveUrl);

      let ctaKind: SelectedProjectDisplayItem["ctaKind"];
      let href: string | undefined;
      let isExternal = false;

      if (hasPublishedArticle && project.articleSlug) {
        ctaKind = "detail";
        href = localizePath(`/articles/${project.articleSlug}`, locale);
      } else if (hasSafeLiveUrl && project.liveUrl) {
        const trimmedLiveUrl = project.liveUrl.trim();
        ctaKind = "live";
        href = trimmedLiveUrl;
        isExternal = /^https?:\/\//i.test(trimmedLiveUrl);
      } else {
        ctaKind = "modal";
      }

      return {
        id: project.id,
        title: project.title[locale] || project.title.en,
        summary: project.summary[locale] || project.summary.en,
        cover: project.cover!,
        href,
        isExternal,
        ctaKind,
        year: project.year,
        status: project.status,
        kind: project.kind,
        role: project.role[locale] || project.role.en,
        outcome: project.outcome[locale] || project.outcome.en,
        stack: project.stack,
      };
    });

  return {
    items,
    hasMore:
      Boolean(hasPublishedProjectJournals) ||
      featured.length > items.length ||
      displayable.length > limit,
  };
}
