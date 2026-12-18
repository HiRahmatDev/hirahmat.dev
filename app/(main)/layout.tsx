import { Activity } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { FooterCopyrights } from "@/app/(main)/components/FooterCopyrights";
import { Navbar } from "@/app/(main)/components/Navbar";
import { ContactPopoverProvider } from "@/app/(main)/components/cta/ContactPopoverContext";

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ContactPopoverProvider>
      <Navbar />
      <main role="main">{children}</main>
      <footer role="contentinfo" className="print:hidden">
        <FooterCopyrights />
      </footer>
      <Activity>
        <Analytics debug={false} />
        <SpeedInsights debug={false} />
      </Activity>
    </ContactPopoverProvider>
  );
}
