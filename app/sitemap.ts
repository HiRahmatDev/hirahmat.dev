import { MetadataRoute } from "next";

import { BASE_URL } from "@/app/config/constants";
import { contentRepo } from "@/app/lib/content";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const allArticles = await contentRepo.listArticles();

  const allArticleUrls: MetadataRoute.Sitemap = allArticles.map((item) => ({
    url: `${BASE_URL}/articles/${item.slug}`,
    lastModified: item.updatedOn ? new Date(item.updatedOn) : new Date(),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const staticUrls: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: "yearly",
      priority: 1,
    },
    {
      url: `${BASE_URL}/articles`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
  ];

  return [...staticUrls, ...allArticleUrls];
}
