import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

import { ArticleRenderer } from "@/app/components/ArticleRenderer";
import { ArticleGalleryProvider } from "@/app/components/article-gallery/ArticleGallery";
import { collectArticleGalleryImages } from "@/app/lib/article-gallery";
import { noteRepo } from "@/app/lib/content/notes";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import {
  canAccessNgopiListing,
  canAccessNgopiSlug,
  NGOPI_COOKIE_NAME,
  verifyGateCookieValue,
} from "@/app/lib/ngopi-gate";
import { NgopiFooter } from "../components/NgopiFooter";
import { VisualAccent } from "../components/VisualAccent";

function formatIndonesianDate(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString("id", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cookieStore = await cookies();
  const gate = verifyGateCookieValue(cookieStore.get(NGOPI_COOKIE_NAME)?.value);
  if (!canAccessNgopiSlug(gate, slug)) {
    return {
      title: "404",
      robots: { index: false, follow: false },
    };
  }

  const note = await noteRepo.getNoteBySlug(slug);
  if (!note) {
    return {
      title: "404",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: note.plainTitle,
    description: note.plainDesc,
    robots: {
      index: false,
      follow: false,
      nocache: true,
    },
  };
}

async function NgopiDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const gate = verifyGateCookieValue(cookieStore.get(NGOPI_COOKIE_NAME)?.value);
  if (!canAccessNgopiSlug(gate, slug)) {
    notFound();
  }

  const note = await noteRepo.getNoteBySlug(slug);
  if (!note) {
    notFound();
  }

  const basePath = headerStore.get("x-ngopi-base-path") ?? "";
  const portfolioHref = basePath ? "/" : "https://hirahmat.dev";
  const canReturnToListing = canAccessNgopiListing(gate);
  const backHref = basePath || "/";
  const galleryImages = collectArticleGalleryImages({ body: note.body });
  const hasGallery = galleryImages.length > 0;

  const content = (
    <ArticleRenderer
      markdown={note.body}
      variant="ngopi"
      galleryStartIndex={hasGallery ? 0 : undefined}
    />
  );

  return (
    <main>
      <section className="bg-(--ngopi-green-surface)">
        <div className="max-w-204 mx-auto px-7 sm:px-12 pt-8 pb-6 sm:py-10">
          {canReturnToListing ? (
            <Link
              href={backHref}
              className="ngopi-back-link inline-flex items-center gap-2 mb-10 sm:mb-12 text-sm/[24px] sm:text-base/[24px] font-bold text-(--ngopi-green-light) hover:text-(--ngopi-green) transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--ngopi-green) rounded"
            >
              <ArrowLeft
                className="size-4.5 sm:size-5 stroke-[2.5]"
                aria-hidden="true"
              />
              <span>Kembali</span>
            </Link>
          ) : (
            <a
              href={portfolioHref}
              className="inline-flex items-center gap-1.5 mb-10 sm:mb-12 text-sm font-medium ngopi-mono text-(--ngopi-ink)/55 hover:text-(--ngopi-green) transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--ngopi-green) rounded"
            >
              <span>hirahmat.dev</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
          )}
          <VisualAccent />
          <h1 className="mt-4 mb-3 text-3xl sm:text-4xl font-bold text-(--ngopi-green) tracking-tight">
            {note.plainTitle}
          </h1>
          <p className="text-[16.5px] sm:text-lg text-(--ngopi-ink)/65">
            {note.plainDesc}
          </p>
          <div className="mt-6">
            <p className="text-sm font-semibold text-(--ngopi-ink)/45">
              {formatIndonesianDate(note.publishedOn)}
            </p>
          </div>
        </div>
      </section>

      <article>
        <div className="max-w-204 mx-auto px-7 sm:px-12 pt-6 sm:pt-10 pb-12 sm:pb-20 text-(--ngopi-ink)/90">
          {hasGallery ? (
            <ArticleGalleryProvider
              items={galleryImages}
              labels={getDictionary("id").articles.gallery}
            >
              {content}
            </ArticleGalleryProvider>
          ) : (
            content
          )}
        </div>
      </article>

      <NgopiFooter inReadingMode portfolioHref={portfolioHref} />
    </main>
  );
}

export default function NgopiDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-(--ngopi-white)" />}>
      <NgopiDetailContent params={params} />
    </Suspense>
  );
}
