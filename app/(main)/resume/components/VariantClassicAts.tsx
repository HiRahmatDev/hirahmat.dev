import type { ResumeData } from "@/app/lib/content";
import {
  formatDisplayUrl,
  type ResumeLabels,
  type ResumeLang,
} from "../labels";

interface VariantProps {
  resume: ResumeData;
  lang: ResumeLang;
  labels: ResumeLabels;
}

export function VariantClassicAts({ resume, lang, labels }: VariantProps) {
  return (
    <article
      aria-label={`${resume.name} — Resume`}
      className="resume-sheet mx-auto w-full max-w-[780px] text-foreground print:max-w-none"
    >
      {/* Masthead */}
      <header className="pb-5 border-b border-black/15 print:pb-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl/tight sm:text-4xl/tight font-bold tracking-[-0.9px] text-foreground">
            {resume.name}
          </h1>
          <p className="text-base/snug font-medium text-text-accent tracking-[-0.2px]">
            {resume.headline[lang]}
          </p>
        </div>

        <div className="mt-3 space-y-1 font-mono text-xs sm:text-sm tracking-[-0.3px] text-text-gray">
          <p>{resume.location[lang]}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {resume.links.map((link) => (
              <a
                key={link.label}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline decoration-black/25 underline-offset-4 hover:text-text-accent hover:decoration-text-accent transition-colors"
              >
                <span className="font-semibold">{link.label}:</span>{" "}
                <span className="text-text-gray">
                  {formatDisplayUrl(link.url)}
                </span>
              </a>
            ))}
          </div>
        </div>
      </header>

      {/* Summary */}
      <section aria-labelledby="ats-summary" className="py-5 border-b border-black/10 print:py-3.5">
        <h2
          id="ats-summary"
          className="resume-heading font-mono text-xs font-semibold uppercase tracking-[0.12em] text-text-accent mb-2.5"
        >
          {labels.summary}
        </h2>
        <p className="text-base/relaxed tracking-[-0.2px] text-text-gray max-w-[70ch] print:max-w-none print:text-sm/relaxed">
          {resume.summary[lang]}
        </p>
      </section>

      {/* Experience */}
      <section aria-labelledby="ats-experience" className="py-5 border-b border-black/10 print:py-3.5">
        <h2
          id="ats-experience"
          className="resume-heading font-mono text-xs font-semibold uppercase tracking-[0.12em] text-text-accent mb-4 print:mb-3"
        >
          {labels.experience}
        </h2>

        <div className="space-y-6 print:space-y-4">
          {resume.experience.map((exp) => (
            <div key={`${exp.company}-${exp.period.en}`} className="resume-avoid-break">
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-4">
                <div>
                  <h3 className="text-base/snug font-semibold tracking-[-0.3px] text-foreground">
                    {exp.company}
                  </h3>
                  <p className="text-sm/snug font-medium text-text-accent">
                    {exp.role[lang]}
                  </p>
                </div>
                <div className="font-mono text-xs tracking-[-0.2px] text-text-gray sm:text-right shrink-0">
                  <span>{exp.period[lang]}</span>
                  <span aria-hidden="true" className="mx-1.5 text-black/25">
                    ·
                  </span>
                  <span>{exp.location[lang]}</span>
                </div>
              </div>

              <ul className="mt-2.5 space-y-1.5 list-disc pl-4 marker:text-black/35 text-sm/relaxed tracking-[-0.15px] text-text-gray print:mt-1.5 print:space-y-1">
                {exp.highlights[lang].map((item, idx) => (
                  <li key={idx} className="pl-0.5">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Selected Systems */}
      <section aria-labelledby="ats-systems" className="py-5 border-b border-black/10 print:py-3.5">
        <h2
          id="ats-systems"
          className="resume-heading font-mono text-xs font-semibold uppercase tracking-[0.12em] text-text-accent mb-3.5 print:mb-2.5"
        >
          {labels.selectedSystems}
        </h2>

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 print:grid-cols-2 print:gap-x-6 print:gap-y-2">
          {resume.selectedSystems.map((sys) => (
            <li key={sys.name} className="resume-avoid-break">
              <p className="text-sm/snug font-semibold tracking-[-0.2px] text-foreground">
                {sys.name}
              </p>
              <p className="text-sm/normal text-text-gray mt-0.5">
                {sys.scope[lang]}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {/* Capabilities */}
      <section aria-labelledby="ats-capabilities" className="py-5 border-b border-black/10 print:py-3.5">
        <h2
          id="ats-capabilities"
          className="resume-heading font-mono text-xs font-semibold uppercase tracking-[0.12em] text-text-accent mb-3.5 print:mb-2.5"
        >
          {labels.capabilities}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 print:grid-cols-3 print:gap-4">
          {resume.capabilities.map((cap) => (
            <div key={cap.group.en} className="resume-avoid-break">
              <h3 className="text-sm/snug font-semibold tracking-[-0.2px] text-foreground mb-1.5">
                {cap.group[lang]}
              </h3>
              <p className="text-sm/relaxed text-text-gray">
                {cap.items.join(" · ")}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Education */}
      <section aria-labelledby="ats-education" className="pt-5 print:pt-3.5">
        <h2
          id="ats-education"
          className="resume-heading font-mono text-xs font-semibold uppercase tracking-[0.12em] text-text-accent mb-3 print:mb-2"
        >
          {labels.education}
        </h2>

        <div className="space-y-4">
          {resume.education.map((edu) => (
            <div key={edu.institution} className="resume-avoid-break">
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-4">
                <h3 className="text-base/snug font-semibold tracking-[-0.25px] text-foreground">
                  {edu.institution}
                </h3>
                <p className="font-mono text-xs tracking-[-0.2px] text-text-gray shrink-0">
                  {edu.program[lang]}
                </p>
              </div>
              <p className="mt-1.5 text-sm/relaxed text-text-gray">
                {edu.notes[lang]}
              </p>
            </div>
          ))}
        </div>
      </section>
    </article>
  );
}
