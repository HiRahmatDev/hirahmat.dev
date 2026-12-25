import { ArrowUpRight } from "lucide-react";

import { DynamicElapsedTime } from "./DynamicElapsedTime";
import { VisualAccent } from "./VisualAccent";

const SINCE_DATE_ISO = "2025-10-07T14:35:00+07:00";

export function NgopiFooter({
  inReadingMode = false,
  portfolioHref = "https://hirahmat.dev",
}: {
  inReadingMode?: boolean;
  portfolioHref?: string;
}) {
  return (
    <footer className="bg-(--ngopi-green-surface)">
      <div
        className={
          (inReadingMode ? "max-w-204" : "max-w-300") +
          " mx-auto px-7 sm:px-12 pt-10 pb-10 sm:pb-20 overflow-hidden flex flex-col sm:flex-row gap-6 sm:gap-0 items-start sm:items-end justify-between"
        }
      >
        <div>
          <VisualAccent variant="secondary" />
          <p
            className={
              "font-bold text-2xl/tight sm:text-[28px]/tight mt-3 mb-4 max-w-[320px]" +
              (inReadingMode ? "" : " lg:max-w-[unset]")
            }
          >
            Senang bisa berbagi{" "}
            <span className="text-(--ngopi-green)">tulisan.</span>
          </p>
          <a
            href={portfolioHref}
            className="inline-flex items-center gap-1.5 text-sm font-medium ngopi-mono text-(--ngopi-ink)/65 hover:text-(--ngopi-green) transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--ngopi-green) rounded"
          >
            <span>&lt;hirahmat.dev/&gt;</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </div>
        <p className="font-medium text-(--ngopi-ink)/60 text-sm/normal text-left sm:text-right">
          Hasil ngopinya Rahmat selama{" "}
          <DynamicElapsedTime startDateIso={SINCE_DATE_ISO} />
          <br />
          #<em>NulisAjaDulu</em>
        </p>
      </div>
    </footer>
  );
}
