"use client";

import React, { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import {
  buildLocaleSwitchHref,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  SUPPORTED_LOCALES,
  type Locale,
} from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";

function persistLocalePreference(targetLocale: Locale) {
  if (typeof document !== "undefined") {
    document.cookie = `${LOCALE_COOKIE_NAME}=${targetLocale}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCALE_COOKIE_NAME, targetLocale);
    } catch {
      // Ignore storage quota or privacy-mode errors; cookie carries the preference.
    }
  }
}

function LocaleToggleInner({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const label = getDictionary(locale).nav.switchLanguage;
  const searchStr = searchParams.toString();

  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex items-center rounded-full border border-black/10 bg-[#f6f6f6] p-0.5 shrink-0"
    >
      {SUPPORTED_LOCALES.map((code) => {
        const active = locale === code;
        const href = buildLocaleSwitchHref(pathname, searchStr, code);

        return (
          <a
            key={code}
            href={href}
            hrefLang={code}
            aria-current={active ? "page" : undefined}
            onClick={(event) => {
              persistLocalePreference(code);
              if (active) {
                event.preventDefault();
              }
            }}
            className={
              "rounded-full px-2.5 py-1 font-mono text-xs font-semibold uppercase tracking-[0.04em] leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent " +
              (active
                ? "bg-white text-text-accent shadow-xs"
                : "text-text-gray hover:text-foreground")
            }
          >
            {code}
          </a>
        );
      })}
    </div>
  );
}

function LocaleToggleFallback({ locale }: { locale: Locale }) {
  const label = getDictionary(locale).nav.switchLanguage;

  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex items-center rounded-full border border-black/10 bg-[#f6f6f6] p-0.5 shrink-0"
    >
      {SUPPORTED_LOCALES.map((code) => {
        const active = locale === code;
        return (
          <span
            key={code}
            aria-current={active ? "page" : undefined}
            className={
              "rounded-full px-2.5 py-1 font-mono text-xs font-semibold uppercase tracking-[0.04em] leading-none " +
              (active ? "bg-white text-text-accent shadow-xs" : "text-text-gray")
            }
          >
            {code}
          </span>
        );
      })}
    </div>
  );
}

export function LocaleToggle() {
  const locale = useLocale();

  return (
    <Suspense fallback={<LocaleToggleFallback locale={locale} />}>
      <LocaleToggleInner locale={locale} />
    </Suspense>
  );
}
