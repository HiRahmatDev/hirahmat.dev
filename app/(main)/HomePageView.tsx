import React from "react";
import serializeJavascript from "serialize-javascript";
import { cacheLife } from "next/cache";

import { AboutMeSection } from "@/app/(main)/components/sections/AboutMeSection";
import { ContactCTASection } from "@/app/(main)/components/sections/ContactCTASection";
import { HeroSection } from "@/app/(main)/components/sections/HeroSection";
import { SelectedBlogsSection } from "@/app/(main)/components/sections/SelectedBlogSection";
import { SelectedProjectsSection } from "@/app/(main)/components/sections/SelectedProjectsSection";
import type { Locale } from "@/app/lib/i18n/config";

export async function HomePageView({ locale = "en" }: { locale?: Locale }) {
  "use cache";
  cacheLife("hours");

  const jsonLd = {
    "@context": "https://schema.org/",
    "@type": "Person",
    "@id": "https://hirahmat.dev/#person",
    name: "Rahmat Hidayatullah",
    url: locale === "id" ? "https://hirahmat.dev/id" : "https://hirahmat.dev",
    image: "https://hirahmat.dev/icon.ico",
    sameAs: [
      "https://www.linkedin.com/in/rahmathidayatullah/",
      "https://github.com/hirahmatdev",
      "https://www.instagram.com/hirahmat_",
      "https://www.youtube.com/@ahmadalhidayah",
    ],
    jobTitle: "Frontend Developer & AI Orchestrator",
    worksFor: {
      "@type": "Organization",
      "@id": "https://kulina.id/#organization",
      name: "NERA (Kulina)",
    },
  };

  return (
    <>
      <section>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJavascript(jsonLd),
          }}
        />
      </section>

      <HeroSection />
      <React.Suspense fallback={<SelectedProjectsSection.Skeletons />}>
        <SelectedProjectsSection locale={locale} />
      </React.Suspense>
      <AboutMeSection />
      <React.Suspense fallback={<SelectedBlogsSection.Skeletons />}>
        <SelectedBlogsSection locale={locale} />
      </React.Suspense>
      <ContactCTASection />
    </>
  );
}
