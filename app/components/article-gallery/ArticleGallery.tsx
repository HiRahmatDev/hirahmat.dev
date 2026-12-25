"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  type GalleryImage,
  formatGalleryLabel,
} from "@/app/lib/article-gallery";
import type { getDictionary } from "@/app/lib/i18n/dictionary";

import { GalleryLightbox } from "./GalleryLightbox";

export type GalleryLabels = ReturnType<typeof getDictionary>["articles"]["gallery"];

interface GalleryContextValue {
  items: GalleryImage[];
  labels: GalleryLabels;
  registerSource: (index: number, el: HTMLElement | null) => void;
  open: (index: number) => void;
}

const GalleryContext = createContext<GalleryContextValue | null>(null);

export function ArticleGalleryProvider({
  items,
  labels,
  children,
}: {
  items: GalleryImage[];
  labels: GalleryLabels;
  children: ReactNode;
}) {
  const sources = useRef(new Map<number, HTMLElement>());
  const opener = useRef<HTMLElement | null>(null);
  const [openAt, setOpenAt] = useState<number | null>(null);

  const registerSource = useCallback((index: number, el: HTMLElement | null) => {
    if (el) sources.current.set(index, el);
    else sources.current.delete(index);
  }, []);

  const open = useCallback((index: number) => {
    opener.current = sources.current.get(index) ?? null;
    setOpenAt(index);
  }, []);

  const handleExited = useCallback(() => {
    setOpenAt(null);
    opener.current?.focus({ preventScroll: true });
  }, []);

  const getSource = useCallback(
    (index: number) => sources.current.get(index) ?? null,
    [],
  );

  const value = useMemo(
    () => ({ items, labels, registerSource, open }),
    [items, labels, registerSource, open],
  );

  return (
    <GalleryContext.Provider value={value}>
      {children}
      {openAt !== null ? (
        <GalleryLightbox
          items={items}
          labels={labels}
          initialIndex={openAt}
          getSource={getSource}
          onExited={handleExited}
        />
      ) : null}
    </GalleryContext.Provider>
  );
}

/**
 * Wraps a rendered article image so it opens the gallery. Renders its
 * children untouched when no gallery provider exists (e.g. Studio preview).
 */
export function GalleryTrigger({
  index,
  className,
  children,
}: {
  index: number;
  className?: string;
  children: ReactNode;
}) {
  const ctx = useContext(GalleryContext);
  const item = ctx?.items[index];
  const register = ctx?.registerSource;

  const ref = useCallback(
    (el: HTMLButtonElement | null) => register?.(index, el),
    [register, index],
  );

  if (!ctx || !item) return <>{children}</>;

  const alt = item.alt || formatGalleryLabel(ctx.labels.untitled, { index: index + 1 });
  const label =
    ctx.items.length > 1
      ? formatGalleryLabel(ctx.labels.openImage, {
          index: index + 1,
          total: ctx.items.length,
          alt,
        })
      : formatGalleryLabel(ctx.labels.openImageSingle, { alt });

  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      onClick={() => ctx.open(index)}
      className={"gallery-trigger" + (className ? ` ${className}` : "")}
    >
      {children}
    </button>
  );
}
