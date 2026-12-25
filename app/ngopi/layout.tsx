import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Roboto_Mono } from "next/font/google";

import { NGOPI_PRODUCTION_ORIGIN } from "@/app/lib/ngopi-host";
import "@/app/globals.css";
import "./ngopi.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-ngopi-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  style: ["normal", "italic"],
});

const robotoMono = Roboto_Mono({
  variable: "--font-ngopi-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(NGOPI_PRODUCTION_ORIGIN),
  title: {
    default: "Rahmat Hidayatullah | Nulis aja dulu",
    template: "%s | Tulisan Rahmat Hidayatullah",
  },
  description:
    "Cerita sederhana, secangkir kopi, dan catatan kecil tentang hidup yang layak disimpan.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f6f9f3",
};

export default function NgopiLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body
        className={`${plusJakartaSans.variable} ${robotoMono.variable} ngopi-root antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
