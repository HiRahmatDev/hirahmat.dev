import type { Metadata } from "next";

import { MainSiteShell } from "@/app/(main)/components/MainSiteShell";
import { DocumentShell } from "@/app/components/DocumentShell";
import { getRootMetadata } from "@/app/lib/i18n/metadata";

export const metadata: Metadata = getRootMetadata("en");

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <DocumentShell lang="en">
      <MainSiteShell locale="en">{children}</MainSiteShell>
    </DocumentShell>
  );
}
