"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { localizePath } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import { CTAButton } from "../../CTAButton";
import { DynamicHeroImage } from "./DynamicHeroImage";
import { GreenText } from "../../GreenText";
import { StaticHeroImage } from "./StaticHeroImage";

export function HeroSection() {
  const containerRef = React.useRef<HTMLElement>(null);
  const locale = useLocale();
  const hero = getDictionary(locale).hero;

  return (
    <section
      ref={containerRef}
      className="container flex flex-col justify-center md:justify-start md:flex-row gap-12 md:gap-8 min-h-max md:h-150 pt-12 pb-20 md:py-0"
    >
      <div className="md:pb-14 flex flex-col items-center md:items-start justify-center gap-8 w-full *:max-w-fit text-center md:text-left">
        <div className="space-y-2 md:space-y-3">
          <h1 className="font-bold leading-0 tracking-[-1.5px] md:tracking-[-2px]">
            <span className="inline-block">
              <span className="inline-block text-2xl tracking-[-1px]">
                <GreenText>Hi</GreenText>
                {hero.greetingMiddle}
                <GreenText>Rahmat</GreenText>
              </span>
            </span>
            <br />
            <span className="inline-block text-4xl/[40px] md:text-5xl/[54px] overflow-hidden">
              <span className="inline-block">
                Frontend <GreenText>Dev</GreenText>eloper
              </span>
            </span>
          </h1>
          <p className="text-base/normal sm:text-lg/normal -tracking-[.2px] max-w-[30ch] md:max-w-[36ch] text-gray-700">
            {hero.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-6 gap-y-3">
          <CTAButton />
          <Link
            href={localizePath("/resume", locale)}
            className="group inline-flex items-center font-mono text-sm font-medium tracking-[-0.4px] text-text-gray hover:text-text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            <span className="inline-flex items-center gap-1 group-animate-hover">
              <span className="underline underline-offset-4 decoration-black/25 group-hover:decoration-accent">
                {hero.viewResume}
              </span>
              <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </div>
      <div className="shrink-0">
        <DynamicHeroImage />
        <StaticHeroImage />
      </div>
    </section>
  );
}
