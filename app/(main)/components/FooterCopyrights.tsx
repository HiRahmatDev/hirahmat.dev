"use client";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { getDictionary } from "@/app/lib/i18n/dictionary";

export function FooterCopyrights() {
  const locale = useLocale();
  const dict = getDictionary(locale);

  return (
    <div className="container pt-6 pb-11">
      <p className="text-center text-text-gray text-sm/[20px] tracking-[-0.3px]">
        {dict.footer.copyright}
      </p>
    </div>
  );
}
