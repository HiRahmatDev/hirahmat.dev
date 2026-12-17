"use client";

import React from "react";

import { GreenText } from "../GreenText";
import { gsap, useGSAP } from "@/app/lib/gsap";
import { takeOverReveal } from "@/app/lib/reveal";

const CV_DOWNLOAD_URL =
  "https://drive.usercontent.google.com/u/0/uc?id=1MvSPb6mB1oKSev2R-l9FDJ4F61M3Ijw0&export=download";

const VIDEO_CONTEST_URL = "https://youtu.be/LhPnxK-lPE8?si=2w-MaGbgcO6sfg7L";

function VideoContestLink() {
  return (
    <a
      href={VIDEO_CONTEST_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="font-bold text-text-accent hover:text-accent-hover animate-hover inline-block"
    >
      lomba iklan video
    </a>
  );
}

const JOURNEY_NODES = [
  {
    num: "01",
    title: "Rasa Penasaran",
    body: (
      <>
        Saya mulai dari luar pendidikan formal di bidang teknologi. Saat SMA,
        waktu luang saya habiskan untuk <strong>install ulang Windows</strong>{" "}
        dan ngoprek komputer teman-teman agar tahu cara kerjanya.
      </>
    ),
  },
  {
    num: "02",
    title: "Bahasa & Visual",
    body: (
      <>
        Saat kuliah, saya mengambil jurusan{" "}
        <strong>Pendidikan Bahasa Arab (PBA)</strong>. Belajar tata bahasa
        membuat saya melihat bahwa bahasa punya aturan terstruktur, mirip
        seperti pemrograman. Di masa itu, minat saya pada desain visual
        berkembang hingga membawa saya menang <VideoContestLink />.
      </>
    ),
  },
  {
    num: "03",
    title: "Produk Web",
    body: (
      <>
        Saya ingin memadukan keterampilan visual dengan logika, lalu bergabung
        dengan bootcamp Fullstack Web di Arkademy (sekarang{" "}
        <strong>Pijar Camp</strong> dan <strong>Fazztrack</strong>). Sejak
        2019, saya membangun aplikasi frontend untuk digunakan langsung di NERA.
      </>
    ),
  },
  {
    num: "04",
    title: "Era Orkestrasi AI",
    body: (
      <>
        Kini, saya memadukan ketelitian dalam membangun frontend dengan alur
        kerja AI multiagen agar tim bisa merilis software yang andal dengan
        rapi. Di luar pekerjaan sehari-hari, saya bereksperimen dengan desain
        antarmuka, animasi kecil, dan alat sederhana untuk kebutuhan pribadi.
      </>
    ),
  },
] as const;

export function AboutMeSection() {
  const containerRef = React.useRef<HTMLElement>(null);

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
              Siapa <GreenText>Saya</GreenText>?
            </h2>
            <p className="about-reveal-lead reveal-on-scroll text-base/relaxed sm:text-lg/relaxed -tracking-[0.2px] text-text-gray max-w-[36ch]">
              Saya membangun antarmuka web di NERA dan merancang alur kerja AI
              multiagen agar produk siap dirilis dengan rapi.
            </p>
          </div>

          <dl className="about-reveal-lead reveal-on-scroll border-t border-black/10 pt-5 space-y-2 font-mono text-xs sm:text-sm tracking-[-0.3px] text-text-gray">
            <div>
              <dt className="sr-only">Peran saat ini</dt>
              <dd>NERA · 2019–Sekarang</dd>
            </div>
            <div>
              <dt className="sr-only">Fokus</dt>
              <dd>Fokus · Frontend &amp; Orkestrasi AI</dd>
            </div>
            <div>
              <dt className="sr-only">Lokasi</dt>
              <dd>Tasikmalaya, ID</dd>
            </div>
          </dl>

          <div className="about-reveal-lead reveal-on-scroll pt-1">
            <a
              href={CV_DOWNLOAD_URL}
              rel="noopener noreferrer"
              className="text-lg/[24px] tracking-[-0.7px] font-mono font-bold text-text-accent hover:text-accent-hover animate-hover inline-block"
            >
              <u>Unduh CV</u> ↗
            </a>
          </div>
        </div>

        <div className="md:col-span-7 space-y-8">
          <p className="about-reveal-item reveal-on-scroll text-lg/relaxed sm:text-xl/relaxed font-medium tracking-[-0.3px] text-foreground">
            Saya mulai tertarik pada software karena ingin tahu cara kerja
            komputer dan bahasa. Rasa penasaran itu membawa saya menekuni bidang
            frontend selama enam tahun dan merancang alur kerja AI multiagen.
          </p>

          <ol className="border-t border-black/10 divide-y divide-black/10">
            {JOURNEY_NODES.map((node) => (
              <li
                key={node.num}
                className="about-reveal-item reveal-on-scroll py-6 last:pb-0 grid grid-cols-1 sm:grid-cols-[44px_1fr] gap-2 sm:gap-5 items-baseline"
              >
                <span className="font-mono text-sm font-medium tracking-[-0.3px] text-text-accent">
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
