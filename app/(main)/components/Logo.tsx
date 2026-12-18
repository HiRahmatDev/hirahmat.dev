"use client";

import Link from "next/link";
import { twJoin } from "tailwind-merge";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { localizePath } from "@/app/lib/i18n/config";
import { GreenText } from "./GreenText";

export function Logo() {
  const locale = useLocale();

  return (
    <Link
      className={twJoin(
        "font-mono font-bold animate-hover -rotate-1",
        "text-lg/[40px] md:text-xl/[44px] tracking-[-1.5px]",
      )}
      href={localizePath("/", locale)}
    >
      {"<"}
      HiRahmat.<GreenText>Dev</GreenText>
      {"/>"}
    </Link>
  );
}
