"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Search, Upload, X } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { useIsMobile } from "./useIsMobile";

interface MediaItem {
  name: string;
  url: string;
  folder: "content" | "images" | "notes-media";
  sha?: string;
}

type UploadPhase = "uploading" | "committing";

interface UploadProgressState {
  phase: UploadPhase;
  /** 0..100 when determinate, null when lengthComputable is false */
  progress: number | null;
  fileName: string;
  fileSizeBytes: number;
  previewUrl: string;
}

interface UploadResult {
  url: string;
  filename?: string;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function uploadMediaWithProgress(
  endpoint: string,
  formData: FormData,
  callbacks: {
    onProgress: (progress: number | null) => void;
    onCommitting: () => void;
    onXhrCreated: (xhr: XMLHttpRequest) => void;
  },
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    callbacks.onXhrCreated(xhr);

    xhr.open("POST", endpoint, true);
    xhr.withCredentials = true;
    xhr.timeout = 60_000;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(
          100,
          Math.max(0, Math.round((event.loaded / event.total) * 100)),
        );
        callbacks.onProgress(pct);
      } else {
        callbacks.onProgress(null);
      }
    };

    xhr.upload.onload = () => {
      callbacks.onCommitting();
    };

    xhr.onload = () => {
      let parsed: { url?: string; filename?: string; error?: string } | null =
        null;
      try {
        parsed = JSON.parse(xhr.responseText) as {
          url?: string;
          filename?: string;
          error?: string;
        };
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsed?.url) {
        resolve({ url: parsed.url, filename: parsed.filename });
        return;
      }

      reject(new Error(parsed?.error || `Upload failed (${xhr.status})`));
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading image"));
    };

    xhr.ontimeout = () => {
      reject(new Error("Upload timed out while saving to GitHub"));
    };

    xhr.onabort = () => {
      reject(new Error("Upload cancelled"));
    };

    xhr.send(formData);
  });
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
  const [uploadState, setUploadState] = useState<UploadProgressState | null>(
    null,
  );
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const activeXhrRef = useRef<XMLHttpRequest | null>(null);
  const activePreviewUrlRef = useRef<string | null>(null);

  const uploading = uploadState !== null;

  function revokeActivePreviewUrl() {
    if (activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
      activePreviewUrlRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      if (activeXhrRef.current) {
        activeXhrRef.current.abort();
        activeXhrRef.current = null;
      }
      revokeActivePreviewUrl();
    };
  }, []);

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

    revokeActivePreviewUrl();
    const previewUrl = URL.createObjectURL(file);
    activePreviewUrlRef.current = previewUrl;

    setError("");
    setUploadState({
      phase: "uploading",
      progress: 0,
      fileName: file.name,
      fileSizeBytes: file.size,
      previewUrl,
    });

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

      const result = await uploadMediaWithProgress(endpoint, formData, {
        onXhrCreated: (xhr) => {
          activeXhrRef.current = xhr;
        },
        onProgress: (progress) => {
          setUploadState((prev) =>
            prev && prev.phase === "uploading" ? { ...prev, progress } : prev,
          );
        },
        onCommitting: () => {
          setUploadState((prev) =>
            prev ? { ...prev, phase: "committing", progress: 100 } : prev,
          );
        },
      });

      const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      toast.success("Image uploaded");
      activeXhrRef.current = null;
      revokeActivePreviewUrl();
      setUploadState(null);
      onSelect(result.url, alt);
      onClose();
    } catch (err) {
      activeXhrRef.current = null;
      revokeActivePreviewUrl();
      setUploadState(null);
      const message = err instanceof Error ? err.message : "Upload failed";
      setError(message);
      toast.error(message);
    } finally {
      e.target.value = "";
    }
  }

  const filtered = items.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const buttonLabel =
    uploadState?.phase === "committing"
      ? "Saving…"
      : uploading
        ? "Uploading…"
        : "Upload Image (≤ 4 MB)";

  const phaseLabel =
    uploadState?.phase === "committing"
      ? "Saving to GitHub…"
      : uploadState?.progress !== null && uploadState?.progress !== undefined
        ? `Uploading file… ${uploadState.progress}%`
        : "Uploading file…";

  const isIndeterminateBar =
    uploadState?.phase === "committing" || uploadState?.progress === null;

  const pickerBody = (
    <>
      <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-3 sm:items-center justify-between bg-zinc-50/70 shrink-0">
        <label
          aria-disabled={uploading || undefined}
          className={cn(
            buttonVariants({
              variant: "default",
              size: "sm",
              className: "w-full sm:w-auto shrink-0",
            }),
            uploading && "pointer-events-none opacity-65",
          )}
        >
          {uploading ? (
            <Loader2
              className="size-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <Upload className="size-3.5" aria-hidden="true" />
          )}
          <span>{buttonLabel}</span>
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
            disabled={uploading}
            className="pl-9"
          />
        </div>
      </div>

      {uploadState ? (
        <div
          role="status"
          aria-live="polite"
          data-upload-phase={uploadState.phase}
          className="mx-4 mt-3 p-3 rounded-xl border border-zinc-200 bg-white shadow-xs shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-10 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-100 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={uploadState.previewUrl}
                alt=""
                className="w-full h-full object-cover block"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-zinc-900 truncate">
                  {uploadState.fileName}
                </p>
                <span className="text-xs font-mono text-zinc-500 shrink-0 tabular-nums">
                  {formatFileSize(uploadState.fileSizeBytes)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                <Loader2
                  className="size-3.5 text-accent shrink-0 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                {uploadState.phase === "committing" ? (
                  <span
                    className="size-1.5 rounded-full bg-accent shrink-0"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="tabular-nums">{phaseLabel}</span>
              </div>
              {uploadState.phase === "committing" ? (
                <p className="mt-0.5 text-xs text-zinc-500">
                  Committing image to repository (usually 2–5s)
                </p>
              ) : null}
            </div>
          </div>

          <div
            className="mt-2.5 h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden"
            aria-hidden="true"
          >
            {isIndeterminateBar ? (
              <div className="h-full w-full rounded-full bg-accent studio-progress-indeterminate" />
            ) : (
              <div
                className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{
                  transform: `scaleX(${Math.max(0.03, (uploadState.progress ?? 0) / 100)})`,
                }}
              />
            )}
          </div>
        </div>
      ) : null}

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
                disabled={uploading}
                onClick={() => {
                  const alt = item.name
                    .replace(/\.[^.]+$/, "")
                    .replace(/[-_]+/g, " ");
                  onSelect(item.url, alt);
                  onClose();
                }}
                className="studio-pressable studio-media-card group text-left rounded-xl border border-zinc-200 hover:border-accent overflow-hidden bg-zinc-50 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-zinc-200"
              >
                <div className="aspect-video bg-zinc-100 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={toStudioPreviewSrc(item.url, item.sha)}
                    alt={item.name}
                    loading="lazy"
                    className="studio-media-thumb w-full h-full object-cover transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  />
                </div>
                <div className="px-2.5 py-2">
                  <p className="text-xs font-mono text-zinc-700 truncate">
                    {item.name}
                  </p>
                  <p className="text-xs text-zinc-500">{item.folder}</p>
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
        swipeDirection={uploading ? undefined : "down"}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !uploading) onClose();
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
              disabled={uploading}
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
        if (!nextOpen && !uploading) onClose();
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
            disabled={uploading}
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
