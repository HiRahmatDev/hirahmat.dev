import type { Metadata } from "next";

import { getLabsMetadata } from "@/app/lib/i18n/metadata";
import { LabsPageView } from "./LabsPageView";

export const metadata: Metadata = getLabsMetadata("en");

export default function Labs() {
  return <LabsPageView locale="en" />;
}
