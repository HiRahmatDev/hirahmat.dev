import { type NextRequest } from "next/server";

import {
  getArticleRepoPath,
  parseArticleFilename,
  parseArticleMdx,
} from "@/app/lib/content/frontmatter";
import { stripInlineMarkdown } from "@/app/lib/content/markdown";
import type { ArticleLocale, ArticleSummary } from "@/app/lib/content/types";
import { requireStudioSession, studioJson } from "@/app/lib/studio/api-helpers";
import { listRepoDirectory, readRepoTextFile } from "@/app/lib/studio/github";

function toTimestamp(dateStr: string): number {
  if (!dateStr) return 0;
  const parsed = Date.parse(dateStr);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export async function GET(request: NextRequest) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  try {
    const entries = await listRepoDirectory(
      "content/articles",
      "content/articles",
    );

    const bySlug = new Map<string, Partial<Record<ArticleLocale, boolean>>>();
    for (const entry of entries) {
      if (entry.type !== "file") continue;
      const parsed = parseArticleFilename(entry.name);
      if (!parsed) continue;
      const current = bySlug.get(parsed.slug) ?? {};
      current[parsed.locale] = true;
      bySlug.set(parsed.slug, current);
    }

    const items = await Promise.all(
      Array.from(bySlug.entries()).map(
        async ([slug, locales]): Promise<(ArticleSummary & { sha: string }) | null> => {
          const availableLocales: ArticleLocale[] = [];
          if (locales.en) availableLocales.push("en");
          if (locales.id) availableLocales.push("id");

          const primaryLocale: ArticleLocale = locales.en ? "en" : "id";
          const file = await readRepoTextFile(
            getArticleRepoPath(slug, primaryLocale),
            "content/articles/",
          );
          if (!file) return null;

          const { frontmatter } = parseArticleMdx(file.content, slug);
          return {
            ...frontmatter,
            slug: frontmatter.slug || slug,
            plainTitle: stripInlineMarkdown(frontmatter.title),
            plainDesc: stripInlineMarkdown(frontmatter.desc),
            contentLocale: primaryLocale,
            availableLocales,
            sha: file.sha,
          };
        },
      ),
    );

    const articles = items
      .filter((item): item is ArticleSummary & { sha: string } => item !== null)
      .sort((a, b) => {
        const updatedDiff =
          toTimestamp(b.updatedOn || b.publishedOn) -
          toTimestamp(a.updatedOn || a.publishedOn);
        if (updatedDiff !== 0) return updatedDiff;
        return a.slug.localeCompare(b.slug);
      });

    return studioJson({ articles });
  } catch (error) {
    return studioJson(
      {
        error:
          error instanceof Error ? error.message : "Failed to load articles",
      },
      { status: 500 },
    );
  }
}
