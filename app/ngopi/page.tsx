import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";

import { noteRepo } from "@/app/lib/content/notes";
import {
  canAccessNgopiListing,
  NGOPI_COOKIE_NAME,
  verifyGateCookieValue,
} from "@/app/lib/ngopi-gate";
import { NgopiFooter } from "./components/NgopiFooter";
import { VisualAccent } from "./components/VisualAccent";

function formatYearMonthDay(dateString: string): {
  year: string;
  month: string;
  day: string;
} {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return { year: "----", month: "--", day: "--" };
  }
  return {
    year: String(date.getFullYear()),
    month: String(date.getMonth() + 1).padStart(2, "0"),
    day: String(date.getDate()).padStart(2, "0"),
  };
}

async function NgopiHomeContent() {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const gate = verifyGateCookieValue(cookieStore.get(NGOPI_COOKIE_NAME)?.value);
  if (!canAccessNgopiListing(gate)) {
    notFound();
  }

  const basePath = headerStore.get("x-ngopi-base-path") ?? "";
  const portfolioHref = basePath ? "/" : "https://hirahmat.dev";
  const notes = await noteRepo.listNotes();

  return (
    <main>
      <section className="bg-(--ngopi-green-surface)">
        <div className="max-w-300 mx-auto px-7 sm:px-12 pt-10 sm:pt-14 lg:pt-28 pb-11 sm:pb-20 lg:pb-28 overflow-hidden">
          <h1 className="text-[54px]/[0.9] sm:text-[96px]/[0.9] lg:text-9xl/[0.9] 2xl:text-[148px]/[0.88] tracking-tight 2xl:tracking-[-0.03em] font-bold text-(--ngopi-green) -ml-2 sm:-ml-4 lg:-ml-6 xl:-ml-8 mb-7 sm:mb-14 lg:mb-18">
            Rahmat
            <br />{" "}
            <span className="text-(--ngopi-green-secondary) ml-2 sm:ml-4 lg:ml-5 2xl:ml-6">
              Hidayatullah
            </span>
          </h1>
          <div className="flex flex-col-reverse lg:flex-row items-end lg:items-center gap-6 sm:gap-10 lg:gap-16">
            <div className="flex flex-col items-end lg:items-start shrink-0 sm:w-132 lg:w-103 text-right lg:text-left">
              <VisualAccent />
              <p className="text-(--ngopi-green) text-base/normal sm:text-2xl/normal font-semibold mt-3 sm:mt-4 mb-4 sm:mb-7">
                Cerita sederhana, secangkir kopi, dan catatan kecil tentang
                hidup yang layak disimpan.
              </p>
              <a
                href={portfolioHref}
                className="inline-flex items-center gap-1.5 text-sm font-medium ngopi-mono text-(--ngopi-ink)/55 hover:text-(--ngopi-green) transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--ngopi-green) rounded"
              >
                <span>hirahmat.dev</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
            <div className="w-full max-w-[560px] lg:flex-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/ngopi/media/ilustrasi-cowok-ngopi.webp"
                alt="Ilustrasi Cowok Ngopi"
                width={723}
                height={488}
                decoding="async"
                fetchPriority="high"
                className="w-full h-auto"
              />
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="max-w-300 mx-auto px-7 sm:px-12 pt-10 sm:pt-14 lg:pt-28 pb-14 sm:pb-20 lg:pb-28">
          <VisualAccent variant="secondary" />
          <h2 className="text-2xl/tight sm:text-4xl/tight -tracking-[.1px] font-bold mt-3 sm:mt-4 mb-5 sm:mb-8">
            <em className="text-(--ngopi-green)">Nulis</em> aja dulu.
          </h2>
          <div className="space-y-4 -mx-4">
            {notes.map((note) => {
              const { year, month, day } = formatYearMonthDay(note.publishedOn);
              const noteHref = `${basePath}/${note.slug}`;

              return (
                <Link
                  key={note.slug}
                  href={noteHref}
                  className="ngopi-card p-4 sm:p-8 rounded-3xl flex flex-col sm:flex-row gap-3 sm:gap-8 items-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ngopi-green)"
                >
                  <p className="text-(--ngopi-green-light)/55 italic font-bold text-right text-sm/normal sm:text-base/[1] tracking-tight sm:mt-1 tabular-nums">
                    <span className="sm:text-[28px] sm:tracking-[-1.5px]">
                      {year}
                    </span>
                    <br className="hidden sm:block" />
                    <span className="inline sm:hidden">/</span>
                    <span className="sm:font-extrabold">
                      {month}/{day}
                    </span>
                  </p>
                  <div className="flex-1 min-w-0">
                    <h3 className="w-fit font-bold text-xl sm:text-3xl mb-2 sm:mb-2.5 text-(--ngopi-green)">
                      {note.plainTitle}
                    </h3>
                    <p className="text-sm/normal sm:text-lg/normal text-(--ngopi-ink)/65 line-clamp-2 max-w-prose">
                      {note.plainDesc}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <NgopiFooter portfolioHref={portfolioHref} />
    </main>
  );
}

export default function NgopiHomePage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-(--ngopi-white)" />}>
      <NgopiHomeContent />
    </Suspense>
  );
}
