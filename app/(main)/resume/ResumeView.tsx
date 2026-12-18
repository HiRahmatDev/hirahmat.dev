"use client";

import Link from "next/link";
import { useCallback } from "react";
import { ArrowLeft, Printer } from "lucide-react";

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

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  return (
    <div className="resume-print-root min-h-screen bg-background pt-4 pb-16 sm:pt-8 sm:pb-24 px-6 sm:px-10">
      {/* Top Utility Bar */}
      <div
        data-print-hidden="true"
        className="mx-auto w-full max-w-[780px] mb-8 sm:mb-10 pb-4 border-b border-black/10 flex flex-wrap items-center justify-between gap-3 print:hidden"
      >
        <Link
          href={localizePath("/", lang)}
          className="group group-back-hover inline-flex items-center gap-1.5 font-mono text-xs sm:text-sm font-medium text-text-gray hover:text-text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent rounded-sm"
        >
          <ArrowLeft className="size-3.5" />
          <span>{labels.backHome}</span>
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
