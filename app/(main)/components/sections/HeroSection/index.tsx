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
import { NgopiWhisperDialog } from "./NgopiWhisperDialog";
import { StaticHeroImage } from "./StaticHeroImage";
import "./ngopi-gate.css";

const STEP_TIMEOUT_MS = 4000;

export function HeroSection() {
  const containerRef = React.useRef<HTMLElement>(null);
  const locale = useLocale();
  const hero = getDictionary(locale).hero;

  const stepRef = React.useRef<0 | 1 | 2>(0);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulseTimersRef = React.useRef<
    Map<HTMLElement, ReturnType<typeof setTimeout>>
  >(new Map());

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [unlockLoading, setUnlockLoading] = React.useState(false);
  const [unlockError, setUnlockError] = React.useState("");
  const [enterUrl, setEnterUrl] = React.useState<string | null>(null);

  const clearStepTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearAllPulses = React.useCallback(() => {
    for (const [el, timer] of pulseTimersRef.current.entries()) {
      clearTimeout(timer);
      el.classList.remove("ngopi-egg-pulse");
    }
    pulseTimersRef.current.clear();
    containerRef.current
      ?.querySelectorAll<HTMLElement>(".ngopi-egg-pulse")
      .forEach((el) => el.classList.remove("ngopi-egg-pulse"));
  }, []);

  React.useEffect(() => {
    const handlePageTransition = () => {
      clearStepTimer();
      stepRef.current = 0;
      clearAllPulses();
    };
    window.addEventListener("pagehide", handlePageTransition);
    window.addEventListener("pageshow", handlePageTransition);
    return () => {
      window.removeEventListener("pagehide", handlePageTransition);
      window.removeEventListener("pageshow", handlePageTransition);
      clearStepTimer();
      clearAllPulses();
    };
  }, [clearAllPulses, clearStepTimer]);

  const requestUnlock = React.useCallback(async () => {
    setUnlockLoading(true);
    setUnlockError("");
    setEnterUrl(null);
    try {
      const res = await fetch("/api/ngopi/unlock", {
        method: "POST",
        credentials: "same-origin",
      });
      const json = (await res.json().catch(() => ({}))) as {
        enterUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.enterUrl) {
        throw new Error(json.error || "Pintu belum bisa dibuka sekarang.");
      }
      setEnterUrl(json.enterUrl);
    } catch (err) {
      setUnlockError(
        err instanceof Error
          ? err.message
          : "Pintu belum bisa dibuka sekarang.",
      );
    } finally {
      setUnlockLoading(false);
    }
  }, []);

  const triggerElementPulse = React.useCallback((el: HTMLElement) => {
    const prevTimer = pulseTimersRef.current.get(el);
    if (prevTimer !== undefined) {
      clearTimeout(prevTimer);
      pulseTimersRef.current.delete(el);
    }

    el.classList.remove("ngopi-egg-pulse");
    // Restart CSS keyframe cleanly if tapped repeatedly
    void el.getBoundingClientRect();
    el.classList.add("ngopi-egg-pulse");

    const cleanup = () => {
      el.classList.remove("ngopi-egg-pulse");
      const active = pulseTimersRef.current.get(el);
      if (active !== undefined) {
        clearTimeout(active);
        pulseTimersRef.current.delete(el);
      }
    };

    el.addEventListener("animationend", cleanup, { once: true });
    el.addEventListener("animationcancel", cleanup, { once: true });
    // Fallback cleanup when prefers-reduced-motion disables the keyframe
    pulseTimersRef.current.set(el, setTimeout(cleanup, 350));
  }, []);

  const handleHeadingClick = React.useCallback(
    (event: React.MouseEvent<HTMLHeadingElement>) => {
      const target =
        event.target instanceof HTMLElement
          ? event.target.closest<HTMLElement>(".text-accent")
          : null;
      if (!target) return;

      const label = target.textContent?.trim();
      if (label === "Hi") {
        clearStepTimer();
        stepRef.current = 1;
        triggerElementPulse(target);
        timerRef.current = setTimeout(() => {
          stepRef.current = 0;
        }, STEP_TIMEOUT_MS);
        return;
      }

      if (label === "Rahmat") {
        if (stepRef.current === 1) {
          clearStepTimer();
          stepRef.current = 2;
          triggerElementPulse(target);
          timerRef.current = setTimeout(() => {
            stepRef.current = 0;
          }, STEP_TIMEOUT_MS);
        } else {
          clearStepTimer();
          stepRef.current = 0;
        }
        return;
      }

      if (label === "Dev") {
        if (stepRef.current === 2) {
          clearStepTimer();
          stepRef.current = 0;
          triggerElementPulse(target);
          setDialogOpen(true);
          void requestUnlock();
        } else {
          clearStepTimer();
          stepRef.current = 0;
        }
      }
    },
    [clearStepTimer, requestUnlock, triggerElementPulse],
  );

  return (
    <section
      ref={containerRef}
      className="container flex flex-col justify-center md:justify-start md:flex-row gap-12 md:gap-8 min-h-max md:h-150 pt-12 pb-20 md:py-0"
    >
      <div className="md:pb-14 flex flex-col items-center md:items-start justify-center gap-8 w-full *:max-w-fit text-center md:text-left">
        <div className="space-y-2 md:space-y-3">
          <h1
            onClick={handleHeadingClick}
            className="ngopi-hero-heading font-bold leading-0 tracking-[-1.5px] md:tracking-[-2px]"
          >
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
            className="group inline-flex items-center text-sm sm:text-base font-semibold tracking-[-0.2px] text-text-gray hover:text-text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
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

      <NgopiWhisperDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        enterUrl={enterUrl}
        loading={unlockLoading}
        error={unlockError}
        onRetry={() => void requestUnlock()}
      />
    </section>
  );
}
