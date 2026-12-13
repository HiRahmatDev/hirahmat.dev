"use client";

import { useEffect, useState } from "react";
import { ImagePlus, Upload, X } from "lucide-react";

import { toStudioPreviewSrc } from "@/app/lib/studio/preview";

interface MediaItem {
  name: string;
  url: string;
  folder: "content" | "images";
}

export function MediaPickerModal({
  open,
  title = "Select or Upload Image",
  onClose,
  onSelect,
}: {
  open: boolean;
  title?: string;
  onClose: () => void;
  onSelect: (url: string, altSuggestion: string) => void;
}) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  async function loadMedia() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/studio/media", {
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
      void loadMedia();
    }
  }, [open]);

  if (!open) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/studio/media", {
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
      onSelect(json.url, alt);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  const filtered = items.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white border border-zinc-200 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200">
          <div className="flex items-center gap-2">
            <ImagePlus className="size-4 text-accent" />
            <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-3 sm:items-center justify-between bg-zinc-50/70">
          <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer transition-colors shrink-0">
            <Upload className="size-3.5" />
            <span>{uploading ? "Uploading…" : "Upload Image (≤ 4 MB)"}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              disabled={uploading}
              onChange={(e) => void handleFileChange(e)}
            />
          </label>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter existing images…"
            className="w-full sm:w-64 px-3 py-1.5 rounded-lg text-xs bg-white border border-zinc-200 focus:outline-none focus:border-zinc-400"
          />
        </div>

        {error ? (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        <div className="p-4 overflow-y-auto flex-1">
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
                  className="group text-left rounded-xl border border-zinc-200 hover:border-accent overflow-hidden bg-zinc-50 cursor-pointer transition-colors"
                >
                  <div className="aspect-video bg-zinc-100 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={toStudioPreviewSrc(item.url)}
                      alt={item.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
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
      </div>
    </div>
  );
}
