import type { Metadata } from "next";

import { LabsPageView } from "@/app/(main)/labs/LabsPageView";
import { getLabsMetadata } from "@/app/lib/i18n/metadata";

export const metadata: Metadata = getLabsMetadata("id");

export default function IndonesianLabsPage() {
  return <LabsPageView locale="id" />;
}
