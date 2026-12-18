import type { MetadataRoute } from "next";

import { BASE_URL } from "@/app/config/constants";
import { contentRepo } from "@/app/lib/content";
import { localizePath } from "@/app/lib/i18n/config";

function buildLocalizedSitemapEntries(
  canonicalPath: string,
  options: {
    lastModified: Date;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  },
): MetadataRoute.Sitemap {
  const enUrl = `${BASE_URL}${canonicalPath === "/" ? "" : canonicalPath}`;
  const idUrl = `${BASE_URL}${localizePath(canonicalPath, "id")}`;
  const alternates = {
    languages: {
      en: enUrl,
      id: idUrl,
      "x-default": enUrl,
    },
  };

  return [
    {
      url: enUrl,
      ...options,
      alternates,
    },
    {
      url: idUrl,
      ...options,
      alternates,
    },
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const allArticles = await contentRepo.listArticles();
  const now = new Date();

  const allArticleUrls: MetadataRoute.Sitemap = allArticles.flatMap((item) =>
    buildLocalizedSitemapEntries(`/articles/${item.slug}`, {
      lastModified: item.updatedOn ? new Date(item.updatedOn) : now,
      changeFrequency: "weekly",
      priority: 0.8,
    }),
  );

  const staticUrls: MetadataRoute.Sitemap = [
    ...buildLocalizedSitemapEntries("/", {
      lastModified: now,
      changeFrequency: "monthly",
      priority: 1,
    }),
    ...buildLocalizedSitemapEntries("/articles", {
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    }),
    ...buildLocalizedSitemapEntries("/resume", {
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    }),
    ...buildLocalizedSitemapEntries("/labs", {
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    }),
  ];

  return [...staticUrls, ...allArticleUrls];
}
