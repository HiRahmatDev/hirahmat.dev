import type { Metadata } from "next";

import { ResumePageView } from "@/app/(main)/resume/ResumePageView";
import { getResumeMetadata } from "@/app/lib/i18n/metadata";

export const metadata: Metadata = getResumeMetadata("id");

export default async function IndonesianResumePage({
  searchParams,
}: PageProps<"/id/resume">) {
  return <ResumePageView searchParams={searchParams} locale="id" />;
}
