"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { twMerge } from "tailwind-merge";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { localizePath } from "@/app/lib/i18n/config";
import { getDictionary } from "@/app/lib/i18n/dictionary";
import type { SelectedProjectDisplayItem } from "@/app/lib/i18n/projects";

type SelectedProjectCardsProps = {
  selectedProjects: SelectedProjectDisplayItem[];
  hasMore: boolean;
};

const SCROLL_DISTANCE_PX = 420;
const SCROLL_EDGE_THRESHOLD_PX = 4;

export function SelectedProjectCards({
  selectedProjects,
  hasMore,
}: SelectedProjectCardsProps) {
  const scrollableRef = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const dict = getDictionary(locale).selectedProjects;
  const showScrollButtons = selectedProjects.length > 2;
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(showScrollButtons);

  const updateScrollEdges = useCallback(() => {
    const el = scrollableRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > SCROLL_EDGE_THRESHOLD_PX);
    setCanScrollRight(
      el.scrollLeft + el.clientWidth <
        el.scrollWidth - SCROLL_EDGE_THRESHOLD_PX,
    );
  }, []);

  useEffect(() => {
    if (!showScrollButtons) return;
    const el = scrollableRef.current;
    if (!el) return;
    updateScrollEdges();
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateScrollEdges)
        : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [showScrollButtons, selectedProjects.length, updateScrollEdges]);

  function scrollLeft() {
    scrollableRef.current?.scrollBy({
      left: -SCROLL_DISTANCE_PX,
      behavior: "smooth",
    });
  }

  function scrollRight() {
    scrollableRef.current?.scrollBy({
      left: SCROLL_DISTANCE_PX,
      behavior: "smooth",
    });
  }

  return (
    <div className="relative">
      {showScrollButtons && (
        <>
          <ProjectScrollButton
            className="-left-3 -translate-x-1/2"
            visible={canScrollLeft}
            onClick={scrollLeft}
            ariaLabel={dict.scrollLeft}
          >
            <ChevronLeft />
          </ProjectScrollButton>
          <ProjectScrollButton
            className="-right-3 translate-x-1/2"
            visible={canScrollRight}
            onClick={scrollRight}
            ariaLabel={dict.scrollRight}
          >
            <ChevronRight />
          </ProjectScrollButton>
        </>
      )}
      <div
        ref={scrollableRef}
        onScroll={updateScrollEdges}
        className="pb-10 [&::-webkit-scrollbar]:hidden overflow-x-auto -mx-6 sm:-mx-10"
      >
        <div className="flex gap-4 [&>div]:shrink-0">
          <div className="w-2 sm:w-6" />
          {(selectedProjects || []).map((project) => (
            <SelectedProjectCard
              key={project.id}
              project={project}
              ctaLabel={
                project.ctaKind === "detail"
                  ? dict.detailCta
                  : project.ctaKind === "live"
                    ? dict.liveCta
                    : undefined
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
    </div>
  );
}

type SelectedProjectCardProps = {
  project: SelectedProjectDisplayItem;
  ctaLabel?: string;
};

function ProjectCta({
  href,
  isExternal,
  label,
}: {
  href: string;
  isExternal: boolean;
  label: string;
}) {
  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="white-outline-button animate-hover"
      >
        {label}
      </a>
    );
  }
  return (
    <Link href={href} className="white-outline-button animate-hover">
      {label}
    </Link>
  );
}

function SelectedProjectCard({
  project,
  ctaLabel,
}: SelectedProjectCardProps) {
  if (project.cover) {
    return (
      <div className="h-full">
        <div className="rounded-3xl bg-accent w-109.75 h-54.25 shadow-xl flex gap-3 text-white overflow-hidden">
          <div className="w-full py-5 pl-5 flex flex-col justify-between gap-3 *:max-w-fit">
            <div className="space-y-2.5">
              <h3 className="font-semibold text-xl/[24px] tracking-[-0.35px] max-w-44 line-clamp-2">
                {project.title}
              </h3>
              <p className="text-sm/[20px] max-w-42 line-clamp-3 text-emerald-50">
                {project.summary}
              </p>
            </div>
            {project.href && ctaLabel ? (
              <ProjectCta
                href={project.href}
                isExternal={project.isExternal}
                label={ctaLabel}
              />
            ) : (
              <p className="font-mono text-xs/[16px] tracking-[-0.2px] text-emerald-50 max-w-42 truncate">
                {project.year} · {project.role}
              </p>
            )}
          </div>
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
        </div>
      </div>
    );
  }

  return (
    <div className="h-full">
      <div className="rounded-3xl bg-accent w-82 sm:w-94 h-54.25 shadow-xl p-5 flex flex-col justify-between gap-3 text-white overflow-hidden">
        <div className="space-y-1.5 min-w-0">
          <p className="font-mono text-xs/[16px] tracking-[-0.2px] text-emerald-50 truncate">
            {project.year} · {project.role}
          </p>
          <h3 className="font-semibold text-xl/[24px] tracking-[-0.35px] line-clamp-2">
            {project.title}
          </h3>
          <p className="text-sm/[20px] text-emerald-50 line-clamp-2">
            {project.summary}
          </p>
        </div>
        {project.href && ctaLabel ? (
          <div className="max-w-fit">
            <ProjectCta
              href={project.href}
              isExternal={project.isExternal}
              label={ctaLabel}
            />
          </div>
        ) : (
          <p className="border-t border-white/20 pt-2.5 text-xs/[17px] text-emerald-50 line-clamp-2">
            {project.outcome}
          </p>
        )}
      </div>
    </div>
  );
}

function ProjectScrollButton({
  children,
  className,
  visible,
  onClick,
  ariaLabel,
}: {
  children: React.ReactNode;
  className: string;
  visible: boolean;
  onClick: () => void;
  ariaLabel: string;
}) {
  return (
    <div
      className={twMerge(
        "group absolute z-10 top-21 hidden sm:block rounded-full transition-opacity duration-150",
        visible ? "opacity-100" : "opacity-0 pointer-events-none",
        className,
      )}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-hidden={!visible}
        tabIndex={visible ? 0 : -1}
        className="size-12 bg-white rounded-full shadow-lg flex items-center justify-center text-gray-800 cursor-pointer group-animate-hover"
        onClick={onClick}
      >
        {children}
      </button>
    </div>
  );
}
