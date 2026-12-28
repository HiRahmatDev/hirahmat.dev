"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";

import { CarouselScrollButtons } from "@/app/(main)/components/HorizontalCarouselControls";
import { InlineMarkdown } from "@/app/components/ArticleRenderer";
import { useHorizontalScrollBounds } from "@/app/components/useHorizontalScrollBounds";
import type { ArticleSummary } from "@/app/lib/content/types";
import { getScrollBehavior } from "@/app/lib/horizontal-scroll";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { localizePath } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";

type SelectedBlogsListProps = {
  selectedBlogs: ArticleSummary[];
  hasMore: boolean;
};

const SCROLL_DISTANCE_PX = 600;

export function SelectedBlogsList({
  selectedBlogs,
  hasMore,
}: SelectedBlogsListProps) {
  const scrollableRef = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const dict = getDictionary(locale).selectedBlog;
  const languageTag = getDictionary(locale).articles.languageTag;
  const { canScrollLeft, canScrollRight, updateScrollBounds } =
    useHorizontalScrollBounds(scrollableRef, {
      recalcKey: `${selectedBlogs.length}-${hasMore}`,
    });

  function scrollLeft() {
    scrollableRef.current?.scrollBy({
      left: -SCROLL_DISTANCE_PX,
      behavior: getScrollBehavior(),
    });
  }

  function scrollRight() {
    scrollableRef.current?.scrollBy({
      left: SCROLL_DISTANCE_PX,
      behavior: getScrollBehavior(),
    });
  }

  return (
    <div className="relative" data-carousel="selected-blogs">
      <CarouselScrollButtons
        canScrollLeft={canScrollLeft}
        canScrollRight={canScrollRight}
        onScrollLeft={scrollLeft}
        onScrollRight={scrollRight}
        leftAriaLabel={dict.scrollLeft}
        rightAriaLabel={dict.scrollRight}
        topClassName="top-24"
      />
      <div
        ref={scrollableRef}
        onScroll={updateScrollBounds}
        data-fade-left={canScrollLeft ? "true" : "false"}
        data-fade-right={canScrollRight ? "true" : "false"}
        className="carousel-scroll-mask pb-6 pt-2 -mt-2 overflow-x-auto overflow-y-hidden -mx-6 sm:-mx-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex gap-4 *:shrink-0">
          <div className="w-2 sm:w-6" />
          {(selectedBlogs || []).map((blog) => (
            <Link
              key={blog.slug}
              href={localizePath(`/articles/${blog.slug}`, locale)}
              aria-label={`${dict.openArticlePrefix} ${blog.plainTitle}`}
              className="selected-blog-card reveal-on-scroll group w-85"
            >
              <div className="space-y-4 group-animate-hover h-full">
                <div className="shrink-0 relative w-full aspect-video rounded-2xl overflow-hidden transition-shadow image-wrapper bg-gray-100 border border-gray-200">
                  {blog.cover ? (
                    <Image
                      src={blog.cover}
                      alt=""
                      fill
                      quality={80}
                      sizes="340px"
                      className="object-cover right-0"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400">
                      {dict.noImage}
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="group-hover:text-text-accent font-bold text-lg/normal tracking-[-0.4px] line-clamp-2 flex-1">
                      <InlineMarkdown text={blog.title} />
                    </h3>
                  </div>
                  <p className="text-sm/normal text-gray-500 line-clamp-2">
                    <InlineMarkdown text={blog.desc} />
                  </p>
                  {languageTag &&
                  locale === "en" &&
                  blog.contentLocale === "id" ? (
                    <p className="pt-1 font-mono text-xs text-zinc-500">
                      {languageTag}
                    </p>
                  ) : null}
                </div>
              </div>
            </Link>
          ))}
          {hasMore && (
            <div className="group">
              <Link
                href={localizePath("/articles?category=Blog", locale)}
                className="flex flex-col items-center justify-center gap-4 w-50 shrink-0 rounded-2xl border-2 border-dashed border-zinc-200 group-hover:border-accent group-hover:bg-accent/2 h-full group-active:scale-98 transition-transform duration-150 ease-silky"
              >
                <div className="w-12 h-12 rounded-full bg-zinc-100 group-hover:bg-accent-hover group-hover:text-white flex items-center justify-center">
                  <ArrowRight className="w-6 h-6" />
                </div>
                <span className="font-medium text-zinc-600 group-hover:text-text-accent">
                  {dict.viewMore}
                </span>
              </Link>
            </div>
          )}
          <div className="w-2 sm:w-6" />
        </div>
      </div>
    </div>
  );
}
