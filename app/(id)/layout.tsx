import type { Metadata } from "next";

import { MainSiteShell } from "@/app/(main)/components/MainSiteShell";
import { DocumentShell } from "@/app/components/DocumentShell";
import { getRootMetadata } from "@/app/lib/i18n/metadata";

export const metadata: Metadata = getRootMetadata("id");

export default function IndonesianLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <DocumentShell lang="id">
      <MainSiteShell locale="id">{children}</MainSiteShell>
    </DocumentShell>
  );
}
