import type { ArticleFilterCategory } from "@/app/lib/content/types";

export function isCategoryValid(
  category?: string | string[] | null,
): category is ArticleFilterCategory {
  return (
    category === "All" || category === "Blog" || category === "Jurnal Proyek"
  );
}
