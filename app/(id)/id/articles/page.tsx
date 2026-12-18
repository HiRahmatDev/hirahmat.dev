import type { Metadata } from "next";

import { ArticlesPageView } from "@/app/(main)/articles/ArticlesPageView";
import { getArticlesMetadata } from "@/app/lib/i18n/metadata";

export const metadata: Metadata = getArticlesMetadata("id");

export default function IndonesianArticlesPage({
  searchParams,
}: PageProps<"/id/articles">) {
  return <ArticlesPageView searchParams={searchParams} locale="id" />;
}
