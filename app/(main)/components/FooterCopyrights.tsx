"use client";

import { useEffect, useState } from "react";

import {
  formatCopyrightYears,
  getBuildCopyrightYear,
  resolveCopyrightYear,
} from "@/app/lib/copyright";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { getDictionary } from "@/app/lib/i18n/dictionary";

const BUILD_YEAR = getBuildCopyrightYear();

export function FooterCopyrights() {
  const locale = useLocale();
  const dict = getDictionary(locale);
  const [year, setYear] = useState<number>(BUILD_YEAR);

  useEffect(() => {
    const resolved = resolveCopyrightYear(BUILD_YEAR, new Date().getFullYear());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync the year with the client clock after hydration
    if (resolved !== BUILD_YEAR) setYear(resolved);
  }, []);

  return (
    <div className="container pt-6 pb-11">
      <p className="text-center text-text-gray text-sm/[20px] tracking-[-0.3px]">
        © <span className="tabular-nums">{formatCopyrightYears(year)}</span>{" "}
        {dict.footer.copyrightSuffix}
      </p>
    </div>
  );
}
