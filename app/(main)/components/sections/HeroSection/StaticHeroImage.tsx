"use client";

import Image from "next/image";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import rahmatHero from "@/public/images/rahmat-hidayatullah-hero-static.png";

export function StaticHeroImage() {
  const locale = useLocale();
  const portraitAltStatic = getDictionary(locale).hero.portraitAltStatic;

  return (
    <div className="shrink-0 md:hidden block -mx-2">
      <div className="h-full flex justify-center md:justify-start">
        <Image
          src={rahmatHero}
          alt={portraitAltStatic}
          loading="eager"
          fetchPriority="high"
          quality={85}
          sizes="(max-width: 432px) calc(100vw - 32px), 400px"
        />
      </div>
    </div>
  );
}
