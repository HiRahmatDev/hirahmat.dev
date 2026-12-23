import type { Project } from "@/app/lib/content/types";
import { type Locale, localizePath } from "./config";

export interface SelectedProjectDisplayItem {
  id: string;
  title: string;
  summary: string;
  role: string;
  outcome: string;
  year: string;
  cover?: string;
  href?: string;
  isExternal: boolean;
  ctaKind?: "detail" | "live";
}

export interface SelectedProjectsResult {
  items: SelectedProjectDisplayItem[];
  hasMore: boolean;
}

/**
 * Resolves featured projects from `content/projects.json` for the homepage carousel.
 * Surfaces all featured items in authored order — illustrated cover cards when a visual
 * cover exists, and calm editorial emerald cards for systems without screenshots yet.
 */
export function resolveSelectedProjects(
  projects: Project[],
  locale: Locale,
  limit = 6,
): SelectedProjectsResult {
  const featured = projects.filter((project) => project.featured);

  const items: SelectedProjectDisplayItem[] = featured
    .slice(0, limit)
    .map((project) => {
      const hasArticle = Boolean(project.articleSlug);
      const hasLiveUrl = Boolean(project.liveUrl);

      let href: string | undefined;
      let isExternal = false;
      let ctaKind: "detail" | "live" | undefined;

      if (hasArticle && project.articleSlug) {
        href = localizePath(`/articles/${project.articleSlug}`, locale);
        ctaKind = "detail";
      } else if (hasLiveUrl && project.liveUrl) {
        isExternal = /^https?:\/\//i.test(project.liveUrl);
        href = isExternal
          ? project.liveUrl
          : localizePath(project.liveUrl, locale);
        ctaKind = "live";
      }

      return {
        id: project.id,
        title: project.title[locale] || project.title.en,
        summary: project.summary[locale] || project.summary.en,
        role: project.role[locale] || project.role.en,
        outcome: project.outcome[locale] || project.outcome.en,
        year: project.year,
        ...(project.cover ? { cover: project.cover } : {}),
        ...(href ? { href } : {}),
        isExternal,
        ...(ctaKind ? { ctaKind } : {}),
      };
    });

  return {
    items,
    hasMore: projects.length > items.length,
  };
}
