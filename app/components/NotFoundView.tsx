import Link from "next/link";

import { type Locale, localizePath } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";

export function NotFoundView({ locale = "en" }: { locale?: Locale }) {
  const dict = getDictionary(locale).notFound;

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
        <Link
          href={localizePath("/", locale)}
          className="cta-button max-w-fit mx-auto animate-hover"
        >
          {dict.cta}
        </Link>
      </div>
    </div>
  );
}
