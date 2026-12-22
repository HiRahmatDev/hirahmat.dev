import type { Metadata } from "next";

import { DocumentShell } from "@/app/components/DocumentShell";
import { PublicTelemetry } from "@/app/components/PublicTelemetry";
import { BASE_URL } from "@/app/config/constants";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
};

export default function LabLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <DocumentShell lang="id">
      {children}
      <PublicTelemetry />
    </DocumentShell>
  );
}
