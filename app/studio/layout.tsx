import type { Metadata, Viewport } from "next";
import { Suspense } from "react";

import { DocumentShell } from "@/app/components/DocumentShell";
import { StudioToaster } from "@/components/ui/sonner";
import { StudioProvider } from "./components/StudioContext";
import "./studio.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://studio.hirahmat.dev"),
  title: "Studio",
  description: "Content studio.",
  manifest: "/studio/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Studio",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      {
        url: "/studio/pwa-icon/192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/studio/pwa-icon/512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/studio/pwa-icon/apple-touch.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#ffffff",
};

export default function StudioLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <DocumentShell lang="en">
      <div className="studio-root min-h-dvh bg-zinc-50 text-zinc-900">
        <Suspense
          fallback={
            <div className="min-h-dvh flex items-center justify-center text-sm text-zinc-500">
              Loading Studio…
            </div>
          }
        >
          <StudioProvider>{children}</StudioProvider>
        </Suspense>
        <StudioToaster />
      </div>
    </DocumentShell>
  );
}
