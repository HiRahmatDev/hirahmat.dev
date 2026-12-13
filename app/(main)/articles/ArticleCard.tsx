"use client";

import Image from "next/image";
import Link from "next/link";

import { InlineMarkdown } from "@/app/components/ArticleRenderer";
import type { ArticleSummary } from "@/app/lib/content/types";
import { formatDate } from "@/app/lib/dayjs";

type ArticleCardProps = {
  article: ArticleSummary;
};

export function ArticleCard({ article }: ArticleCardProps) {
  return (
    <div className="group cursor-pointer">
      <Link
        href={`/articles/${article.slug}`}
        aria-label={`Buka artikel: ${article.plainTitle}`}
        className="group w-full space-y-4 block group-animate-hover"
      >
        <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-gray-200 border border-zinc-200">
          {article.cover ? (
            <Image
              src={article.cover}
              alt={article.coverAlt || `Cover for ${article.plainTitle}`}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              Tidak ada gambar
            </div>
          )}
        </div>
        <div>
          <div className="mb-4 flex gap-3 items-center">
            <p className="text-xs/[20px] sm:text-sm/[24px] tracking-[-0.15px]">
              <span className="text-xs font-medium px-2 py-1 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200">
                {article.category || "-"}
              </span>
              &ensp;
              <strong className="font-medium text-zinc-500">
                {formatDate(article.publishedOn) || "-"}
              </strong>
            </p>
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
