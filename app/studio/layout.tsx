import type { Metadata } from "next";
import { Suspense } from "react";

import { StudioProvider } from "./components/StudioContext";

export const metadata: Metadata = {
  title: "Studio | HiRahmat.Dev",
  description: "Single-owner writing and content console for hirahmat.dev.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function StudioLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center text-sm text-zinc-500">
            Loading Studio…
          </div>
        }
      >
        <StudioProvider>{children}</StudioProvider>
      </Suspense>
    </div>
  );
}
