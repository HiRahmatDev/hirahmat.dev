import { Amiri_Quran, Inter, Overpass_Mono } from "next/font/google";

import type { Locale } from "@/app/lib/i18n/config";
import "@/app/globals.css";

const interSans = Inter({
  variable: "--font-inter-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  style: ["normal", "italic"],
});

const overpassMono = Overpass_Mono({
  variable: "--font-overpass-mono",
  subsets: ["latin"],
});

const amiriQuran = Amiri_Quran({
  variable: "--font-amiri-quran",
  subsets: ["arabic"],
  weight: ["400"],
});

// Without JS, GSAP never takes over: show scroll-reveal content right away
// instead of waiting for the CSS failsafe.
const NOSCRIPT_REVEAL_STYLE =
  "<style>.reveal-on-scroll{visibility:visible!important;animation:none!important}</style>";

const bodyClassName = `${interSans.variable} ${overpassMono.variable} ${amiriQuran.variable} antialiased`;

export function DocumentShell({
  lang,
  children,
}: {
  lang: Locale;
  children: React.ReactNode;
}) {
  return (
    <html lang={lang}>
      <body className={bodyClassName}>
        <noscript
          dangerouslySetInnerHTML={{ __html: NOSCRIPT_REVEAL_STYLE }}
        />
        {children}
      </body>
    </html>
  );
}
