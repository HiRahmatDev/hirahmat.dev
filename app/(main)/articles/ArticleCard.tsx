"use client";

import Image from "next/image";
import Link from "next/link";

import { InlineMarkdown } from "@/app/components/ArticleRenderer";
import type { ArticleSummary } from "@/app/lib/content/types";
import { formatDate } from "@/app/lib/dayjs";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { localizePath } from "@/app/lib/i18n/config";
import { getCategoryLabel, getDictionary } from "@/app/lib/i18n/dictionary";

type ArticleCardProps = {
  article: ArticleSummary;
};

export function ArticleCard({ article }: ArticleCardProps) {
  const locale = useLocale();
  const dict = getDictionary(locale).articles;

  return (
    <div className="group cursor-pointer">
      <Link
        href={localizePath(`/articles/${article.slug}`, locale)}
        aria-label={`${dict.openArticlePrefix} ${article.plainTitle}`}
        className="group w-full space-y-4 block group-animate-hover"
      >
        <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-gray-200 border border-zinc-200">
          {article.cover ? (
            <Image
              src={article.cover}
              alt={article.coverAlt || `Cover for ${article.plainTitle}`}
              fill
              quality={80}
              sizes="(max-width: 767px) calc(100vw - 48px), 440px"
              className="object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              {dict.noImage}
            </div>
          )}
        </div>
        <div>
          <div className="mb-4 flex flex-wrap gap-2 items-center">
            <span className="text-xs font-medium px-2 py-1 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200">
              {getCategoryLabel(article.category, locale)}
            </span>
            {dict.languageTag &&
            locale === "en" &&
            article.contentLocale === "id" ? (
              <span className="text-xs font-mono px-2 py-1 rounded-full bg-zinc-50 text-zinc-500 border border-zinc-200/80">
                {dict.languageTag}
              </span>
            ) : null}
            <strong className="text-xs/[20px] sm:text-sm/[24px] tracking-[-0.15px] font-medium text-zinc-500">
              {formatDate(article.publishedOn, locale) || "-"}
            </strong>
          </div>
          <h3 className="font-bold text-xl/[26px] tracking-[-0.4px] line-clamp-2 group-hover:text-text-accent mb-1">
            <InlineMarkdown text={article.title} />
          </h3>
          <p className="text-sm/[20px] text-zinc-600 line-clamp-2">
            <InlineMarkdown text={article.desc} />
          </p>
        </div>
      </Link>
    </div>
  );
}
