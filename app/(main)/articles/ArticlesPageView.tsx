import React from "react";

import { ContactCTASection } from "@/app/(main)/components/sections/ContactCTASection";
import type { Locale } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import { ArticleFilter } from "./ArticleFilter";
import { ArticlesList } from "./ArticlesList";
import { ArticlesListBoundary } from "./ArticleListBoundary";

export function ArticlesPageView({
  searchParams,
  locale = "en",
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  locale?: Locale;
}) {
  const dict = getDictionary(locale).articles;

  return (
    <>
      <section className="container pt-4 sm:pt-12 pb-20">
        <div className="space-y-10">
          <div className="space-y-2">
            <h1 className="text-3xl/[36px] sm:text-4xl/[44px] tracking-[-0.5px] sm:tracking-[-1px] font-bold">
              {dict.heading}
            </h1>
            <p className="text-base sm:text-lg text-gray-600 max-w-[60ch]">
              {dict.desc}
            </p>
            {dict.languageNote ? (
              <p className="pt-1 font-mono text-xs text-text-gray">
                {dict.languageNote}
              </p>
            ) : null}
          </div>

          <div className="space-y-8">
            <React.Suspense>
              <ArticleFilter />
            </React.Suspense>
            <React.Suspense fallback={<ArticlesList.Skeleton />}>
              <ArticlesListBoundary
                searchParams={searchParams}
                locale={locale}
              />
            </React.Suspense>
          </div>
        </div>
      </section>
      <ContactCTASection />
    </>
  );
}
