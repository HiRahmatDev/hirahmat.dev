import { Suspense } from "react";

import { contentRepo, type ResumeData } from "@/app/lib/content";
import type { Locale } from "@/app/lib/i18n/config";
import { parseResumeLang } from "./labels";
import { ResumeView } from "./ResumeView";

async function getCachedResume(): Promise<ResumeData> {
  "use cache";
  return contentRepo.getResume();
}

async function ResumeBoundary({
  resume,
  searchParams,
  defaultLocale,
}: {
  resume: ResumeData;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  defaultLocale: Locale;
}) {
  const resolvedParams = await searchParams;
  const lang = parseResumeLang(resolvedParams.lang, defaultLocale);

  return <ResumeView resume={resume} lang={lang} />;
}

export async function ResumePageView({
  searchParams,
  locale = "en",
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  locale?: Locale;
}) {
  const resume = await getCachedResume();

  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ResumeBoundary
        resume={resume}
        searchParams={searchParams}
        defaultLocale={locale}
      />
    </Suspense>
  );
}
