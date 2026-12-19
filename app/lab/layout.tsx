import type { Metadata } from "next";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { AnalyticsTracker } from "@/app/components/AnalyticsTracker";
import { DocumentShell } from "@/app/components/DocumentShell";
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
      <Suspense fallback={null}>
        <AnalyticsTracker />
      </Suspense>
      <Analytics debug={false} />
      <SpeedInsights debug={false} />
    </DocumentShell>
  );
}
