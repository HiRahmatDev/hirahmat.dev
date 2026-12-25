"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  Check,
  Copy,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Tag,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { ArticleRenderer } from "@/app/components/ArticleRenderer";
import type {
  BrainMemoryRecord,
  BrainMemorySummary,
} from "@/app/lib/studio/brain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useStudio } from "../components/StudioContext";
import { StudioShell } from "../components/StudioShell";
import { useStudioDirtyGuard } from "../components/useStudioDirtyGuard";

type ReadModeTab = "preview" | "raw";
type EditModeTab = "editor" | "preview";

interface ConflictState {
  message: string;
  current: BrainMemoryRecord | null;
}

function formatCompactTimestamp(iso: string): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parsed);
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function parseTagsInput(raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const cleaned = part.trim().replace(/\s+/g, "-").toLowerCase();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= 20) break;
  }
  return out;
}

function getSourceBadgeClass(updatedBy: string): string {
  const normalized = updatedBy.trim().toLowerCase();
  if (normalized === "manual") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (normalized === "gemini") {
    return "bg-sky-50 text-sky-700 border-sky-200";
  }
  if (normalized === "agy") {
    return "bg-violet-50 text-violet-700 border-violet-200";
  }
  return "bg-zinc-100 text-zinc-600 border-zinc-200";
}

function tagsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export default function StudioBrainPage() {
  const { user, confirmLeave } = useStudio();

  const [memories, setMemories] = useState<BrainMemorySummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [unconfigured, setUnconfigured] = useState(false);
  const [listError, setListError] = useState("");

  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string>("all");

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [detail, setDetail] = useState<BrainMemoryRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [readTab, setReadTab] = useState<ReadModeTab>("preview");
  const [copiedRaw, setCopiedRaw] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editTab, setEditTab] = useState<EditModeTab>("editor");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTagsInput, setDraftTagsInput] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [conflict, setConflict] = useState<ConflictState | null>(null);

  const parsedDraftTags = useMemo(
    () => parseTagsInput(draftTagsInput),
    [draftTagsInput],
  );

  const isDirty = useMemo(() => {
    if (!isEditing || !detail) return false;
    return (
      draftTitle.trim() !== detail.title ||
      draftContent !== detail.content_md ||
      !tagsEqual(parsedDraftTags, detail.tags)
    );
  }, [isEditing, detail, draftTitle, draftContent, parsedDraftTags]);

  const { clearDirtyNow } = useStudioDirtyGuard(isDirty);
  const detailRequestIdRef = useRef(0);

  const fetchDetail = useCallback(async (key: string) => {
    const reqId = ++detailRequestIdRef.current;
    setLoadingDetail(true);
    setDetailError("");
    setSaveError("");
    setConflict(null);
    try {
      const res = await fetch(
        `/api/studio/brain/${encodeURIComponent(key)}`,
        {
          cache: "no-store",
          credentials: "same-origin",
        },
      );
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        configured?: boolean;
        memory?: BrainMemoryRecord;
        error?: string;
      } | null;

      if (reqId !== detailRequestIdRef.current) return;

      if (res.status === 503 && json?.configured === false) {
        setUnconfigured(true);
        setDetail(null);
        return;
      }

      if (!res.ok || !json?.memory) {
        throw new Error(json?.error || "Gagal memuat detail memori.");
      }

      setDetail(json.memory);
    } catch (err) {
      if (reqId !== detailRequestIdRef.current) return;
      setDetail(null);
      setDetailError(
        err instanceof Error ? err.message : "Gagal memuat detail memori.",
      );
    } finally {
      if (reqId === detailRequestIdRef.current) {
        setLoadingDetail(false);
      }
    }
  }, []);

  const fetchList = useCallback(
    async (options?: {
      keepSelection?: boolean;
      currentSelectedKey?: string | null;
    }): Promise<string | null> => {
      setLoadingList(true);
      setListError("");
      try {
        const res = await fetch("/api/studio/brain", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          configured?: boolean;
          memories?: BrainMemorySummary[];
          error?: string;
        } | null;

        if (res.status === 503 && json?.configured === false) {
          setUnconfigured(true);
          setMemories([]);
          setSelectedKey(null);
          setDetail(null);
          return null;
        }

        if (!res.ok || !Array.isArray(json?.memories)) {
          throw new Error(json?.error || "Gagal memuat daftar memori.");
        }

        setUnconfigured(false);
        const loaded = json.memories;
        setMemories(loaded);

        const prev = options?.currentSelectedKey ?? null;
        const nextKey =
          options?.keepSelection && prev && loaded.some((m) => m.key === prev)
            ? prev
            : (loaded[0]?.key ?? null);
        setSelectedKey(nextKey);
        return nextKey;
      } catch (err) {
        setListError(
          err instanceof Error ? err.message : "Gagal memuat daftar memori.",
        );
        return null;
      } finally {
        setLoadingList(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function loadInitialList() {
      try {
        const res = await fetch("/api/studio/brain", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          configured?: boolean;
          memories?: BrainMemorySummary[];
          error?: string;
        } | null;
        if (!active) return;

        if (res.status === 503 && json?.configured === false) {
          setUnconfigured(true);
          setMemories([]);
          setSelectedKey(null);
          setDetail(null);
          return;
        }

        if (!res.ok || !Array.isArray(json?.memories)) {
          throw new Error(json?.error || "Gagal memuat daftar memori.");
        }

        setUnconfigured(false);
        setListError("");
        setMemories(json.memories);
        setSelectedKey((prev) => prev ?? json.memories?.[0]?.key ?? null);
      } catch (err) {
        if (active) {
          setListError(
            err instanceof Error ? err.message : "Gagal memuat daftar memori.",
          );
        }
      } finally {
        if (active) setLoadingList(false);
      }
    }

    void loadInitialList();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !selectedKey || unconfigured) return;
    let active = true;
    const reqId = ++detailRequestIdRef.current;

    async function loadSelectedDetail(key: string) {
      setLoadingDetail(true);
      setDetailError("");
      setSaveError("");
      setConflict(null);
      try {
        const res = await fetch(
          `/api/studio/brain/${encodeURIComponent(key)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
          },
        );
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          configured?: boolean;
          memory?: BrainMemoryRecord;
          error?: string;
        } | null;
        if (!active || reqId !== detailRequestIdRef.current) return;

        if (res.status === 503 && json?.configured === false) {
          setUnconfigured(true);
          setDetail(null);
          return;
        }

        if (!res.ok || !json?.memory) {
          throw new Error(json?.error || "Gagal memuat detail memori.");
        }

        setDetail(json.memory);
      } catch (err) {
        if (active && reqId === detailRequestIdRef.current) {
          setDetail(null);
          setDetailError(
            err instanceof Error ? err.message : "Gagal memuat detail memori.",
          );
        }
      } finally {
        if (active && reqId === detailRequestIdRef.current) {
          setLoadingDetail(false);
        }
      }
    }

    void loadSelectedDetail(selectedKey);
    return () => {
      active = false;
    };
  }, [user, selectedKey, unconfigured]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const item of memories) {
      for (const tag of item.tags) {
        tagSet.add(tag);
      }
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [memories]);

  const filteredMemories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memories.filter((item) => {
      if (activeTag !== "all" && !item.tags.includes(activeTag)) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.key.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.updated_by.toLowerCase().includes(q)
      );
    });
  }, [memories, activeTag, query]);

  function openMemory(key: string) {
    if (key === selectedKey) {
      setMobileDetailOpen(true);
      return;
    }
    confirmLeave(() => {
      clearDirtyNow();
      setIsEditing(false);
      setConflict(null);
      setSaveError("");
      setSelectedKey(key);
      setMobileDetailOpen(true);
    });
  }

  function handleMobileBack() {
    confirmLeave(() => {
      clearDirtyNow();
      setIsEditing(false);
      setConflict(null);
      setSaveError("");
      setMobileDetailOpen(false);
    });
  }

  function enterEditMode() {
    if (!detail) return;
    setDraftTitle(detail.title);
    setDraftTagsInput(detail.tags.join(", "));
    setDraftContent(detail.content_md);
    setEditTab("editor");
    setSaveError("");
    setConflict(null);
    setIsEditing(true);
  }

  function cancelEditMode() {
    confirmLeave(() => {
      clearDirtyNow();
      setIsEditing(false);
      setSaveError("");
      setConflict(null);
    });
  }

  function handleRefreshAll() {
    confirmLeave(() => {
      clearDirtyNow();
      setIsEditing(false);
      setConflict(null);
      setSaveError("");
      const prevKey = selectedKey;
      void fetchList({ keepSelection: true, currentSelectedKey: prevKey }).then(
        (nextKey) => {
          if (nextKey && nextKey === prevKey) {
            void fetchDetail(nextKey);
          }
        },
      );
    });
  }

  function handleRefreshCurrent() {
    if (!selectedKey) return;
    confirmLeave(() => {
      clearDirtyNow();
      setIsEditing(false);
      setConflict(null);
      setSaveError("");
      void fetchDetail(selectedKey);
    });
  }

  async function handleCopyRaw() {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(detail.content_md);
      setCopiedRaw(true);
      toast.success("Markdown disalin ke clipboard");
      setTimeout(() => setCopiedRaw(false), 2000);
    } catch {
      toast.error("Gagal menyalin teks ke clipboard");
    }
  }

  async function handleSave() {
    if (!detail || saving) return;
    const trimmedTitle = draftTitle.trim();
    if (!trimmedTitle) {
      const msg = "Judul memori wajib diisi.";
      setSaveError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    setSaveError("");
    setConflict(null);
    try {
      const res = await fetch(
        `/api/studio/brain/${encodeURIComponent(detail.key)}`,
        {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: trimmedTitle,
            tags: parsedDraftTags,
            content_md: draftContent,
            expected_version: detail.version,
          }),
        },
      );

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        conflict?: boolean;
        memory?: BrainMemoryRecord;
        current?: BrainMemoryRecord | null;
        error?: string;
      } | null;

      if (res.status === 409) {
        const msg =
          json?.error ||
          "Memori sudah diperbarui oleh sesi lain sebelum perubahan Anda disimpan.";
        setConflict({
          message: msg,
          current: json?.current ?? null,
        });
        toast.warning("Konflik versi terdeteksi — muat versi terbaru terlebih dahulu.");
        return;
      }

      if (!res.ok || !json?.memory) {
        throw new Error(json?.error || "Gagal menyimpan memori.");
      }

      const saved = json.memory;
      setDetail(saved);
      setMemories((prev) => {
        const nextSummary: BrainMemorySummary = {
          key: saved.key,
          title: saved.title,
          tags: saved.tags,
          version: saved.version,
          updated_by: saved.updated_by,
          updated_at: saved.updated_at,
        };
        const exists = prev.some((m) => m.key === saved.key);
        if (!exists) return [nextSummary, ...prev];
        return prev.map((m) => (m.key === saved.key ? nextSummary : m));
      });

      clearDirtyNow();
      setIsEditing(false);
      setReadTab("preview");
      toast.success(`Tersimpan sebagai v${saved.version}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan memori.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  function handleLoadLatestFromConflict() {
    if (!selectedKey) return;
    const latest = conflict?.current ?? null;
    clearDirtyNow();
    setConflict(null);
    setSaveError("");

    if (latest) {
      setDetail(latest);
      setDraftTitle(latest.title);
      setDraftTagsInput(latest.tags.join(", "));
      setDraftContent(latest.content_md);
      setMemories((prev) =>
        prev.map((m) =>
          m.key === latest.key
            ? {
                key: latest.key,
                title: latest.title,
                tags: latest.tags,
                version: latest.version,
                updated_by: latest.updated_by,
                updated_at: latest.updated_at,
              }
            : m,
        ),
      );
      setIsEditing(false);
      toast.success(`Versi terbaru (v${latest.version}) dimuat`);
      return;
    }

    setIsEditing(false);
    void fetchDetail(selectedKey);
  }

  const canSave =
    isEditing && !saving && isDirty && draftTitle.trim().length > 0;

  return (
    <StudioShell hasMobileActionBar={isEditing}>
      <div className="space-y-5 sm:space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              HiRahmat Brain
            </h1>
            <p className="text-sm text-zinc-600">
              Memori editorial dan konteks bersama lintas asisten AI. Setiap
              suntingan disimpan sebagai versi baru dengan catatan{" "}
              <span className="font-mono text-zinc-700">manual</span>.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={handleRefreshAll}
              disabled={loadingList}
              aria-label="Muat ulang daftar memori"
            >
              <RefreshCw
                className={cn("size-4", loadingList && "animate-spin")}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {/* Unconfigured / Empty connection state */}
        {unconfigured ? (
          <section className="bg-white border border-zinc-200 rounded-2xl p-8 sm:p-10 text-center space-y-3">
            <div className="mx-auto size-11 rounded-xl bg-zinc-100 text-zinc-600 inline-flex items-center justify-center">
              <Brain className="size-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-base font-semibold text-zinc-900">
                HiRahmat Brain belum terhubung
              </h2>
              <p className="text-sm text-zinc-600">
                Layanan memori belum diaktifkan pada lingkungan Studio ini.
                Coba muat ulang setelah koneksi Brain tersedia.
              </p>
            </div>
            <div className="pt-1">
              <Button variant="outline" onClick={handleRefreshAll}>
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>Coba lagi</span>
              </Button>
            </div>
          </section>
        ) : (
          <>
            {listError ? (
              <div
                role="alert"
                className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-3"
              >
                <span>{listError}</span>
                <Button variant="outline" size="sm" onClick={handleRefreshAll}>
                  Coba lagi
                </Button>
              </div>
            ) : null}

            {/* 2-Column Responsive Master-Detail Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-5 items-start">
              {/* Left Panel: Memory List */}
              <aside
                aria-label="Daftar Memori"
                className={cn(
                  "bg-white border border-zinc-200 rounded-2xl overflow-hidden flex flex-col",
                  mobileDetailOpen ? "hidden lg:flex" : "flex",
                )}
              >
                <div className="p-3.5 border-b border-zinc-200 space-y-3 bg-zinc-50/60">
                  <div className="relative">
                    <Search
                      className="size-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Cari key, judul, atau tag…"
                      aria-label="Cari memori Brain"
                      className="pl-9"
                    />
                  </div>

                  {allTags.length > 0 ? (
                    <div
                      role="group"
                      aria-label="Filter tag"
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveTag("all")}
                        aria-pressed={activeTag === "all"}
                        className={cn(
                          "studio-pressable inline-flex items-center min-h-9 md:min-h-7 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer select-none",
                          "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900",
                          activeTag === "all"
                            ? "bg-zinc-900 text-white"
                            : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900",
                        )}
                      >
                        Semua ({memories.length})
                      </button>
                      {allTags.map((tag) => {
                        const active = activeTag === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              setActiveTag((prev) =>
                                prev === tag ? "all" : tag,
                              )
                            }
                            aria-pressed={active}
                            className={cn(
                              "studio-pressable inline-flex items-center gap-1 min-h-9 md:min-h-7 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer select-none",
                              "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900",
                              active
                                ? "bg-zinc-900 text-white"
                                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900",
                            )}
                          >
                            <Tag className="size-3 opacity-65" aria-hidden="true" />
                            <span>{tag}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                <div className="divide-y divide-zinc-100 lg:max-h-[calc(100dvh-16rem)] overflow-y-auto">
                  {loadingList ? (
                    <div className="p-8 text-center text-sm text-zinc-500">
                      Memuat daftar memori…
                    </div>
                  ) : filteredMemories.length === 0 ? (
                    <div className="p-8 text-center space-y-1.5">
                      <p className="text-sm font-medium text-zinc-700">
                        Tidak ada memori yang cocok
                      </p>
                      <p className="text-xs text-zinc-500">
                        Ubah kata kunci pencarian atau pilih tag lain.
                      </p>
                    </div>
                  ) : (
                    filteredMemories.map((item) => {
                      const isSelected = item.key === selectedKey;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => openMemory(item.key)}
                          aria-current={isSelected ? "true" : undefined}
                          className={cn(
                            "w-full text-left p-4 space-y-2 transition-colors cursor-pointer select-none",
                            "focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-zinc-900",
                            isSelected
                              ? "bg-zinc-100/90"
                              : "bg-white hover:bg-zinc-50/80",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-sm text-zinc-900 leading-snug line-clamp-2 min-w-0">
                              {item.title}
                            </p>
                            <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-white text-zinc-700 border border-zinc-200 tabular-nums">
                              v{item.version}
                            </span>
                          </div>

                          <p className="font-mono text-xs text-zinc-500 truncate">
                            {item.key}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                            <span
                              className={cn(
                                "inline-flex items-center px-2 py-0.5 rounded-full font-mono font-medium border",
                                getSourceBadgeClass(item.updated_by),
                              )}
                            >
                              {item.updated_by}
                            </span>
                            <span className="tabular-nums">
                              {formatCompactTimestamp(item.updated_at)}
                            </span>
                          </div>

                          {item.tags.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              {item.tags.slice(0, 4).map((tag) => (
                                <span
                                  key={tag}
                                  className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] bg-zinc-100 text-zinc-600"
                                >
                                  #{tag}
                                </span>
                              ))}
                              {item.tags.length > 4 ? (
                                <span className="text-[11px] text-zinc-400">
                                  +{item.tags.length - 4}
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* Right Panel: Read & Edit Workspace */}
              <section
                aria-label="Detail Memori"
                className={cn(
                  "bg-white border border-zinc-200 rounded-2xl overflow-hidden min-w-0",
                  !mobileDetailOpen ? "hidden lg:block" : "block",
                )}
              >
                {loadingDetail ? (
                  <div className="p-10 text-center text-sm text-zinc-500">
                    Memuat isi memori…
                  </div>
                ) : detailError ? (
                  <div className="p-6 space-y-3">
                    <button
                      type="button"
                      onClick={handleMobileBack}
                      className="lg:hidden studio-pressable inline-flex items-center gap-1.5 min-h-11 px-1 text-sm font-medium text-zinc-600 hover:text-zinc-900"
                    >
                      <ArrowLeft className="size-4" aria-hidden="true" />
                      <span>Daftar Memori</span>
                    </button>
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-3"
                    >
                      <span>{detailError}</span>
                      {selectedKey ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void fetchDetail(selectedKey)}
                        >
                          Coba lagi
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : !detail ? (
                  <div className="p-12 text-center space-y-2">
                    <p className="text-sm font-medium text-zinc-700">
                      Pilih memori untuk melihat atau menyunting
                    </p>
                    <p className="text-xs text-zinc-500">
                      Daftar memori di sebelah kiri menampilkan versi dan
                      sumber pembaruan terakhir.
                    </p>
                  </div>
                ) : (
                  <div>
                    {/* Detail Header */}
                    <header className="p-5 sm:p-6 border-b border-zinc-200 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={handleMobileBack}
                            className="lg:hidden studio-pressable inline-flex items-center gap-1.5 min-h-11 -ml-1 px-1 text-sm font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                          >
                            <ArrowLeft className="size-4" aria-hidden="true" />
                            <span>Daftar Memori</span>
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-md border border-zinc-200 break-all">
                              {detail.key}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-zinc-900 text-white tabular-nums">
                              v{detail.version}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-medium border",
                                getSourceBadgeClass(detail.updated_by),
                              )}
                            >
                              {detail.updated_by}
                            </span>
                            {isDirty ? (
                              <span
                                data-testid="brain-unsaved-badge"
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 select-none"
                              >
                                <span className="size-1.5 rounded-full bg-amber-500" />
                                <span>Belum disimpan</span>
                              </span>
                            ) : null}
                          </div>

                          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 break-words">
                            {isEditing ? draftTitle || detail.title : detail.title}
                          </h2>

                          <p className="text-xs text-zinc-500 tabular-nums">
                            Diperbarui {formatCompactTimestamp(detail.updated_at)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isEditing ? (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={saving}
                                onClick={cancelEditMode}
                              >
                                <X className="size-3.5" aria-hidden="true" />
                                <span>Batal</span>
                              </Button>
                              <Button
                                variant="accent"
                                size="sm"
                                disabled={!canSave}
                                onClick={() => void handleSave()}
                                className="hidden md:inline-flex"
                              >
                                <Save className="size-3.5" aria-hidden="true" />
                                <span>{saving ? "Menyimpan…" : "Simpan"}</span>
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={handleRefreshCurrent}
                                aria-label="Muat ulang memori ini"
                              >
                                <RefreshCw
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <span className="hidden sm:inline">Refresh</span>
                              </Button>
                              <Button
                                variant="default"
                                size="sm"
                                onClick={enterEditMode}
                              >
                                <Pencil
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <span>Edit</span>
                              </Button>
                            </>
                          )}
                        </div>
                      </div>

                      {!isEditing && detail.tags.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {detail.tags.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-zinc-100 text-zinc-700 border border-zinc-200/80"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </header>

                    {/* Optimistic Locking 409 Conflict Banner */}
                    {conflict ? (
                      <div
                        role="alert"
                        data-testid="brain-conflict-banner"
                        className="mx-5 sm:mx-6 mt-5 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle
                            className="size-4 text-amber-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div className="space-y-1 text-sm min-w-0">
                            <p className="font-semibold">
                              Versi terbaru sudah ada di server
                            </p>
                            <p className="text-xs text-amber-900/90 leading-relaxed">
                              {conflict.message}
                              {conflict.current ? (
                                <>
                                  {" "}
                                  Versi server saat ini{" "}
                                  <span className="font-mono font-semibold">
                                    v{conflict.current.version}
                                  </span>{" "}
                                  oleh{" "}
                                  <span className="font-mono font-semibold">
                                    {conflict.current.updated_by}
                                  </span>{" "}
                                  ({formatCompactTimestamp(conflict.current.updated_at)}
                                  ).
                                </>
                              ) : null}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pl-6">
                          <Button
                            variant="warning"
                            size="sm"
                            onClick={handleLoadLatestFromConflict}
                          >
                            <RefreshCw className="size-3.5" aria-hidden="true" />
                            <span>Muat versi terbaru</span>
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {saveError ? (
                      <div
                        role="alert"
                        className="mx-5 sm:mx-6 mt-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
                      >
                        {saveError}
                      </div>
                    ) : null}

                    {/* Read vs Edit Body */}
                    {isEditing ? (
                      <div className="p-5 sm:p-6 space-y-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <Label htmlFor="brain-edit-title">Judul</Label>
                            <Input
                              id="brain-edit-title"
                              type="text"
                              maxLength={200}
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              placeholder="Judul memori…"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor="brain-edit-tags">
                              Tags{" "}
                              <span className="text-zinc-500 font-normal">
                                (pisahkan dengan koma)
                              </span>
                            </Label>
                            <Input
                              id="brain-edit-tags"
                              type="text"
                              value={draftTagsInput}
                              onChange={(e) => setDraftTagsInput(e.target.value)}
                              placeholder="editorial, voice, hirahmat-dev"
                            />
                            {parsedDraftTags.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1 pt-1">
                                {parsedDraftTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-zinc-100 text-zinc-700"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Label htmlFor="brain-edit-content">
                              Konten Markdown
                            </Label>
                            <Tabs
                              value={editTab}
                              onValueChange={(value) => {
                                if (value === "editor" || value === "preview") {
                                  setEditTab(value);
                                }
                              }}
                            >
                              <TabsList>
                                <TabsTrigger value="editor">Editor</TabsTrigger>
                                <TabsTrigger value="preview">Preview</TabsTrigger>
                              </TabsList>
                            </Tabs>
                          </div>

                          {editTab === "editor" ? (
                            <Textarea
                              id="brain-edit-content"
                              value={draftContent}
                              onChange={(e) => setDraftContent(e.target.value)}
                              placeholder="Tulis isi memori dalam format Markdown…"
                              rows={16}
                              className="font-mono text-sm min-h-[340px]"
                            />
                          ) : (
                            <div className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 sm:p-6 min-h-[340px] overflow-x-auto [&>div>*:first-child]:mt-0">
                              {draftContent.trim() ? (
                                <ArticleRenderer
                                  markdown={draftContent}
                                  previewMode={true}
                                />
                              ) : (
                                <p className="text-sm text-zinc-400">
                                  Belum ada isi Markdown untuk dipratinjau.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <Tabs
                            value={readTab}
                            onValueChange={(value) => {
                              if (value === "preview" || value === "raw") {
                                setReadTab(value);
                              }
                            }}
                          >
                            <TabsList>
                              <TabsTrigger value="preview">Preview</TabsTrigger>
                              <TabsTrigger value="raw">Raw</TabsTrigger>
                            </TabsList>
                          </Tabs>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void handleCopyRaw()}
                          >
                            {copiedRaw ? (
                              <Check
                                className="size-3.5 text-emerald-600"
                                aria-hidden="true"
                              />
                            ) : (
                              <Copy className="size-3.5" aria-hidden="true" />
                            )}
                            <span>{copiedRaw ? "Disalin" : "Salin"}</span>
                          </Button>
                        </div>

                        {readTab === "preview" ? (
                          <div className="pt-1 overflow-x-auto [&>div>*:first-child]:mt-0">
                            {detail.content_md.trim() ? (
                              <ArticleRenderer
                                markdown={detail.content_md}
                                previewMode={true}
                              />
                            ) : (
                              <p className="text-sm text-zinc-400 py-6">
                                Memori ini belum memiliki konten Markdown.
                              </p>
                            )}
                          </div>
                        ) : (
                          <pre className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 text-xs sm:text-sm font-mono text-zinc-800 leading-relaxed whitespace-pre-wrap break-words overflow-x-auto">
                            {detail.content_md}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>

      {/* Mobile Sticky Bottom Action Bar while editing */}
      {isEditing ? (
        <div className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-zinc-200 px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))]">
          <div className="flex items-center gap-2 max-w-xl mx-auto">
            <Button
              variant="outline"
              disabled={saving}
              onClick={cancelEditMode}
              className="flex-1"
            >
              <X className="size-4" aria-hidden="true" />
              <span>Batal</span>
            </Button>
            <Button
              variant="accent"
              disabled={!canSave}
              onClick={() => void handleSave()}
              className="flex-1"
            >
              <Save className="size-4" aria-hidden="true" />
              <span>{saving ? "Menyimpan…" : "Simpan"}</span>
            </Button>
          </div>
        </div>
      ) : null}
    </StudioShell>
  );
}
