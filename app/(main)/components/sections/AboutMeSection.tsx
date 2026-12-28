"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { gsap, useGSAP } from "@/app/lib/gsap";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { type Locale, localizePath } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import { takeOverReveal } from "@/app/lib/reveal";
import { GreenText } from "../GreenText";

const VIDEO_CONTEST_URL = "https://youtu.be/LhPnxK-lPE8?si=2w-MaGbgcO6sfg7L";

function VideoContestLink({ label }: { label: string }) {
  return (
    <a
      href={VIDEO_CONTEST_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="font-bold text-text-accent hover:text-accent-hover animate-hover inline-block"
    >
      {label}
    </a>
  );
}

function getJourneyNodes(locale: Locale) {
  const dict = getDictionary(locale).about;

  if (locale === "id") {
    return [
      {
        num: "01",
        title: dict.nodes.n01Title,
        body: (
          <>
            Saya mulai dari luar pendidikan formal di bidang teknologi. Saat
            SMA, waktu luang saya habiskan untuk{" "}
            <strong>install ulang Windows</strong> dan ngoprek komputer
            teman-teman agar tahu cara kerjanya.
          </>
        ),
      },
      {
        num: "02",
        title: dict.nodes.n02Title,
        body: (
          <>
            Saat kuliah, saya mengambil jurusan{" "}
            <strong>Pendidikan Bahasa Arab (PBA)</strong>. Belajar tata bahasa
            membuat saya melihat bahwa bahasa punya aturan terstruktur, mirip
            seperti pemrograman. Di masa itu, minat saya pada desain visual
            berkembang hingga membawa saya menang{" "}
            <VideoContestLink label={dict.videoContestLinkLabel} />.
          </>
        ),
      },
      {
        num: "03",
        title: dict.nodes.n03Title,
        body: (
          <>
            Saya ingin memadukan keterampilan visual dengan logika, lalu
            bergabung dengan bootcamp Fullstack Web di Arkademy (sekarang{" "}
            <strong>Pijar Camp</strong> dan <strong>Fazztrack</strong>). Sejak
            2019, saya membangun aplikasi frontend untuk digunakan langsung di
            NERA.
          </>
        ),
      },
      {
        num: "04",
        title: dict.nodes.n04Title,
        body: (
          <>
            Kini, saya memadukan ketelitian dalam membangun frontend dengan alur
            kerja AI multiagen agar tim bisa merilis software yang andal dengan
            rapi. Di luar pekerjaan sehari-hari, saya bereksperimen dengan desain
            antarmuka, animasi kecil, dan alat sederhana untuk kebutuhan
            pribadi.
          </>
        ),
      },
    ];
  }

  return [
    {
      num: "01",
      title: dict.nodes.n01Title,
      body: (
        <>
          I started outside formal tech education. Back in high school, I spent
          my free time <strong>reinstalling Windows</strong> and tinkering with
          friends&apos; computers just to figure out how things worked.
        </>
      ),
    },
    {
      num: "02",
      title: dict.nodes.n02Title,
      body: (
        <>
          In college, I majored in{" "}
          <strong>Arabic Language Education (PBA)</strong>. Studying grammar
          showed me that human language follows structured rules, much like
          programming. Around that time, my interest in visual design grew and
          led me to win a{" "}
          <VideoContestLink label={dict.videoContestLinkLabel} />.
        </>
      ),
    },
    {
      num: "03",
      title: dict.nodes.n03Title,
      body: (
        <>
          Wanting to pair visual craft with logic, I joined the Fullstack Web
          bootcamp at Arkademy (now <strong>Pijar Camp</strong> and{" "}
          <strong>Fazztrack</strong>). Since 2019, I have been building
          production frontend applications at NERA.
        </>
      ),
    },
    {
      num: "04",
      title: dict.nodes.n04Title,
      body: (
        <>
          Today, I combine frontend precision with multi-agent AI workflows so
          teams can ship dependable software cleanly. Outside day-to-day work, I
          experiment with interface design, subtle motion, and simple tools for
          my own use.
        </>
      ),
    },
  ];
}

export function AboutMeSection() {
  const containerRef = React.useRef<HTMLElement>(null);
  const locale = useLocale();
  const about = getDictionary(locale).about;
  const journeyNodes = getJourneyNodes(locale);

  useGSAP(
    () => {
      if (!containerRef.current) return;
      if (!takeOverReveal(containerRef.current)) return;

      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set([".about-reveal-lead", ".about-reveal-item"], {
          autoAlpha: 1,
          y: 0,
        });
      });

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({
          defaults: { duration: 0.56, ease: "power3.out" },
          scrollTrigger: { trigger: containerRef.current, start: "top 75%" },
        });

        tl.fromTo(
          ".about-reveal-lead",
          { autoAlpha: 0, y: 14 },
          { autoAlpha: 1, y: 0, stagger: 0.06 },
        ).fromTo(
          ".about-reveal-item",
          { autoAlpha: 0, y: 14 },
          { autoAlpha: 1, y: 0, stagger: 0.065 },
          "-=0.38",
        );
      });
    },
    { scope: containerRef },
  );

  return (
    <section
      id="about"
      ref={containerRef}
      className="container py-10 md:py-14"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-12 items-start">
        <div className="md:col-span-5 md:sticky md:top-24 md:self-start space-y-6">
          <div className="space-y-3">
            <h2 className="about-reveal-lead reveal-on-scroll text-2xl/[36px] sm:text-4xl/[44px] tracking-[-0.5px] sm:tracking-[-1px] font-bold text-foreground">
              {about.headingLead}
              <GreenText>{about.headingHighlight}</GreenText>
              {about.headingSuffix}
            </h2>
            <p className="about-reveal-lead reveal-on-scroll text-base/relaxed sm:text-lg/relaxed -tracking-[0.2px] text-text-gray max-w-[36ch]">
              {about.lead}
            </p>
          </div>

          <dl className="about-reveal-lead reveal-on-scroll border-t border-black/10 pt-5 space-y-2 text-sm tracking-[-0.15px] text-text-gray">
            <div>
              <dt className="sr-only">{about.metaRoleLabel}</dt>
              <dd>{about.metaRoleValue}</dd>
            </div>
            <div>
              <dt className="sr-only">{about.metaFocusLabel}</dt>
              <dd>{about.metaFocusValue}</dd>
            </div>
            <div>
              <dt className="sr-only">{about.metaLocationLabel}</dt>
              <dd>{about.metaLocationValue}</dd>
            </div>
          </dl>

          <div className="about-reveal-lead reveal-on-scroll pt-1">
            <Link
              href={localizePath("/resume", locale)}
              className="group inline-flex items-center text-base sm:text-lg/[24px] font-semibold tracking-[-0.3px] text-text-accent hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
            >
              <span className="inline-flex items-center gap-1 group-animate-hover">
                <span className="underline underline-offset-4 decoration-accent/35 group-hover:decoration-accent">
                  {about.downloadCv}
                </span>
                <ArrowUpRight
                  className="size-4.5 shrink-0"
                  aria-hidden="true"
                />
              </span>
            </Link>
          </div>
        </div>

        <div className="md:col-span-7 space-y-8">
          <p className="about-reveal-item reveal-on-scroll text-lg/relaxed sm:text-xl/relaxed font-medium tracking-[-0.3px] text-foreground">
            {about.intro}
          </p>

          <ol className="border-t border-black/10 divide-y divide-black/10">
            {journeyNodes.map((node) => (
              <li
                key={node.num}
                className="about-reveal-item reveal-on-scroll py-6 last:pb-0 grid grid-cols-1 sm:grid-cols-[44px_1fr] gap-2 sm:gap-5 items-baseline"
              >
                <span className="text-sm font-semibold tabular-nums tracking-[-0.2px] text-text-accent">
                  {node.num}
                </span>
                <div className="space-y-2">
                  <h3 className="text-lg/snug font-semibold tracking-[-0.3px] text-foreground">
                    {node.title}
                  </h3>
                  <p className="text-base/relaxed -tracking-[0.2px] text-text-gray max-w-[56ch]">
                    {node.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
