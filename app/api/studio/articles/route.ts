import { type NextRequest } from "next/server";

import { isValidSlug, parseArticleMdx } from "@/app/lib/content/frontmatter";
import { stripInlineMarkdown } from "@/app/lib/content/markdown";
import type { ArticleSummary } from "@/app/lib/content/types";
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
      auth.session.accessToken,
      "content/articles",
      "content/articles",
    );

    const mdxEntries = entries.filter(
      (entry) =>
        entry.type === "file" &&
        entry.name.endsWith(".mdx") &&
        isValidSlug(entry.name.slice(0, -4)),
    );

    const items = await Promise.all(
      mdxEntries.map(async (entry): Promise<(ArticleSummary & { sha: string }) | null> => {
        const slug = entry.name.slice(0, -4);
        const file = await readRepoTextFile(
          auth.session.accessToken,
          `content/articles/${slug}.mdx`,
          "content/articles/",
        );
        if (!file) return null;
        const { frontmatter } = parseArticleMdx(file.content, slug);
        return {
          ...frontmatter,
          slug: frontmatter.slug || slug,
          plainTitle: stripInlineMarkdown(frontmatter.title),
          plainDesc: stripInlineMarkdown(frontmatter.desc),
          sha: file.sha,
        };
      }),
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
