"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  ImagePlus,
  PenLine,
  Rocket,
  Save,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";

import {
  ArticleRenderer,
  InlineMarkdown,
} from "@/app/components/ArticleRenderer";
import { isValidSlug } from "@/app/lib/content/frontmatter";
import { extractTocFromMarkdown } from "@/app/lib/content/markdown";
import type {
  Article,
  ArticleCategory,
  ArticleLocale,
  ArticleStatus,
} from "@/app/lib/content/types";
import { formatDate } from "@/app/lib/dayjs";
import { getCategoryLabel } from "@/app/lib/i18n/dictionary";
import {
  isStudioSnapshotDirty,
  serializeStudioSnapshot,
} from "@/app/lib/studio/dirty";
import {
  isSafeArticleCover,
  toStudioPreviewSrc,
} from "@/app/lib/studio/preview";
import { ConfirmAlertDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { MediaPickerModal } from "./MediaPickerModal";
import { ConflictBanner, DeployWarningBanner } from "./SaveNotices";
import { useStudio } from "./StudioContext";
import { useIsMobile } from "./useIsMobile";
import { useStudioDirtyGuard } from "./useStudioDirtyGuard";

function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

type SaveAction = "save" | "publish" | "unpublish";

interface SaveResultState {
  type: SaveAction;
  keptPublished: boolean;
  deployOnly?: boolean;
  commitUrl?: string;
  actionsUrl?: string;
  deployed?: boolean;
  deployError?: string;
}

interface LocaleDraft {
  title: string;
  desc: string;
  coverAlt: string;
  body: string;
}

interface LocalizedApiEntry {
  article: Article;
  sha: string;
}

const EMPTY_LOCALE_DRAFT: LocaleDraft = {
  title: "",
  desc: "",
  coverAlt: "",
  body: "",
};

const CATEGORY_ITEMS: Record<ArticleCategory, string> = {
  Blog: "Blog",
  "Jurnal Proyek": "Jurnal Proyek",
};

function createEmptyDrafts(): Record<ArticleLocale, LocaleDraft> {
  return {
    en: { ...EMPTY_LOCALE_DRAFT },
    id: { ...EMPTY_LOCALE_DRAFT },
  };
}

export function ArticleEditor({ initialSlug }: { initialSlug?: string }) {
  const isNew = !initialSlug;
  const router = useRouter();
  const isMobile = useIsMobile();
  const {
    href,
    user,
    navigate,
    hasUndeployedChanges,
    isDeploying,
    markUndeployedChanges,
    markDeployTriggered,
  } = useStudio();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [initialDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState<SaveAction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saveResult, setSaveResult] = useState<SaveResultState | null>(null);

  const [activeLocale, setActiveLocale] = useState<ArticleLocale>("en");
  const [shas, setShas] = useState<Partial<Record<ArticleLocale, string>>>({});
  const [slug, setSlug] = useState(initialSlug || "");
  const [slugEditedManually, setSlugEditedManually] = useState(!isNew);
  const [category, setCategory] = useState<ArticleCategory>("Blog");
  const [status, setStatus] = useState<ArticleStatus>("draft");
  const [cover, setCover] = useState("");
  const [publishedOn, setPublishedOn] = useState(initialDate);
  const [updatedOn, setUpdatedOn] = useState("");
  const [drafts, setDrafts] = useState<Record<ArticleLocale, LocaleDraft>>(
    createEmptyDrafts,
  );

  const [baselineSnapshot, setBaselineSnapshot] = useState<string | null>(() =>
    isNew
      ? serializeStudioSnapshot({
          slug: "",
          category: "Blog",
          cover: "",
          publishedOn: initialDate,
          drafts: createEmptyDrafts(),
        })
      : null,
  );

  const [metaOpen, setMetaOpen] = useState(true);
  const metaInitializedRef = useRef(false);
  const [mobilePane, setMobilePane] = useState<"write" | "preview">("write");
  const [mediaTarget, setMediaTarget] = useState<"cover" | "inline" | null>(
    null,
  );
  const [confirmUnpublishOpen, setConfirmUnpublishOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const activeDraft = drafts[activeLocale];
  const title = activeDraft.title;
  const desc = activeDraft.desc;
  const coverAlt = activeDraft.coverAlt;
  const body = activeDraft.body;

  function updateActiveDraft(patch: Partial<LocaleDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [activeLocale]: { ...prev[activeLocale], ...patch },
    }));
  }

  // On phones, start with Metadata collapsed when editing an existing article so the canvas gets full height.
  useEffect(() => {
    if (metaInitializedRef.current) return;
    if (!isNew && isMobile) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync post-hydration mobile viewport state once
      setMetaOpen(false);
    }
    metaInitializedRef.current = true;
  }, [isMobile, isNew]);

  useEffect(() => {
    if (!initialSlug || !user) return;
    let active = true;

    async function loadArticle() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(
          `/api/studio/articles/${encodeURIComponent(initialSlug!)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
          },
        );
        const json = (await res.json()) as {
          article?: Article;
          sha?: string;
          locales?: {
            en: LocalizedApiEntry | null;
            id: LocalizedApiEntry | null;
          };
          error?: string;
        };
        if (!res.ok || !json.article) {
          throw new Error(json.error || "Article not found");
        }
        if (!active) return;

        const enEntry = json.locales?.en ?? null;
        const idEntry = json.locales?.id ?? null;
        const primary = enEntry?.article ?? idEntry?.article ?? json.article;

        const loadedDrafts: Record<ArticleLocale, LocaleDraft> = {
          en: enEntry
            ? {
                title: enEntry.article.title,
                desc: enEntry.article.desc,
                coverAlt: enEntry.article.coverAlt,
                body: enEntry.article.body,
              }
            : { ...EMPTY_LOCALE_DRAFT },
          id: idEntry
            ? {
                title: idEntry.article.title,
                desc: idEntry.article.desc,
                coverAlt: idEntry.article.coverAlt,
                body: idEntry.article.body,
              }
            : !enEntry
              ? {
                  title: json.article.title,
                  desc: json.article.desc,
                  coverAlt: json.article.coverAlt,
                  body: json.article.body,
                }
              : { ...EMPTY_LOCALE_DRAFT },
        };

        const loadedShas: Partial<Record<ArticleLocale, string>> = {};
        if (enEntry?.sha) loadedShas.en = enEntry.sha;
        if (idEntry?.sha) loadedShas.id = idEntry.sha;
        if (!enEntry && !idEntry && json.sha) loadedShas.id = json.sha;

        setActiveLocale(enEntry ? "en" : "id");
        setSlug(primary.slug);
        setCategory(primary.category);
        setStatus(primary.status);
        setCover(primary.cover);
        setPublishedOn(primary.publishedOn || "");
        setUpdatedOn(primary.updatedOn || "");
        setDrafts(loadedDrafts);
        setShas(loadedShas);
        setBaselineSnapshot(
          serializeStudioSnapshot({
            slug: primary.slug,
            category: primary.category,
            cover: primary.cover,
            publishedOn: primary.publishedOn || "",
            drafts: loadedDrafts,
          }),
        );
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load article",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadArticle();
    return () => {
      active = false;
    };
  }, [initialSlug, user]);

  const currentSnapshotInput = useMemo(
    () => ({
      slug,
      category,
      cover,
      publishedOn,
      drafts,
    }),
    [slug, category, cover, publishedOn, drafts],
  );

  const isDirty = useMemo(
    () => isStudioSnapshotDirty(baselineSnapshot, currentSnapshotInput),
    [baselineSnapshot, currentSnapshotInput],
  );

  const { clearDirtyNow } = useStudioDirtyGuard(isDirty);

  const toc = useMemo(() => extractTocFromMarkdown(body), [body]);
  const slugValid = isValidSlug(slug);

  const canSave = saving === null && !deleting && isDirty;
  const canPublish =
    saving === null &&
    !deleting &&
    !isDeploying &&
    (isNew ? isDirty : status === "draft" || isDirty || hasUndeployedChanges);

  function handleTitleChange(nextTitle: string) {
    updateActiveDraft({ title: nextTitle });
    if (
      isNew &&
      !slugEditedManually &&
      (activeLocale === "en" || !drafts.en.title.trim())
    ) {
      setSlug(slugifyTitle(nextTitle));
    }
  }

  function handleBackClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (isDirty) {
      event.preventDefault();
      navigate(href("/"));
    }
  }

  function insertSnippet(snippet: string) {
    const el = textareaRef.current;
    if (!el) {
      updateActiveDraft({ body: body ? `${body}\n\n${snippet}` : snippet });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = body.slice(0, start) + snippet + body.slice(end);
    updateActiveDraft({ body: next });
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  }

  async function executeSave(action: SaveAction) {
    setError("");
    setConflict(false);
    setSaveResult(null);

    const hasEnTitle = drafts.en.title.trim().length > 0;
    const hasIdTitle = drafts.id.title.trim().length > 0;

    if (!hasEnTitle && !hasIdTitle) {
      const msg = "Judul artikel wajib diisi (minimal di versi EN atau ID).";
      setError(msg);
      toast.error(msg);
      return;
    }

    for (const loc of ["en", "id"] as const) {
      const d = drafts[loc];
      const hasOther = Boolean(
        d.desc.trim() || d.coverAlt.trim() || d.body.trim(),
      );
      if ((hasOther || Boolean(shas[loc])) && !d.title.trim()) {
        const msg = `Judul artikel (${loc.toUpperCase()}) wajib diisi.`;
        setError(msg);
        toast.error(msg);
        return;
      }
    }

    if (!slugValid) {
      const msg =
        "Slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (contoh: catatan-rilis-baru).";
      setError(msg);
      toast.error(msg);
      return;
    }

    if (!isSafeArticleCover(cover.trim())) {
      const msg =
        "Cover harus berupa path lokal di bawah /images/ atau /content/ (URL eksternal tidak didukung).";
      setError(msg);
      toast.error(msg);
      return;
    }

    setSaving(action);
    try {
      // Already saved & published on main with no local edits -> trigger deploy directly (no empty commit)
      if (action === "publish" && !isNew && !isDirty && status === "published") {
        const res = await fetch("/api/studio/deploy", {
          method: "POST",
          credentials: "same-origin",
        });
        const json = (await res.json()) as {
          deployed?: boolean;
          actionsUrl?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Gagal memicu deploy produksi");
        }
        markDeployTriggered(json.actionsUrl);
        setSaveResult({
          type: "publish",
          keptPublished: true,
          deployOnly: true,
          actionsUrl: json.actionsUrl,
          deployed: json.deployed,
        });
        toast.success(
          json.deployed
            ? "Production deploy triggered"
            : "Changes are ready to deploy",
        );
        return;
      }

      const res = await fetch(
        `/api/studio/articles/${encodeURIComponent(slug)}`,
        {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category,
            cover,
            publishedOn,
            action,
            create: isNew,
            locales: {
              en: {
                ...drafts.en,
                sha: isNew ? undefined : shas.en,
              },
              id: {
                ...drafts.id,
                sha: isNew ? undefined : shas.id,
              },
            },
          }),
        },
      );

      const json = (await res.json()) as {
        article?: Article;
        sha?: string;
        locales?: {
          en: LocalizedApiEntry | null;
          id: LocalizedApiEntry | null;
        };
        commitUrl?: string;
        actionsUrl?: string;
        deployed?: boolean;
        deployError?: string;
        error?: string;
      };

      if (res.status === 409 && !isNew) setConflict(true);
      if (!res.ok || !json.article) {
        throw new Error(json.error || "Gagal menyimpan artikel");
      }

      const saved = json.article;
      const enSaved = json.locales?.en ?? null;
      const idSaved = json.locales?.id ?? null;

      const nextDrafts: Record<ArticleLocale, LocaleDraft> = {
        en: enSaved
          ? {
              title: enSaved.article.title,
              desc: enSaved.article.desc,
              coverAlt: enSaved.article.coverAlt,
              body: enSaved.article.body,
            }
          : drafts.en,
        id: idSaved
          ? {
              title: idSaved.article.title,
              desc: idSaved.article.desc,
              coverAlt: idSaved.article.coverAlt,
              body: idSaved.article.body,
            }
          : drafts.id,
      };

      const nextShas: Partial<Record<ArticleLocale, string>> = {};
      if (enSaved?.sha) nextShas.en = enSaved.sha;
      if (idSaved?.sha) nextShas.id = idSaved.sha;

      setShas(nextShas);
      setDrafts(nextDrafts);
      setCategory(saved.category);
      setCover(saved.cover);
      setStatus(saved.status);
      setPublishedOn(saved.publishedOn || "");
      setUpdatedOn(saved.updatedOn);
      setBaselineSnapshot(
        serializeStudioSnapshot({
          slug: saved.slug,
          category: saved.category,
          cover: saved.cover,
          publishedOn: saved.publishedOn || "",
          drafts: nextDrafts,
        }),
      );
      clearDirtyNow();

      const nextResult: SaveResultState = {
        type: action,
        keptPublished: saved.status === "published",
        commitUrl: json.commitUrl,
        actionsUrl: json.actionsUrl,
        deployed: json.deployed,
        deployError: json.deployError,
      };
      setSaveResult(nextResult);

      if (json.deployError) {
        markUndeployedChanges();
        toast.warning("Saved, but production deploy failed to trigger.");
      } else if (action === "publish") {
        markDeployTriggered(json.actionsUrl);
        toast.success(
          json.deployed
            ? "Article published & deploy triggered"
            : "Article published",
        );
      } else if (action === "unpublish") {
        markDeployTriggered(json.actionsUrl);
        toast.success("Article reverted to draft");
      } else {
        markUndeployedChanges();
        toast.success(
          saved.status === "published" ? "Changes saved" : "Draft saved",
        );
      }

      if (isNew) {
        router.replace(href(`/articles/${slug}`));
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan artikel";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(null);
      setConfirmUnpublishOpen(false);
    }
  }

  async function executeDelete() {
    if (isNew || !slug) return;
    setDeleting(true);
    setError("");
    try {
      const res = await fetch(
        `/api/studio/articles/${encodeURIComponent(slug)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shas, deploy: false }),
        },
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Gagal menghapus artikel");
      setBaselineSnapshot(null);
      clearDirtyNow();
      setConfirmDeleteOpen(false);
      toast.success("Article deleted");
      router.replace(href("/"));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menghapus artikel";
      setError(msg);
      toast.error(msg);
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-zinc-500">
        Loading article…
      </div>
    );
  }

  const saveLabel =
    saving === "save"
      ? "Saving…"
      : status === "published"
        ? "Save Changes"
        : "Save Draft";

  const deleteDisplayTitle =
    drafts.en.title || drafts.id.title || slug;

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <Link
            href={href("/")}
            onClick={handleBackClick}
            className="studio-pressable inline-flex items-center gap-1.5 min-h-11 md:min-h-8 px-1.5 -ml-1.5 rounded-lg text-sm font-medium text-zinc-600 hover:text-zinc-900 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Articles</span>
          </Link>
          <span className="text-zinc-300" aria-hidden="true">
            /
          </span>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border select-none ${
              status === "published"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-zinc-100 text-zinc-600 border-zinc-200"
            }`}
          >
            {status === "published" ? "Published" : "Draft"}
          </span>
          <Tabs
            value={activeLocale}
            onValueChange={(value) => {
              if (value === "en" || value === "id") {
                setActiveLocale(value);
              }
            }}
          >
            <TabsList aria-label="Article language" className="h-8">
              <TabsTrigger value="en" className="px-2.5 text-xs">
                EN
              </TabsTrigger>
              <TabsTrigger value="id" className="px-2.5 text-xs">
                ID
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {isDirty ? (
            <span
              data-testid="unsaved-badge"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 select-none"
            >
              <span className="size-1.5 rounded-full bg-amber-500" />
              <span>Unsaved changes</span>
            </span>
          ) : null}
        </div>

        {/* Secondary danger/unpublish actions (visible on mobile too, tucked cleanly) + Desktop Save/Publish */}
        <div className="flex flex-wrap items-center gap-2">
          {!isNew ? (
            <Button
              variant="outline"
              size="sm"
              disabled={deleting || saving !== null}
              onClick={() => setConfirmDeleteOpen(true)}
              aria-label="Delete"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </Button>
          ) : null}

          {!isNew && status === "published" ? (
            <Button
              variant="warning"
              size="sm"
              disabled={saving !== null || deleting}
              onClick={() => setConfirmUnpublishOpen(true)}
            >
              <Undo2 className="size-3.5" aria-hidden="true" />
              <span>
                {saving === "unpublish" ? "Unpublishing…" : "Unpublish"}
              </span>
            </Button>
          ) : null}

          <div className="hidden md:flex items-center gap-2">
            <Button
              variant="outline"
              disabled={!canSave}
              onClick={() => void executeSave("save")}
            >
              <Save className="size-4" aria-hidden="true" />
              <span>{saveLabel}</span>
            </Button>

            <Button
              variant="accent"
              disabled={!canPublish}
              onClick={() => void executeSave("publish")}
            >
              <Rocket className="size-4" aria-hidden="true" />
              <span>{saving === "publish" ? "Publishing…" : "Publish"}</span>
            </Button>
          </div>
        </div>
      </div>

      {error && conflict ? <ConflictBanner message={error} /> : null}
      {error && !conflict ? (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      <DeployWarningBanner error={saveResult?.deployError} />

      {saveResult ? (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="size-4 text-emerald-700 shrink-0"
              aria-hidden="true"
            />
            <span>
              {saveResult.type === "publish"
                ? saveResult.deployOnly
                  ? saveResult.deployed
                    ? "Deploy produksi dipicu dari main."
                    : "Perubahan di main siap di-deploy."
                  : saveResult.deployed
                    ? "Artikel berhasil di-commit & deploy produksi dipicu."
                    : "Artikel berhasil di-commit ke main."
                : saveResult.type === "unpublish"
                  ? "Artikel dikembalikan ke draft."
                  : saveResult.keptPublished
                    ? "Perubahan tersimpan ke main (status tetap Published) tanpa memicu deploy."
                    : "Draft tersimpan ke branch main tanpa memicu deploy."}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-medium">
            {saveResult.commitUrl ? (
              <a
                href={saveResult.commitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline hover:text-emerald-700"
              >
                <span>View Commit</span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            ) : null}
            {saveResult.actionsUrl ? (
              <a
                href={saveResult.actionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
              >
                <span>GitHub Actions Deploy</span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Frontmatter Panel */}
      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <button
          type="button"
          aria-expanded={metaOpen}
          onClick={() => setMetaOpen((v) => !v)}
          className="w-full min-h-11 px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-wider text-zinc-500 hover:bg-zinc-50 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-zinc-900"
        >
          <span className="truncate">
            <span className="sm:hidden">Metadata ({activeLocale.toUpperCase()})</span>
            <span className="hidden sm:inline">
              Article Metadata (Frontmatter · {activeLocale.toUpperCase()})
            </span>
          </span>
          <span className="inline-flex items-center gap-2 shrink-0 normal-case tracking-normal font-normal text-zinc-400">
            {!metaOpen && title ? (
              <span className="max-w-36 truncate text-zinc-600 font-medium">
                {title}
              </span>
            ) : null}
            {metaOpen ? (
              <ChevronUp className="size-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {metaOpen ? (
          <div className="p-4 sm:p-5 pt-2 border-t border-zinc-100 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="article-title">Title</Label>
              <Input
                id="article-title"
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder={
                  activeLocale === "en"
                    ? "Article title…"
                    : "Judul artikel…"
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="article-slug">
                Slug{" "}
                {!isNew ? (
                  <span className="text-zinc-400 font-normal">(locked)</span>
                ) : null}
              </Label>
              <Input
                id="article-slug"
                type="text"
                value={slug}
                readOnly={!isNew}
                aria-invalid={isNew && Boolean(slug) && !slugValid}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="slug-artikel-anda"
                className="font-mono"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="article-desc">
                Description (supports inline Markdown)
              </Label>
              <Textarea
                id="article-desc"
                rows={2}
                value={desc}
                onChange={(e) => updateActiveDraft({ desc: e.target.value })}
                placeholder={
                  activeLocale === "en"
                    ? "Short article summary…"
                    : "Ringkasan singkat artikel…"
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="article-category">Category</Label>
              <Select
                items={CATEGORY_ITEMS}
                value={category}
                onValueChange={(value) => {
                  if (value === "Blog" || value === "Jurnal Proyek") {
                    setCategory(value);
                  }
                }}
              >
                <SelectTrigger id="article-category" aria-label="Category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Blog">Blog</SelectItem>
                  <SelectItem value="Jurnal Proyek">Jurnal Proyek</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="article-published-on">Published Date</Label>
              <Input
                id="article-published-on"
                type="text"
                value={publishedOn}
                onChange={(e) => setPublishedOn(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="article-cover">Cover Image Path</Label>
              <div className="flex gap-2">
                <Input
                  id="article-cover"
                  type="text"
                  value={cover}
                  onChange={(e) => setCover(e.target.value)}
                  placeholder="/content/cover.png or /images/... (local only)"
                  className="flex-1 min-w-0 font-mono"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setMediaTarget("cover")}
                  className="shrink-0"
                >
                  <ImagePlus className="size-3.5" aria-hidden="true" />
                  <span>Pick / Upload</span>
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="article-cover-alt">Cover Alt Text</Label>
              <Input
                id="article-cover-alt"
                type="text"
                value={coverAlt}
                onChange={(e) =>
                  updateActiveDraft({ coverAlt: e.target.value })
                }
                placeholder={
                  activeLocale === "en"
                    ? "Short description of cover image…"
                    : "Deskripsi singkat gambar sampul…"
                }
              />
            </div>
          </div>
        ) : null}
      </section>

      {/* Mobile View Switcher (Base UI Tabs) */}
      <div className="lg:hidden">
        <Tabs
          value={mobilePane}
          onValueChange={(value) => {
            if (value === "write" || value === "preview") {
              setMobilePane(value);
            }
          }}
        >
          <TabsList className="w-full grid grid-cols-2">
            <TabsTrigger value="write">
              <PenLine className="size-3.5" aria-hidden="true" />
              <span>Write</span>
            </TabsTrigger>
            <TabsTrigger value="preview">
              <Eye className="size-3.5" aria-hidden="true" />
              <span>Live Preview</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Split Editor & Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Markdown Editor */}
        <div
          className={`bg-white border border-zinc-200 rounded-2xl overflow-hidden flex flex-col ${
            mobilePane === "preview" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="px-3 sm:px-4 py-2 border-b border-zinc-200 bg-zinc-50/70 flex items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(
              [
                ["# H1", "# "],
                ["## H2", "## "],
                ["Bold", "**teks**"],
                ["Italic", "*teks*"],
                ["Code", "```ts\n\n```"],
                ["Quote", "> "],
                [
                  "Callout",
                  '<Callout icon="💡" color="yellow_background">\n**Catatan Penting**\n\nIsi catatan di sini.\n</Callout>',
                ],
              ] as [string, string][]
            ).map(([label, snippet]) => (
              <button
                key={label}
                type="button"
                onClick={() => insertSnippet(snippet)}
                className="studio-pressable shrink-0 min-h-11 md:min-h-7 px-2.5 md:px-2 py-1 rounded-lg text-xs font-mono text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMediaTarget("inline")}
              className="studio-pressable shrink-0 inline-flex items-center gap-1 min-h-11 md:min-h-7 px-2.5 md:px-2 py-1 rounded-lg text-xs font-medium text-accent hover:bg-emerald-50 cursor-pointer select-none ml-auto focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
            >
              <ImagePlus className="size-3.5" aria-hidden="true" />
              <span>Insert Image</span>
            </button>
          </div>

          <Textarea
            id="article-body"
            ref={textareaRef}
            value={body}
            onChange={(e) => updateActiveDraft({ body: e.target.value })}
            placeholder="Tulis artikel dalam Markdown / MDX di sini…"
            aria-label="Article Markdown Body"
            spellCheck
            className="min-h-[420px] sm:min-h-[540px] lg:min-h-[680px] p-4 sm:p-5 font-mono rounded-none border-0 focus-visible:outline-none focus-visible:ring-0"
          />
        </div>

        {/* Live Preview (exact same ArticleRenderer as public site) */}
        <div
          className={`bg-white border border-zinc-200 rounded-2xl overflow-hidden ${
            mobilePane === "write" ? "hidden lg:block" : "block"
          }`}
        >
          <div className="px-5 py-2.5 border-b border-zinc-200 bg-zinc-50/70 flex items-center justify-between text-xs text-zinc-500">
            <span className="font-medium text-zinc-700">
              Live Preview ({activeLocale.toUpperCase()})
            </span>
            <span className="font-mono">
              {toc.length} heading{toc.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="p-5 sm:p-8 max-h-[760px] overflow-y-auto overscroll-contain">
            <header className="space-y-4 mb-8 pb-6 border-b border-zinc-100">
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
                  {title ? (
                    <InlineMarkdown text={title} />
                  ) : (
                    <span className="text-zinc-300">Untitled Article</span>
                  )}
                </h1>
                {desc ? (
                  <p className="text-base text-zinc-500">
                    <InlineMarkdown text={desc} />
                  </p>
                ) : null}
              </div>

              <p className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200 font-medium">
                  {getCategoryLabel(category, activeLocale)}
                </span>
                <span>
                  {formatDate(publishedOn, activeLocale) || "Unscheduled"}
                </span>
                {updatedOn ? (
                  <span>· Updated {formatDate(updatedOn, activeLocale)}</span>
                ) : null}
              </p>

              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={toStudioPreviewSrc(cover)}
                  alt={coverAlt || title}
                  className="w-full rounded-2xl border border-zinc-200 object-cover aspect-video"
                />
              ) : null}
            </header>

            {body.trim() ? (
              <ArticleRenderer
                markdown={body}
                previewMode
                resolveImageSrc={toStudioPreviewSrc}
              />
            ) : (
              <p className="text-sm text-zinc-400 italic">
                Pratinjau konten artikel akan muncul langsung di sini saat kamu
                menulis.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-zinc-200 px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))]">
        <div className="flex items-center gap-2 max-w-xl mx-auto">
          <Button
            variant="outline"
            disabled={!canSave}
            onClick={() => void executeSave("save")}
            className="flex-1"
          >
            <Save className="size-4" aria-hidden="true" />
            <span>{saveLabel}</span>
          </Button>
          <Button
            variant="accent"
            disabled={!canPublish}
            onClick={() => void executeSave("publish")}
            className="flex-1"
          >
            <Rocket className="size-4" aria-hidden="true" />
            <span>{saving === "publish" ? "Publishing…" : "Publish"}</span>
          </Button>
        </div>
      </div>

      <MediaPickerModal
        open={mediaTarget !== null}
        title={
          mediaTarget === "cover"
            ? "Select or Upload Cover Image"
            : "Insert Image into Article"
        }
        onClose={() => setMediaTarget(null)}
        onSelect={(url, altSuggestion) => {
          if (mediaTarget === "cover") {
            setCover(url);
            if (!coverAlt) updateActiveDraft({ coverAlt: altSuggestion });
          } else {
            insertSnippet(
              `\n<LocalImage src="${url}" alt="${altSuggestion}" />\n`,
            );
          }
        }}
      />

      <ConfirmAlertDialog
        open={confirmUnpublishOpen}
        onOpenChange={setConfirmUnpublishOpen}
        title="Revert article to draft?"
        description="This article will be marked as draft and removed from the public site after the next production deploy."
        cancelLabel="Cancel"
        confirmLabel={saving === "unpublish" ? "Unpublishing…" : "Unpublish"}
        confirmVariant="warning"
        busy={saving !== null}
        onConfirm={() => executeSave("unpublish")}
      />

      <ConfirmAlertDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete article?"
        description={`Delete "${deleteDisplayTitle}" from the repository? This action commits a deletion and cannot be undone.`}
        cancelLabel="Cancel"
        confirmLabel={deleting ? "Deleting…" : "Delete Article"}
        confirmVariant="destructive"
        busy={deleting}
        onConfirm={() => executeDelete()}
      />
    </div>
  );
}
