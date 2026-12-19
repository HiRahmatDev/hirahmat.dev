import { Activity, Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { AnalyticsTracker } from "@/app/components/AnalyticsTracker";
import { FooterCopyrights } from "@/app/(main)/components/FooterCopyrights";
import { Navbar } from "@/app/(main)/components/Navbar";
import { ContactPopoverProvider } from "@/app/(main)/components/cta/ContactPopoverContext";
import { LocaleProvider } from "@/app/lib/i18n/LocaleContext";
import type { Locale } from "@/app/lib/i18n/config";

export function MainSiteShell({
  locale,
  children,
}: Readonly<{
  locale: Locale;
  children: React.ReactNode;
}>) {
  return (
    <LocaleProvider locale={locale}>
      <ContactPopoverProvider>
        <Navbar />
        <main role="main">{children}</main>
        <footer role="contentinfo" className="print:hidden">
          <FooterCopyrights />
        </footer>
        <Suspense fallback={null}>
          <AnalyticsTracker />
        </Suspense>
        <Activity>
          <Analytics debug={false} />
          <SpeedInsights debug={false} />
        </Activity>
      </ContactPopoverProvider>
    </LocaleProvider>
  );
}
