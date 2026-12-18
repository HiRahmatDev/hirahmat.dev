import type { Metadata } from "next";

import { contentRepo } from "@/app/lib/content";
import { getArticleDetailMetadata } from "@/app/lib/i18n/metadata";
import { ArticleDetailView } from "./ArticleDetailView";

export async function generateStaticParams() {
  const allArticles = await contentRepo.listArticles();
  return allArticles.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await contentRepo.getArticleBySlug(slug, { locale: "en" });
  return getArticleDetailMetadata(article, "en", slug);
}

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ArticleDetailView slug={slug} locale="en" />;
}
