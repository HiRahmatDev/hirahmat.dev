import type { Metadata, Viewport } from "next";
import { Suspense } from "react";

import { DocumentShell } from "@/app/components/DocumentShell";
import { BASE_URL } from "@/app/config/constants";
import { StudioToaster } from "@/components/ui/sonner";
import { StudioProvider } from "./components/StudioContext";
import "./studio.css";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: "Studio",
  description: "Content studio.",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fafafa",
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
