import React from "react";

import type { Locale } from "@/app/lib/i18n/config";
import { ArticlesList } from "./ArticlesList";
import { isCategoryValid } from "./lib/utils";

export async function ArticlesListBoundary({
  searchParams,
  locale = "en",
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  locale?: Locale;
}) {
  const { category } = await searchParams;
  const validCategory = isCategoryValid(category) ? category : undefined;

  return (
    <React.Suspense
      key={`${locale}-${validCategory ?? "All"}`}
      fallback={<ArticlesList.Skeleton />}
    >
      <ArticlesList category={validCategory} locale={locale} />
    </React.Suspense>
  );
}
