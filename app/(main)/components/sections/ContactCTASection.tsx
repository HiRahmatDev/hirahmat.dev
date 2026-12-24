"use client";

import { Mail } from "lucide-react";
import Image from "next/image";
import React from "react";

import { CustomEase, gsap, useGSAP, ScrollTrigger } from "@/app/lib/gsap";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { takeOverReveal } from "@/app/lib/reveal";
import backgroundFooterContactCtaPng from "@/public/images/background-footer-contact-cta.png";
import { CTAButton } from "../CTAButton";
import { getCtaCopy } from "../cta/copy";

export function ContactCTASection() {
  const locale = useLocale();
  const ctaCopy = getCtaCopy(locale);
  const ctaRef = React.useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (!ctaRef.current) return;
    if (!takeOverReveal(ctaRef.current)) return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: reduce)", () => {
      gsap.set(ctaRef.current, { autoAlpha: 1 });
    });

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: ctaRef.current,
          start: "top bottom-=120px",
          end: "top bottom-=120px",
          toggleActions: "play none reverse none",
        },
      });

      tl.from(ctaRef.current, {
        y: 20,
        duration: 0.5,
        scale: 0.96,
        autoAlpha: 0,
        ease: CustomEase.create(
          "custom",
          "M0,0 C0.018,0.132 0.026,0.291 0.083,0.513 0.139,0.733 0.187,0.875 0.231,0.942 0.295,1.039 0.37,1.111 0.534,1.037 0.61,1.002 0.71,1 0.8,1 0.837,1 0.95,1 1,1 ",
        ),
      });
    });
  });

  React.useLayoutEffect(() => {
    let resizeObserver: ResizeObserver | null = null;

    const refreshScrollTrigger = () => {
      ScrollTrigger.refresh();
    };

    // Watch for DOM changes (like when ArticlesList loads)
    resizeObserver = new ResizeObserver(refreshScrollTrigger);
    resizeObserver.observe(document.body);

    // Initial refresh after page load
    if (document.readyState === "complete") {
      ScrollTrigger.refresh();
    } else {
      window.addEventListener("load", () => ScrollTrigger.refresh());
    }

    return () => {
      resizeObserver?.disconnect();
    };
  }, []);

  return (
    <section
      id="contact"
      data-nosnippet=""
      className="container py-6 scroll-mt-24 cta-surface"
    >
      <div
        ref={ctaRef}
        className="reveal-on-scroll p-6 sm:p-7 bg-accent text-white rounded-[20px] relative overflow-hidden"
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="flex items-start gap-3 max-w-[46ch]">
            <Mail className="shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-lg/[24px] sm:text-xl/[26px] font-semibold tracking-[-0.35px]">
                {ctaCopy.banner.title}
              </h2>
              <p className="text-sm/[22px] sm:text-base/[24px] text-white/90 tracking-[-0.2px]">
                {ctaCopy.banner.body}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <CTAButton
              align="end"
              className="bg-white hover:bg-white/95 active:bg-white/90 text-accent shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            />
          </div>
        </div>

        <Image
          src={backgroundFooterContactCtaPng}
          alt=""
          aria-hidden="true"
          placeholder="blur"
          height={128}
          quality={10}
          className="w-auto h-auto absolute top-[50%] right-0 translate-y-[-50%] opacity-40 pointer-events-none"
        />
      </div>
    </section>
  );
}
