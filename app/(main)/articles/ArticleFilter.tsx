"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import type { ArticleFilterCategory } from "@/app/lib/content/types";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { getCategoryLabel } from "@/app/lib/i18n/dictionary";
import { isCategoryValid } from "./lib/utils";

export function ArticleFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locale = useLocale();

  const categoryParam = searchParams.get("category");
  const filter = isCategoryValid(categoryParam) ? categoryParam : "All";

  const handleFilterChange = (type: ArticleFilterCategory) => {
    const params = new URLSearchParams(searchParams.toString());
    if (type === "All") {
      params.delete("category");
    } else {
      params.set("category", type);
    }

    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  };

  return (
    <div className="flex flex-wrap gap-2">
      {(["All", "Jurnal Proyek", "Blog"] as ArticleFilterCategory[]).map(
        (type) => (
          <div key={type}>
            <button
              type="button"
              className="group rounded-full"
              onPointerDown={() => handleFilterChange(type)}
              onKeyDown={(e) => {
                if (!["Enter", "Space"].includes(e.code)) return;
                handleFilterChange(type);
              }}
            >
              <div
                className={`px-4 py-2 rounded-full text-sm font-medium cursor-pointer group-animate-hover ${
                  filter === type
                    ? "bg-accent text-white"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                }`}
              >
                {getCategoryLabel(type, locale)}
              </div>
            </button>
          </div>
        ),
      )}
    </div>
  );
}
