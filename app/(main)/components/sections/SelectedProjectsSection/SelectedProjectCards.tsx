"use client";

import { useRef, useState, type RefObject } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { CarouselScrollButtons } from "@/app/(main)/components/HorizontalCarouselControls";
import { useHorizontalScrollBounds } from "@/app/components/useHorizontalScrollBounds";
import { getScrollBehavior } from "@/app/lib/horizontal-scroll";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { localizePath } from "@/app/lib/i18n/config";
import { getDictionary, type SiteDictionary } from "@/app/lib/i18n/dictionary";
import type { SelectedProjectDisplayItem } from "@/app/lib/i18n/projects";
import "./selected-projects.css";

type SelectedProjectCardsProps = {
  selectedProjects: SelectedProjectDisplayItem[];
  hasMore: boolean;
};

const SCROLL_DISTANCE_PX = 455;

export function SelectedProjectCards({
  selectedProjects,
  hasMore,
}: SelectedProjectCardsProps) {
  const scrollableRef = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const dict = getDictionary(locale).selectedProjects;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedProject, setSelectedProject] =
    useState<SelectedProjectDisplayItem | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const { canScrollLeft, canScrollRight, updateScrollBounds } =
    useHorizontalScrollBounds(scrollableRef, {
      recalcKey: `${selectedProjects.length}-${hasMore}`,
    });

  function handleOpenModal(
    project: SelectedProjectDisplayItem,
    trigger: HTMLButtonElement,
  ) {
    triggerRef.current = trigger;
    setSelectedProject(project);
    setDialogOpen(true);
  }

  function scrollLeft() {
    scrollableRef.current?.scrollBy({
      left: -SCROLL_DISTANCE_PX,
      behavior: getScrollBehavior(),
    });
  }

  function scrollRight() {
    scrollableRef.current?.scrollBy({
      left: SCROLL_DISTANCE_PX,
      behavior: getScrollBehavior(),
    });
  }

  return (
    <>
      <div className="relative" data-carousel="selected-projects">
        <CarouselScrollButtons
          canScrollLeft={canScrollLeft}
          canScrollRight={canScrollRight}
          onScrollLeft={scrollLeft}
          onScrollRight={scrollRight}
          leftAriaLabel={dict.scrollLeft}
          rightAriaLabel={dict.scrollRight}
          topClassName="top-23"
        />
        <div
          ref={scrollableRef}
          onScroll={updateScrollBounds}
          data-fade-left={canScrollLeft ? "true" : "false"}
          data-fade-right={canScrollRight ? "true" : "false"}
          className="carousel-scroll-mask pt-2 -mt-2 pb-10 overflow-x-auto overflow-y-hidden -mx-6 sm:-mx-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="flex gap-4 [&>div]:shrink-0">
            <div className="w-2 sm:w-6" />
            {(selectedProjects || []).map((project) => (
              <SelectedProjectCard
                key={project.id}
                project={project}
                ctaLabel={
                  project.ctaKind === "live" ? dict.liveCta : dict.detailCta
                }
                onOpenModal={handleOpenModal}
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

      <ProjectDetailDialog
        project={selectedProject}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        finalFocus={triggerRef}
        dialogDict={dict.dialog}
      />
    </>
  );
}

type SelectedProjectCardProps = {
  project: SelectedProjectDisplayItem;
  ctaLabel: string;
  onOpenModal: (
    project: SelectedProjectDisplayItem,
    trigger: HTMLButtonElement,
  ) => void;
};

function SelectedProjectCard({
  project,
  ctaLabel,
  onOpenModal,
}: SelectedProjectCardProps) {
  return (
    <div className="h-full">
      <div
        data-project-card={project.id}
        className="group/card project-card rounded-3xl bg-accent w-109.75 h-54.25 shadow-xl flex gap-3 text-white overflow-hidden"
      >
        <div className="w-full py-5 pl-5 flex flex-col justify-between gap-3 *:max-w-fit">
          <div className="space-y-2.5">
            <h3 className="font-semibold text-xl/[24px] tracking-[-0.35px] max-w-60 line-clamp-2">
              {project.title}
            </h3>
            <p className="text-sm/[20px] max-w-42 line-clamp-3 text-white/95">
              {project.summary}
            </p>
          </div>
          {project.ctaKind === "modal" || !project.href ? (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={(event) => onOpenModal(project, event.currentTarget)}
              className="white-outline-button animate-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {ctaLabel}
            </button>
          ) : project.isExternal ? (
            <a
              href={project.href}
              target="_blank"
              rel="noopener noreferrer"
              className="white-outline-button animate-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {ctaLabel}
            </a>
          ) : (
            <Link
              href={project.href}
              className="white-outline-button animate-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {ctaLabel}
            </Link>
          )}
        </div>
        {project.cover && (
          <div
            className="shrink-0 min-w-26 py-5 pr-5 relative"
            aria-hidden="true"
          >
            <div className="absolute -left-30 -bottom-10.5 blur-[1px]">
              <div className="project-card-echo relative w-94.5 h-46.75 shadow-2xl rounded-md overflow-hidden motion-reduce:transition-none motion-reduce:transform-none">
                <Image
                  src={project.cover}
                  alt=""
                  fill
                  quality={25}
                  sizes="200px"
                  className="object-cover object-top right-0"
                />
              </div>
            </div>
            <div className="absolute -left-30 -bottom-10.5">
              <div className="project-card-front relative w-94.5 h-46.75 shadow-2xl rounded-md overflow-hidden motion-reduce:transition-none motion-reduce:transform-none">
                <Image
                  src={project.cover}
                  alt=""
                  fill
                  quality={80}
                  sizes="380px"
                  className="object-cover object-top right-0 project-image"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

type ProjectDetailDialogProps = {
  project: SelectedProjectDisplayItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus: RefObject<HTMLButtonElement | null>;
  dialogDict: SiteDictionary["selectedProjects"]["dialog"];
};

function ProjectDetailDialog({
  project,
  open,
  onOpenChange,
  finalFocus,
  dialogDict,
}: ProjectDetailDialogProps) {
  const statusLabel = project ? dialogDict.statusLabels[project.status] : "";
  const kindLabel = project ? dialogDict.kindLabels[project.kind] : "";

  return (
    <Dialog.Root open={open && project !== null} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="project-dialog-backdrop fixed inset-0 z-50" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <Dialog.Popup
            finalFocus={finalFocus}
            data-testid="project-detail-dialog"
            className="project-dialog-popup w-full max-w-[568px] max-h-[min(90dvh,820px)] rounded-[24px] border border-black/10 bg-white text-foreground shadow-2xl outline-none flex flex-col overflow-hidden"
          >
            {project ? (
              <>
                <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-3.5 border-b border-zinc-100 shrink-0">
                  <p className="font-mono text-xs tracking-[-0.02em] text-text-gray truncate min-w-0">
                    <span>{project.year}</span>
                    <span className="mx-2 text-zinc-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-text-accent font-semibold">
                      {statusLabel}
                    </span>
                    <span className="mx-2 text-zinc-300" aria-hidden="true">
                      ·
                    </span>
                    <span>{kindLabel}</span>
                  </p>

                  <Dialog.Close
                    aria-label={dialogDict.closeLabel}
                    className="project-dialog-pressable -mr-1.5 inline-flex size-10 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-900 hover:bg-[#f6f6f6] cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <X className="size-4.5" aria-hidden="true" />
                  </Dialog.Close>
                </div>

                <div className="overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4">
                  <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-zinc-200/80 bg-[#f6f6f6]">
                    <Image
                      src={project.cover}
                      alt={project.title}
                      fill
                      quality={85}
                      sizes="(max-width: 640px) 92vw, 520px"
                      className="object-cover"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Dialog.Title className="text-xl/[26px] sm:text-2xl/[30px] font-bold tracking-[-0.6px] text-foreground">
                      {project.title}
                    </Dialog.Title>
                    <p className="text-sm font-medium text-text-gray">
                      <span className="text-zinc-500 font-normal">
                        {dialogDict.roleLabel}:{" "}
                      </span>
                      {project.role}
                    </p>
                    <Dialog.Description className="text-sm/[22px] sm:text-base/[24px] tracking-[-0.2px] text-text-gray pt-0.5">
                      {project.summary}
                    </Dialog.Description>
                  </div>

                  {project.outcome ? (
                    <div className="rounded-2xl bg-[#f6f6f6] border border-zinc-200/75 px-4 py-3.5 space-y-1">
                      <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-text-accent">
                        {dialogDict.impactLabel}
                      </p>
                      <p className="text-sm/[21px] tracking-[-0.15px] text-foreground">
                        {project.outcome}
                      </p>
                    </div>
                  ) : null}

                  {project.stack.length > 0 ? (
                    <div className="space-y-2">
                      <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-zinc-500">
                        {dialogDict.stackLabel}
                      </p>
                      <ul className="flex flex-wrap gap-2">
                        {project.stack.map((tech) => (
                          <li
                            key={tech}
                            className="font-mono text-xs text-text-gray bg-[#f6f6f6] border border-black/8 rounded-full px-3 py-1"
                          >
                            {tech}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                <div className="px-5 sm:px-6 py-3 border-t border-zinc-100 flex justify-end shrink-0 bg-white">
                  <Dialog.Close className="project-dialog-pressable inline-flex items-center justify-center min-h-10 px-4 rounded-full border border-zinc-200 bg-white hover:bg-[#f6f6f6] text-sm font-semibold text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                    {dialogDict.closeButton}
                  </Dialog.Close>
                </div>
              </>
            ) : null}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
