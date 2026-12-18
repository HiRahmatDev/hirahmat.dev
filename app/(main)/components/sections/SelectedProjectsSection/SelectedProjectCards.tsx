"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { localizePath } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import type { SelectedProjectDisplayItem } from "@/app/lib/i18n/projects";

type SelectedProjectCardsProps = {
  selectedProjects: SelectedProjectDisplayItem[];
  hasMore: boolean;
};

export function SelectedProjectCards({
  selectedProjects,
  hasMore,
}: SelectedProjectCardsProps) {
  const locale = useLocale();
  const dict = getDictionary(locale).selectedProjects;

  return (
    <div className="pb-10 [&::-webkit-scrollbar]:hidden overflow-x-auto -mx-6 sm:-mx-10">
      <div className="flex gap-4 [&>div]:shrink-0">
        <div className="w-2 sm:w-6" />
        {(selectedProjects || []).map((project, index) => (
          <SelectedProjectCard
            key={project.id}
            project={project}
            index={index}
            ctaLabel={
              project.ctaKind === "detail" ? dict.detailCta : dict.liveCta
            }
          />
        ))}
        {hasMore && (
          <div className="h-full flex items-center">
            <Link
              href={localizePath("/articles?category=Jurnal+Proyek", locale)}
              className="group flex flex-col items-center justify-center gap-4 w-50 h-54.25 rounded-3xl border-2 border-dashed border-zinc-200 hover:border-accent hover:bg-accent/5 transition-colors"
            >
              <div className="w-12 h-12 rounded-full bg-zinc-100 group-hover:bg-accent group-hover:text-white flex items-center justify-center transition-colors">
                <ArrowRight className="w-6 h-6" />
              </div>
              <span className="font-medium text-zinc-600 group-hover:text-text-accent transition-colors">
                {dict.viewMore}
              </span>
            </Link>
          </div>
        )}
        <div className="w-2 sm:w-6" />
      </div>
    </div>
  );
}

type SelectedProjectCardProps = {
  project: SelectedProjectDisplayItem;
  index: number;
  ctaLabel: string;
};

function SelectedProjectCard({
  project,
  ctaLabel,
}: SelectedProjectCardProps) {
  return (
    <div className="h-full">
      <div className="rounded-3xl bg-accent w-109.75 h-54.25 shadow-xl flex gap-3 text-white overflow-hidden">
        <div className="w-full py-5 pl-5 flex flex-col justify-between gap-3 *:max-w-fit">
          <div className="space-y-2.5">
            <h3 className="font-semibold text-xl/[24px] tracking-[-0.35px] max-w-44 line-clamp-2">
              {project.title}
            </h3>
            <p className="text-sm/[20px] max-w-42 line-clamp-3 text-white/90">
              {project.summary}
            </p>
          </div>
          {project.isExternal ? (
            <a
              href={project.href}
              target="_blank"
              rel="noopener noreferrer"
              className="white-outline-button animate-hover"
            >
              {ctaLabel}
            </a>
          ) : (
            <Link
              href={project.href}
              className="white-outline-button animate-hover"
            >
              {ctaLabel}
            </Link>
          )}
        </div>
        {project.cover && (
          <div className="shrink-0 min-w-26 py-5 pr-5 relative">
            <div className="absolute -left-32.5 -bottom-12 blur-[1px] opacity-60">
              <div className="relative w-94.5 h-46.75 shadow-2xl rounded-md -rotate-2 overflow-hidden">
                <Image
                  src={project.cover}
                  alt=""
                  fill
                  quality={10}
                  sizes="10vw"
                  className="object-cover right-0"
                />
              </div>
            </div>
            <div className="absolute -left-30 -bottom-10.5">
              <div className="relative w-94.5 h-46.75 shadow-2xl rounded-md rotate-2 overflow-hidden">
                <Image
                  src={project.cover}
                  alt=""
                  fill
                  quality={25}
                  sizes="(max-width: 768px) 50vw, 30vw"
                  className="object-cover right-0 project-image"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
