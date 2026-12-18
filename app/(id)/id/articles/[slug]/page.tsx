import type { Metadata } from "next";

import { ArticleDetailView } from "@/app/(main)/articles/[slug]/ArticleDetailView";
import { contentRepo } from "@/app/lib/content";
import { getArticleDetailMetadata } from "@/app/lib/i18n/metadata";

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
  const article = await contentRepo.getArticleBySlug(slug, { locale: "id" });
  return getArticleDetailMetadata(article, "id", slug);
}

export default async function IndonesianArticleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ArticleDetailView slug={slug} locale="id" />;
}
