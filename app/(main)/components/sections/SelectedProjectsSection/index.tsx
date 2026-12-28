import { contentRepo } from "@/app/lib/content";
import type { Locale } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import { resolveSelectedProjects } from "@/app/lib/i18n/projects";
import { GreenText } from "../../GreenText";
import { SelectedProjectCards } from "./SelectedProjectCards";

export async function SelectedProjectsSection({
  locale = "en",
}: {
  locale?: Locale;
}) {
  const [allProjects, publishedArticles] = await Promise.all([
    contentRepo.listProjects(),
    contentRepo.listArticles({ locale, includeDrafts: false }),
  ]);
  const publishedArticleSlugs = new Set(
    publishedArticles.map((article) => article.slug),
  );
  const hasPublishedProjectJournals = publishedArticles.some(
    (article) => article.category === "Jurnal Proyek",
  );
  const { items, hasMore } = resolveSelectedProjects(allProjects, locale, {
    limit: 6,
    publishedArticleSlugs,
    hasPublishedProjectJournals,
  });
  const dict = getDictionary(locale).selectedProjects;

  return (
    <section className="container py-8 sm:pt-6">
      <div className="space-y-8">
        <div className="space-y-1 md:space-y-2">
          <h2 className="text-2xl/[36px] sm:text-4xl/[44px] tracking-[-0.5px] sm:tracking-[-1px] font-bold">
            {dict.headingLead}
            <GreenText>{dict.headingHighlight}</GreenText>
          </h2>
          <p className="text-base sm:text-lg max-w-[60ch] -tracking-[.2px] text-gray-600">
            {dict.desc}
          </p>
        </div>
        <SelectedProjectCards selectedProjects={items} hasMore={hasMore} />
      </div>
    </section>
  );
}

function Skeletons() {
  return (
    <section className="container py-8 sm:pt-6">
      <div className="space-y-8">
        <div className="space-y-1 md:space-y-2">
          <div className="text-2xl/[36px] sm:text-4xl/[44px] h-lh w-50 bg-gray-100 animate-pulse rounded-2xl" />
          <div className="text-base sm:text-lg h-lh w-100 bg-gray-100 animate-pulse rounded-2xl" />
        </div>
        <div className="pb-10 [&::-webkit-scrollbar]:hidden overflow-x-auto -mx-6 sm:-mx-10">
          <div className="flex gap-4 [&>div]:shrink-0">
            <div className="w-2 sm:w-6" />
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                className="w-109.75 h-54.25 rounded-3xl bg-gray-100 animate-pulse"
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

SelectedProjectsSection.Skeletons = Skeletons;
