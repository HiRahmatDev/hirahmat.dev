import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { CSSProperties } from "react";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";

import { ContactCTASection } from "@/app/(main)/components/sections/ContactCTASection";
import {
  ArticleRenderer,
  InlineMarkdown,
} from "@/app/components/ArticleRenderer";
import {
  ArticleGalleryProvider,
  GalleryTrigger,
} from "@/app/components/article-gallery/ArticleGallery";
import { collectArticleGalleryImages } from "@/app/lib/article-gallery";
import { contentRepo } from "@/app/lib/content";
import { formatDate } from "@/app/lib/dayjs";
import { type Locale, localizePath } from "@/app/lib/i18n/config";
import { getCategoryLabel, getDictionary } from "@/app/lib/i18n/dictionary";

const TOC_STAGGER_CAP = 8;

/** Stagger slot for `.reveal-in` (70ms per slot, see components.css). */
function revealOrder(order: number): CSSProperties {
  return { "--reveal-order": order } as CSSProperties;
}

export async function ArticleDetailView({
  slug,
  locale = "en",
}: {
  slug: string;
  locale?: Locale;
}) {
  "use cache";
  cacheLife("hours");

  const article = await contentRepo.getArticleBySlug(slug, { locale });

  if (!article) {
    notFound();
  }

  const dict = getDictionary(locale).articles;
  const showLanguageNote = Boolean(
    dict.languageNote && locale === "en" && article.contentLocale === "id",
  );
  const galleryImages = collectArticleGalleryImages({
    cover: article.cover,
    coverAlt: article.coverAlt,
    body: article.body,
  });
  const hasCoverInGallery = galleryImages[0]?.kind === "cover";
  const toc = article.toc;
  const isTocEmpty = toc.length === 0;
  // Content starts together with the last header element, like the old GSAP "-=0.6".
  const contentOrder = article.cover ? 8 : 7;
  let tocOrder = 0;
  const nextTocOrder = () =>
    revealOrder(Math.min(++tocOrder, TOC_STAGGER_CAP));

  return (
    <ArticleGalleryProvider items={galleryImages} labels={dict.gallery}>
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_240px] container-wider px-0 overflow-x-clip">
        <article lang={article.contentLocale}>
          <header className="pt-2 space-y-6 mb-8 md:mb-10">
            <div className={"container" + (isTocEmpty ? "" : " mx-0")}>
              <Link
                href={localizePath("/articles", locale)}
                style={revealOrder(0)}
                className="group reveal-in inline-block px-1 -mx-1 mb-8 md:mb-10"
              >
                <div className="flex gap-1 sm:gap-1.5 items-center text-text-accent font-semibold group-back-hover">
                  <ArrowLeft className="size-3.5 sm:size-4 stroke-[2.75]" />
                  <span className="text-sm sm:text-base">
                    {dict.backToArticles}
                  </span>
                </div>
              </Link>
              <div className="space-y-4">
                <div className="space-y-2">
                  <h1
                    style={revealOrder(1)}
                    className="reveal-in text-3xl/[36px] sm:text-4xl/[44px] tracking-[-0.5px] sm:tracking-[-1px] font-bold"
                  >
                    <InlineMarkdown text={article.title} />
                  </h1>
                  <p
                    style={revealOrder(2)}
                    className="reveal-in text-base/normal sm:text-lg/normal -tracking-[.2px] text-gray-500"
                  >
                    <InlineMarkdown text={article.desc} />
                  </p>
                </div>
                <p
                  lang={locale}
                  className="flex flex-wrap items-center gap-y-2 text-xs/[20px] sm:text-sm/[24px] tracking-[-0.15px]"
                >
                  <span
                    style={revealOrder(3)}
                    className="reveal-in inline-block text-xs font-medium px-2 py-1 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200"
                  >
                    {getCategoryLabel(article.category, locale)}
                  </span>
                  {showLanguageNote ? (
                    <>
                      <span
                        style={revealOrder(4)}
                        className="reveal-in inline-block text-zinc-500"
                      >
                        &ensp;•&ensp;
                      </span>
                      <span
                        style={revealOrder(4)}
                        className="reveal-in inline-block text-xs font-mono px-2 py-1 rounded-full bg-zinc-50 text-zinc-600 border border-zinc-200/80"
                      >
                        {dict.languageNote}
                      </span>
                    </>
                  ) : null}
                  <span
                    style={revealOrder(4)}
                    className="reveal-in inline-block text-zinc-500"
                  >
                    &ensp;•&ensp;
                  </span>
                  <strong
                    style={revealOrder(5)}
                    className="reveal-in inline-block font-medium text-zinc-600"
                  >
                    {formatDate(article.publishedOn, locale) || "-"}
                  </strong>
                  <span
                    style={revealOrder(6)}
                    className="reveal-in inline-block text-zinc-500"
                  >
                    &ensp;•&ensp;
                  </span>{" "}
                  <span
                    style={revealOrder(7)}
                    className="reveal-in inline-block text-zinc-500"
                  >
                    {dict.updatedLabel}{" "}
                    <strong className="font-medium text-zinc-600">
                      {formatDate(article.updatedOn, locale) || "-"}
                    </strong>
                  </span>
                </p>
              </div>
            </div>
            {article.cover ? (
              <div
                style={revealOrder(8)}
                className={
                  "container reveal-in" + (isTocEmpty ? "" : " mx-[unset]")
                }
              >
                <GalleryTrigger index={0}>
                  <Image
                    src={article.cover}
                    alt={article.coverAlt}
                    width={1280}
                    height={720}
                    loading="eager"
                    fetchPriority="high"
                    quality={85}
                    sizes="(max-width: 768px) calc(100vw - 48px), 880px"
                    className="object-cover top-0 right-0 left-0 rounded-2xl border border-gray-200"
                  />
                </GalleryTrigger>
              </div>
            ) : null}
          </header>
          <section
            style={revealOrder(contentOrder)}
            className="reveal-in pb-8 sm:pb-12"
          >
            <div className="container-for-reading">
              <ArticleRenderer
                markdown={article.body}
                galleryStartIndex={hasCoverInGallery ? 1 : 0}
              />
            </div>
          </section>
        </article>
        {!isTocEmpty ? (
          <aside
            style={{ "--reveal-offset": "600ms" } as CSSProperties}
            className="hidden md:block sticky top-24 max-h-[80vh] overflow-y-auto overflow-x-hidden px-5 pb-12 space-y-3"
          >
            <h2
              style={revealOrder(0)}
              className="reveal-in text-base font-semibold tracking-[-0.35px]"
            >
              {dict.tocHeading}
            </h2>
            <nav className="[&_a]:text-sm/[18px] [&_a]:text-text-gray [&_a]:hover:text-text-accent [&_a]:animate-hover [&_ul,&_ul_li]:space-y-2.5 [&_a]:inline-block">
              <ul className="[&_ul]:pl-4">
                {toc.map(({ title, children }, index) => (
                  <li key={index} style={nextTocOrder()} className="reveal-in">
                    <a href={`#${title}`}>{title}</a>
                    {children.length ? (
                      <ul>
                        {children.map(({ title, children }, subIndex) => (
                          <li
                            key={`sub-${subIndex}`}
                            style={nextTocOrder()}
                            className="reveal-in"
                          >
                            <a href={`#${title}`}>{title}</a>
                            {children.length ? (
                              <ul>
                                {children.map(({ title }, subSubIndex) => (
                                  <li
                                    key={`sub-sub-${subSubIndex}`}
                                    style={nextTocOrder()}
                                    className="reveal-in"
                                  >
                                    <a href={`#${title}`}>{title}</a>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        ) : null}
      </div>
      <ContactCTASection />
    </ArticleGalleryProvider>
  );
}
