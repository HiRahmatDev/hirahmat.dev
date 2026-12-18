import { Suspense } from "react";
import type { Metadata } from "next";

import { contentRepo, type ResumeData } from "@/app/lib/content";
import { parseResumeLang } from "./labels";
import { ResumeView } from "./ResumeView";

export const metadata: Metadata = {
  title: "Resume — Rahmat Hidayatullah",
  description:
    "Resume Rahmat Hidayatullah — Frontend Developer & AI Orchestrator. Tersedia dalam bahasa Indonesia dan Inggris serta siap cetak A4.",
};

async function getCachedResume(): Promise<ResumeData> {
  "use cache";
  return contentRepo.getResume();
}

async function ResumeBoundary({
  resume,
  searchParams,
}: {
  resume: ResumeData;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedParams = await searchParams;
  const initialLang = parseResumeLang(resolvedParams.lang);

  return <ResumeView resume={resume} initialLang={initialLang} />;
}

export default async function ResumePage({
  searchParams,
}: PageProps<"/resume">) {
  const resume = await getCachedResume();

  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ResumeBoundary resume={resume} searchParams={searchParams} />
    </Suspense>
  );
}
