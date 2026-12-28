"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import { ArrowLeft, Printer } from "lucide-react";

import { trackEvent } from "@/app/lib/analytics/client";
import type { ResumeData } from "@/app/lib/content";
import { localizePath } from "@/app/lib/i18n/config";
import { RESUME_LABELS, type ResumeLang } from "./labels";
import { VariantClassicAts } from "./components/VariantClassicAts";

interface ResumeViewProps {
  resume: ResumeData;
  lang: ResumeLang;
}

export function ResumeView({ resume, lang }: ResumeViewProps) {
  const labels = RESUME_LABELS[lang];
  const resumePath = localizePath("/resume", lang);
  const viewedLangRef = useRef<ResumeLang | null>(null);
  const lastPrintTrackedRef = useRef(0);

  useEffect(() => {
    if (viewedLangRef.current === lang) return;
    viewedLangRef.current = lang;
    trackEvent("resume_view", { lang }, resumePath);
  }, [lang, resumePath]);

  const emitResumePrint = useCallback(
    (location: "button" | "browser_print") => {
      const now = Date.now();
      if (now - lastPrintTrackedRef.current < 1_500) return;
      lastPrintTrackedRef.current = now;
      trackEvent("resume_print", { lang, location }, resumePath);
    },
    [lang, resumePath],
  );

  useEffect(() => {
    const handleBeforePrint = () => {
      emitResumePrint("browser_print");
    };
    window.addEventListener("beforeprint", handleBeforePrint);
    return () => {
      window.removeEventListener("beforeprint", handleBeforePrint);
    };
  }, [emitResumePrint]);

  const handlePrint = useCallback(() => {
    emitResumePrint("button");
    window.print();
  }, [emitResumePrint]);

  return (
    <div className="resume-print-root min-h-screen bg-background pt-4 pb-16 sm:pt-8 sm:pb-24 px-6 sm:px-10">
      {/* Top Utility Bar */}
      <div
        data-print-hidden="true"
        className="mx-auto w-full max-w-[780px] mb-8 sm:mb-10 pb-4 border-b border-black/10 flex flex-wrap items-center justify-between gap-3 print:hidden"
      >
        <Link
          href={localizePath("/", lang)}
          className="group inline-block px-1 -mx-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent rounded-sm"
        >
          <span className="flex gap-1 sm:gap-1.5 items-center text-text-accent font-semibold group-back-hover">
            <ArrowLeft
              className="size-3.5 sm:size-4 stroke-[2.75]"
              aria-hidden="true"
            />
            <span className="text-sm sm:text-base">{labels.backHome}</span>
          </span>
        </Link>

        {/* Print / Save PDF */}
        <button
          type="button"
          onClick={handlePrint}
          className="resume-pressable inline-flex items-center gap-1.5 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-active text-white px-3.5 sm:px-4 h-8.5 sm:h-9 text-xs sm:text-sm font-semibold shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Printer className="size-3.5 sm:size-4 shrink-0" />
          <span>{labels.printButton}</span>
        </button>
      </div>

      {/* Resume Sheet (Varian A · Klasik 1-Kolom ATS) */}
      <div key={lang} className="resume-stage-enter">
        <VariantClassicAts resume={resume} lang={lang} labels={labels} />
      </div>
    </div>
  );
}
