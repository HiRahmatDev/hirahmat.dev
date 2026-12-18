import type { Metadata } from "next";

import { getResumeMetadata } from "@/app/lib/i18n/metadata";
import { ResumePageView } from "./ResumePageView";

export const metadata: Metadata = getResumeMetadata("en");

export default async function ResumePage({
  searchParams,
}: PageProps<"/resume">) {
  return <ResumePageView searchParams={searchParams} locale="en" />;
}
