import Link from "next/link";

import { type Locale, localizePath } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";

export function NotFoundView({
  locale = "en",
  homeHref,
}: {
  locale?: Locale;
  homeHref?: string;
}) {
  const dict = getDictionary(locale).notFound;
  const href = homeHref ?? localizePath("/", locale);
  const isExternal = /^https?:\/\//i.test(href);
  const ctaClassName = "cta-button max-w-fit mx-auto animate-hover";

  return (
    <div className="container h-[620px]">
      <div className="pb-20 text-center flex flex-col gap-6 justify-center h-full">
        <div>
          <h1 className="font-bold text-5xl/[58px] tracking-[-2.5px]">
            <span className="text-red-600/6 text-9xl leading-none tracking-[-10px]">
              404
            </span>
            <br />
            {dict.title}
          </h1>
          <p className="text-base/[24px] tracking-[-0.4px]">{dict.desc}</p>
        </div>
        {isExternal ? (
          <a href={href} className={ctaClassName}>
            {dict.cta}
          </a>
        ) : (
          <Link href={href} className={ctaClassName}>
            {dict.cta}
          </Link>
        )}
      </div>
    </div>
  );
}
