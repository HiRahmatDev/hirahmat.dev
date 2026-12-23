"use client";

import { useRef } from "react";
import Image from "next/image";

import { gsap, ScrollTrigger, useGSAP } from "@/app/lib/gsap";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import backAccent from "@/public/images/back-accent.png";
import frontAccent from "@/public/images/front-accent.png";
import middleAccent from "@/public/images/middle-accent.png";
import rahmatHero from "@/public/images/rahmat-hidayatullah-hero.png";
import threeLines from "@/public/svgs/three-lines.svg";
import vectorBackgroundHero from "@/public/svgs/vector-background-hero.svg";

type ParallaxSetterPair = {
  x: gsap.QuickToFunc;
  y: gsap.QuickToFunc;
};

export function DynamicHeroImage() {
  const locale = useLocale();
  const portraitAlt = getDictionary(locale).hero.portraitAlt;
  const backAccentRef = useRef<HTMLImageElement>(null);
  const middleAccentRef = useRef<HTMLImageElement>(null);
  const frontAccentRef = useRef<HTMLImageElement>(null);
  const threeLinesRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const floatingOffsets = useRef({
    back: 0,
    middle: 0,
    front: 0,
    lines: 0,
  });

  const parallaxSetters = useRef<{
    back?: ParallaxSetterPair;
    middle?: ParallaxSetterPair;
    front?: ParallaxSetterPair;
    lines?: ParallaxSetterPair;
  }>({});

  useGSAP(() => {
    const mm = gsap.matchMedia();

    mm.add(
      "(min-width: 767px) and (prefers-reduced-motion: no-preference)",
      () => {
        // Floating animation
        const floatConfigs = [
          { ref: backAccentRef, key: "back", floatY: 5, duration: 2 },
          { ref: middleAccentRef, key: "middle", floatY: 10, duration: 2.5 },
          { ref: threeLinesRef, key: "lines", floatY: 10, duration: 2.5 },
          { ref: frontAccentRef, key: "front", floatY: 20, duration: 2.8 },
        ] as const;

        floatConfigs.forEach(({ ref, key, floatY, duration }) => {
          if (!ref.current) return;
          // Setup quick setters for parallax (both X and Y)
          parallaxSetters.current[key] = {
            x: gsap.quickTo(ref.current, "x", { duration: 0.3 }),
            y: gsap.quickTo(ref.current, "y", { duration: 0.3 }),
          };

          // Floating animation
          gsap.to(floatingOffsets.current, {
            [key]: floatY,
            duration,
            ease: "sine.inOut",
            repeat: -1,
            yoyo: true,
            onUpdate: () => {
              // On each floating update, merge with parallax
              const parallaxY = ref.current?.dataset.parallaxY
                ? Number(ref.current.dataset.parallaxY)
                : 0;
              parallaxSetters.current[key]?.y(
                parallaxY + floatingOffsets.current[key],
              );
            },
            scrollTrigger: {
              trigger: containerRef.current,
              toggleActions: "play pause play pause",
            },
          });
        });

        // Mousemove handler
        const handleMouseMove = (e: MouseEvent) => {
          const containerEl = containerRef.current as HTMLDivElement;
          if (!containerEl) return;
          const isInView = ScrollTrigger.isInViewport(containerEl);

          if (!isInView) return;
          const w = window.innerWidth;
          const h = window.innerHeight;
          const x = (e.clientX - w / 2) / w;
          const y = (e.clientY - h / 2) / h;

          // Parallax factors
          const parallaxConfigs = [
            { ref: backAccentRef, key: "back", factor: -10 },
            { ref: middleAccentRef, key: "middle", factor: 5 },
            { ref: threeLinesRef, key: "lines", factor: 5 },
            { ref: frontAccentRef, key: "front", factor: 20 },
          ] as const;

          parallaxConfigs.forEach(({ ref, key, factor }) => {
            if (ref.current) {
              const parallaxY = y * factor;
              ref.current.dataset.parallaxY = String(parallaxY);
              // Merge floating and parallax using quickTo setters
              parallaxSetters.current[key]?.y(
                parallaxY + floatingOffsets.current[key],
              );
              parallaxSetters.current[key]?.x(x * factor);
            }
          });
        };

        document.addEventListener("mousemove", handleMouseMove);

        return () => {
          document.removeEventListener("mousemove", handleMouseMove);
        };
      },
    );
  });

  return (
    <div
      ref={containerRef}
      className="min-w-98.75 pb-20 hidden md:block h-full"
    >
      <div className="h-full">
        <div className="relative h-full hero-image mr-6">
          <Image
            src={vectorBackgroundHero}
            alt=""
            className="absolute -left-8 bottom-0 max-w-[120%] pointer-events-none"
          />
          <Image
            ref={backAccentRef}
            width={90}
            src={backAccent}
            alt=""
            role="presentation"
            quality={85}
            className="absolute bottom-0 right-0 pointer-events-none"
          />
          <Image
            src={rahmatHero}
            alt={portraitAlt}
            className="absolute mask-no-repeat mask-cover"
            loading="eager"
            fetchPriority="high"
            quality={85}
            sizes="395px"
            style={{
              left: 0,
              bottom: 0,
              maskImage: "url('/svgs/mask-image-hero.svg')",
              maskPosition: "-32px 50%",
            }}
          />
          <Image
            ref={middleAccentRef}
            src={middleAccent}
            alt=""
            role="presentation"
            quality={85}
            sizes="415px"
            className="absolute max-w-[105%] bottom-0 -right-5 pointer-events-none"
          />
          <Image
            ref={frontAccentRef}
            src={frontAccent}
            alt=""
            role="presentation"
            quality={85}
            sizes="455px"
            className="absolute max-w-[115%] bottom-0 -right-4.25 pointer-events-none"
          />
          <Image
            ref={threeLinesRef}
            src={threeLines}
            alt=""
            role="presentation"
            className="absolute top-24.5 pointer-events-none"
          />
        </div>
      </div>
    </div>
  );
}
