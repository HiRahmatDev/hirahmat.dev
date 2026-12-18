import type { Project } from "@/app/lib/content/types";
import { type Locale, localizePath } from "./config";

export interface SelectedProjectDisplayItem {
  id: string;
  title: string;
  summary: string;
  cover: string;
  href: string;
  isExternal: boolean;
  ctaKind: "detail" | "live";
}

export interface SelectedProjectsResult {
  items: SelectedProjectDisplayItem[];
  hasMore: boolean;
}

/**
 * Resolves featured projects from `content/projects.json` for the homepage carousel.
 * Preserves the calm horizontal emerald card design by displaying featured projects
 * that carry a visual cover and a destination (`articleSlug` or `liveUrl`).
 */
export function resolveSelectedProjects(
  projects: Project[],
  locale: Locale,
  limit = 3,
): SelectedProjectsResult {
  const featured = projects.filter((project) => project.featured);
  const displayable = featured.filter(
    (project) =>
      Boolean(project.cover) &&
      Boolean(project.articleSlug || project.liveUrl),
  );

  const items: SelectedProjectDisplayItem[] = displayable
    .slice(0, limit)
    .map((project) => {
      const hasArticle = Boolean(project.articleSlug);
      const rawHref = hasArticle
        ? `/articles/${project.articleSlug}`
        : project.liveUrl || "/articles";
      const isExternal = /^https?:\/\//i.test(rawHref);

      return {
        id: project.id,
        title: project.title[locale] || project.title.en,
        summary: project.summary[locale] || project.summary.en,
        cover: project.cover!,
        href: hasArticle ? localizePath(rawHref, locale) : rawHref,
        isExternal,
        ctaKind: hasArticle ? "detail" : "live",
      };
    });

  return {
    items,
    hasMore: featured.length > items.length || displayable.length > limit,
  };
}
