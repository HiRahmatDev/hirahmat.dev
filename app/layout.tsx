import { Amiri_Quran, Inter, Overpass_Mono } from "next/font/google";
import type { Metadata } from "next";

import { BASE_URL, SITE_NAME } from "@/app/config/constants";

import "./globals.css";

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

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: "Hi, Saya Rahmat Hidayatullah, Frontend Developer & AI Orchestrator.",
  description:
    "Saya mengarahkan agen AI dan membangun aplikasi web yang rapi, responsif, dan nyaman digunakan.",
  openGraph: {
    title:
      "Hi, Saya Rahmat Hidayatullah, Frontend Developer & AI Orchestrator.",
    description:
      "Saya mengarahkan agen AI dan membangun aplikasi web yang rapi, responsif, dan nyaman digunakan.",
    siteName: SITE_NAME,
    url: "/",
    images: "/opengraph-image.png",
    locale: "id",
    type: "website",
  },
};

// Without JS, GSAP never takes over: show scroll-reveal content right away
// instead of waiting for the CSS failsafe.
const NOSCRIPT_REVEAL_STYLE =
  "<style>.reveal-on-scroll{visibility:visible!important;animation:none!important}</style>";

const bodyClassName =`${interSans.variable} ${overpassMono.variable} ${amiriQuran.variable} antialiased`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className={bodyClassName}>
        <noscript
          dangerouslySetInnerHTML={{ __html: NOSCRIPT_REVEAL_STYLE }}
        />
        {children}
      </body>
    </html>
  );
}
