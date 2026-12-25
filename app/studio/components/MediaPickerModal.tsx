"use client";

import { useEffect, useState } from "react";
import { ImagePlus, Search, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { toStudioPreviewSrc } from "@/app/lib/studio/preview";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useIsMobile } from "./useIsMobile";

interface MediaItem {
  name: string;
  url: string;
  folder: "content" | "images" | "notes-media";
}

export function MediaPickerModal({
  open,
  scope = "article",
  title = "Select or Upload Image",
  onClose,
  onSelect,
}: {
  open: boolean;
  scope?: "article" | "ngopi";
  title?: string;
  onClose: () => void;
  onSelect: (url: string, altSuggestion: string) => void;
}) {
  const isMobile = useIsMobile();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  async function loadMedia() {
    setLoading(true);
    setError("");
    try {
      const endpoint =
        scope === "ngopi"
          ? "/api/studio/media?scope=ngopi"
          : "/api/studio/media";
      const res = await fetch(endpoint, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const json = (await res.json()) as { items?: MediaItem[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load media");
      setItems(json.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load media");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- trigger async media list fetch when modal opens
      void loadMedia();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scope]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (scope === "ngopi") {
        formData.append("scope", "ngopi");
      }
      const endpoint =
        scope === "ngopi"
          ? "/api/studio/media?scope=ngopi"
          : "/api/studio/media";
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });
      const json = (await res.json()) as {
        url?: string;
        filename?: string;
        error?: string;
      };
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Upload failed");
      }
      const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      toast.success("Image uploaded");
      onSelect(json.url, alt);
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed";
      setError(message);
      toast.error(message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  const filtered = items.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const pickerBody = (
    <>
      <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-3 sm:items-center justify-between bg-zinc-50/70 shrink-0">
        <label
          className={buttonVariants({
            variant: "default",
            size: "sm",
            className: "w-full sm:w-auto shrink-0",
          })}
        >
          <Upload className="size-3.5" aria-hidden="true" />
          <span>{uploading ? "Uploading…" : "Upload Image (≤ 4 MB)"}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => void handleFileChange(e)}
          />
        </label>
        <div className="relative w-full sm:w-64">
          <Search
            className="size-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter existing images…"
            aria-label="Filter existing images"
            className="pl-9"
          />
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mx-4 mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 shrink-0"
        >
          {error}
        </div>
      ) : null}

      <div className="p-4 overflow-y-auto overscroll-contain flex-1 min-h-0">
        {loading ? (
          <p className="text-center text-xs text-zinc-500 py-10">
            Loading library…
          </p>
        ) : filtered.length === 0 ? (
          <p className="text-center text-xs text-zinc-500 py-10">
            No images found. Upload one above.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map((item) => (
              <button
                key={item.url}
                type="button"
                onClick={() => {
                  const alt = item.name
                    .replace(/\.[^.]+$/, "")
                    .replace(/[-_]+/g, " ");
                  onSelect(item.url, alt);
                  onClose();
                }}
                className="studio-pressable studio-media-card group text-left rounded-xl border border-zinc-200 hover:border-accent overflow-hidden bg-zinc-50 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                <div className="aspect-video bg-zinc-100 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={toStudioPreviewSrc(item.url)}
                    alt={item.name}
                    loading="lazy"
                    className="studio-media-thumb w-full h-full object-cover transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  />
                </div>
                <div className="px-2.5 py-2">
                  <p className="text-[11px] font-mono text-zinc-700 truncate">
                    {item.name}
                  </p>
                  <p className="text-[10px] text-zinc-400">{item.folder}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );

  if (isMobile) {
    return (
      <Drawer
        open={open}
        swipeDirection="down"
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onClose();
        }}
      >
        <DrawerContent className="h-[85dvh]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ImagePlus
                className="size-4 text-accent shrink-0"
                aria-hidden="true"
              />
              <DrawerTitle className="truncate">{title}</DrawerTitle>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
          {pickerBody}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent>
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ImagePlus
              className="size-4 text-accent shrink-0"
              aria-hidden="true"
            />
            <DialogTitle className="truncate">{title}</DialogTitle>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
        {pickerBody}
      </DialogContent>
    </Dialog>
  );
}
