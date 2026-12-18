import type { Metadata } from "next";

import { getArticlesMetadata } from "@/app/lib/i18n/metadata";
import { ArticlesPageView } from "./ArticlesPageView";

export const metadata: Metadata = getArticlesMetadata("en");

export default function ArticlesPage({
  searchParams,
}: PageProps<"/articles">) {
  return <ArticlesPageView searchParams={searchParams} locale="en" />;
}
