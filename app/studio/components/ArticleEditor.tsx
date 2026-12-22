"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ImagePlus,
  Rocket,
  Save,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { InlineMarkdown } from "@/app/components/ArticleRenderer";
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
import { hasLossyRoundTrip } from "@/app/lib/studio/mdx-tiptap";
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
import {
  ArticleWysiwygCanvas,
  type ArticleWysiwygCanvasHandle,
} from "./editor/ArticleWysiwygCanvas";
import type { ReplaceImagePayload } from "./editor/EditorContext";
import type { EditorMode } from "./editor/EditorToolbar";
import { MediaPickerModal } from "./MediaPickerModal";
import { ConflictBanner, DeployWarningBanner } from "./SaveNotices";
import { useStudio } from "./StudioContext";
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

type MediaModalState =
  | { kind: "cover" }
  | { kind: "inline" }
  | { kind: "replace"; onSelect: (url: string, altSuggestion: string) => void }
  | null;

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

function AutoGrowTextarea({
  id,
  value,
  onChange,
  onKeyDown,
  onBlur,
  autoFocus = false,
  placeholder,
  ariaLabel,
  className,
}: {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onBlur?: () => void;
  autoFocus?: boolean;
  placeholder: string;
  ariaLabel: string;
  className: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const syncHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useEffect(() => {
    if (!autoFocus) return;
    const el = ref.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange(len, len);
  }, [autoFocus]);

  useEffect(() => {
    const onResize = () => syncHeight();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [syncHeight]);

  return (
    <textarea
      ref={ref}
      id={id}
      rows={1}
      data-keep-font-size="true"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={className}
    />
  );
}

export function ArticleEditor({ initialSlug }: { initialSlug?: string }) {
  const isNew = !initialSlug;
  const router = useRouter();
  const {
    href,
    user,
    navigate,
    hasUndeployedChanges,
    isDeploying,
    markUndeployedChanges,
    markDeployTriggered,
  } = useStudio();

  const canvasRef = useRef<ArticleWysiwygCanvasHandle>(null);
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

  // Collapsed by default when editing an existing article so the live canvas starts immediately;
  // expanded by default for brand-new articles so slug & category are immediately accessible.
  const [detailsOpen, setDetailsOpen] = useState(isNew);
  const [editorMode, setEditorMode] = useState<EditorMode>("visual");
  const [docRevision, setDocRevision] = useState(0);
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [coverAltOpen, setCoverAltOpen] = useState(false);
  const [mediaModal, setMediaModal] = useState<MediaModalState>(null);
  const [confirmUnpublishOpen, setConfirmUnpublishOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const activeDraft = drafts[activeLocale];
  const title = activeDraft.title;
  const desc = activeDraft.desc;
  const coverAlt = activeDraft.coverAlt;
  const body = activeDraft.body;

  const updateActiveDraft = useCallback(
    (patch: Partial<LocaleDraft>) => {
      setDrafts((prev) => ({
        ...prev,
        [activeLocale]: { ...prev[activeLocale], ...patch },
      }));
    },
    [activeLocale],
  );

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

        const initialLocale: ArticleLocale = enEntry ? "en" : "id";
        setActiveLocale(initialLocale);
        if (hasLossyRoundTrip(loadedDrafts[initialLocale].body)) {
          setEditorMode("mdx");
        }
        setSlug(primary.slug);
        setCategory(primary.category);
        setStatus(primary.status);
        setCover(primary.cover);
        setPublishedOn(primary.publishedOn || "");
        setUpdatedOn(primary.updatedOn || "");
        setDrafts(loadedDrafts);
        setShas(loadedShas);
        setDocRevision((r) => r + 1);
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
  const isLossyBody = useMemo(() => hasLossyRoundTrip(body), [body]);
  const effectiveEditorMode: EditorMode = isLossyBody ? "mdx" : editorMode;
  const slugValid = isValidSlug(slug);

  const canSave = saving === null && !deleting && isDirty;
  const canPublish =
    saving === null &&
    !deleting &&
    !isDeploying &&
    (isNew ? isDirty : status === "draft" || isDirty || hasUndeployedChanges);

  function handleTitleChange(nextTitle: string) {
    const singleLine = nextTitle.replace(/\r?\n/g, " ");
    updateActiveDraft({ title: singleLine });
    if (
      isNew &&
      !slugEditedManually &&
      (activeLocale === "en" || !drafts.en.title.trim())
    ) {
      setSlug(slugifyTitle(singleLine));
    }
  }

  function handleModeChange(nextMode: EditorMode) {
    if (nextMode === "visual" && isLossyBody) return;
    if (nextMode === editorMode) return;
    if (nextMode === "visual") {
      setDocRevision((r) => r + 1);
    }
    setEditorMode(nextMode);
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

  const handleRequestReplaceImage = useCallback(
    (payload: ReplaceImagePayload) => {
      setMediaModal({ kind: "replace", onSelect: payload.onSelect });
    },
    [],
  );

  const handleBodyChange = useCallback(
    (nextBody: string) => {
      updateActiveDraft({ body: nextBody });
    },
    [updateActiveDraft],
  );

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
      setDetailsOpen(true);
      setError(msg);
      toast.error(msg);
      return;
    }

    if (!isSafeArticleCover(cover.trim())) {
      const msg =
        "Cover harus berupa path lokal di bawah /images/ atau /content/ (URL eksternal tidak didukung).";
      setDetailsOpen(true);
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

  const deleteDisplayTitle = drafts.en.title || drafts.id.title || slug;
  const docKey = `${slug || "new"}:${activeLocale}:${docRevision}`;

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
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border select-none ${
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
                const nextLocale: ArticleLocale = value;
                setActiveLocale(nextLocale);
                setEditingTitle(false);
                setEditingDesc(false);
                if (hasLossyRoundTrip(drafts[nextLocale].body)) {
                  setEditorMode("mdx");
                }
              }
            }}
          >
            <TabsList aria-label="Article language" className="h-9 md:h-8 p-0.5">
              <TabsTrigger
                value="en"
                className="min-h-8 md:min-h-7 px-2.5 py-1 text-xs"
              >
                EN
              </TabsTrigger>
              <TabsTrigger
                value="id"
                className="min-h-8 md:min-h-7 px-2.5 py-1 text-xs"
              >
                ID
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {isDirty ? (
            <span
              data-testid="unsaved-badge"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 select-none"
            >
              <span className="size-1.5 rounded-full bg-amber-500" />
              <span>Unsaved changes</span>
            </span>
          ) : null}
        </div>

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

      {/* Collapsible Technical Details Panel */}
      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((v) => !v)}
          className="w-full min-h-11 px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-xs font-medium text-zinc-600 hover:bg-zinc-50 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-zinc-900"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <SlidersHorizontal
              className="size-3.5 text-zinc-400 shrink-0"
              aria-hidden="true"
            />
            <span className="font-semibold text-zinc-700">Details</span>
            <span className="hidden sm:inline text-zinc-500 font-mono truncate">
              {slug ? `/${slug}` : "slug, category, date, cover"}
            </span>
          </span>
          <span className="inline-flex items-center gap-2.5 shrink-0 text-zinc-500">
            <span className="font-mono text-xs">
              {toc.length} heading{toc.length === 1 ? "" : "s"}
            </span>
            {detailsOpen ? (
              <ChevronUp className="size-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {detailsOpen ? (
          <div className="p-4 sm:p-5 pt-3 border-t border-zinc-100 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="article-slug">
                Slug{" "}
                {!isNew ? (
                  <span className="text-zinc-500 font-normal">(locked)</span>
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
                  placeholder="/content/cover.png or /images/..."
                  className="flex-1 min-w-0 font-mono"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setMediaModal({ kind: "cover" })}
                  className="shrink-0"
                >
                  <ImagePlus className="size-3.5" aria-hidden="true" />
                  <span>Pick</span>
                </Button>
              </div>
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="article-cover-alt">
                Cover Alt Text ({activeLocale.toUpperCase()})
              </Label>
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

      {/* Full-width Studio Card with Centered Live WYSIWYG Article Column */}
      <article
        lang={activeLocale}
        className="-mx-4 bg-white border-y border-zinc-200 rounded-none sm:mx-0 sm:border sm:rounded-2xl shadow-2xs"
      >
        {/* Inline Editable Header (centered reading width matching ArticleDetailView.tsx) */}
        <header className="px-6 sm:px-10 pt-7 sm:pt-10 pb-6 border-b border-zinc-100">
          <div className="max-w-[780px] mx-auto space-y-5">
            <div className="space-y-2.5">
            {title.trim() && !editingTitle ? (
              <div
                role="button"
                tabIndex={0}
                aria-label="Edit article title"
                data-testid="article-title-rendered"
                onClick={() => setEditingTitle(true)}
                onFocus={() => setEditingTitle(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setEditingTitle(true);
                  }
                }}
                className="w-full cursor-text text-3xl/[36px] sm:text-4xl/[44px] tracking-[-0.5px] sm:tracking-[-1px] font-bold text-foreground rounded-md hover:bg-zinc-50/80 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                <h1 className="m-0">
                  <InlineMarkdown text={title} />
                </h1>
              </div>
            ) : (
              <>
                <label htmlFor="article-title" className="sr-only">
                  Title
                </label>
                <AutoGrowTextarea
                  id="article-title"
                  value={title}
                  autoFocus={editingTitle}
                  onChange={handleTitleChange}
                  onBlur={() => setEditingTitle(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setEditingTitle(false);
                      setEditingDesc(true);
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setEditingTitle(false);
                    }
                  }}
                  placeholder={
                    activeLocale === "en" ? "Article title…" : "Judul artikel…"
                  }
                  ariaLabel="Title"
                  className="w-full block bg-transparent border-0 p-0 resize-none overflow-hidden text-3xl/[36px] sm:text-4xl/[44px] tracking-[-0.5px] sm:tracking-[-1px] font-bold text-foreground placeholder:text-zinc-300 focus:outline-none"
                />
              </>
            )}

            {desc.trim() && !editingDesc ? (
              <div
                role="button"
                tabIndex={0}
                aria-label="Edit article description"
                data-testid="article-desc-rendered"
                onClick={() => setEditingDesc(true)}
                onFocus={() => setEditingDesc(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setEditingDesc(true);
                  }
                }}
                className="w-full cursor-text text-base/normal sm:text-lg/normal -tracking-[.2px] text-gray-500 rounded-md hover:bg-zinc-50/80 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                <p className="m-0">
                  <InlineMarkdown text={desc} />
                </p>
              </div>
            ) : (
              <>
                <label htmlFor="article-desc" className="sr-only">
                  Description
                </label>
                <AutoGrowTextarea
                  id="article-desc"
                  value={desc}
                  autoFocus={editingDesc}
                  onChange={(next) => updateActiveDraft({ desc: next })}
                  onBlur={() => setEditingDesc(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setEditingDesc(false);
                    }
                  }}
                  placeholder={
                    activeLocale === "en"
                      ? "Write a short article summary (supports inline Markdown)…"
                      : "Tulis ringkasan singkat artikel (mendukung Markdown sebaris)…"
                  }
                  ariaLabel="Description"
                  className="w-full block bg-transparent border-0 p-0 resize-none overflow-hidden text-base/normal sm:text-lg/normal -tracking-[.2px] text-gray-500 placeholder:text-zinc-300 focus:outline-none"
                />
              </>
            )}
          </div>

          {/* Metadata Pills Row (matches ArticleDetailView.tsx) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex flex-wrap items-center gap-y-1.5 text-xs/[20px] sm:text-sm/[24px] tracking-[-0.15px] text-zinc-500">
              <span className="inline-block text-xs font-medium px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200">
                {getCategoryLabel(category, activeLocale)}
              </span>
              <span aria-hidden="true">&ensp;•&ensp;</span>
              <strong className="font-medium text-zinc-600">
                {formatDate(publishedOn, activeLocale) || "Unscheduled"}
              </strong>
              {updatedOn ? (
                <>
                  <span aria-hidden="true">&ensp;•&ensp;</span>
                  <span>
                    Updated{" "}
                    <strong className="font-medium text-zinc-600">
                      {formatDate(updatedOn, activeLocale)}
                    </strong>
                  </span>
                </>
              ) : null}
            </p>

            {!cover ? (
              <button
                type="button"
                onClick={() => setMediaModal({ kind: "cover" })}
                className="studio-pressable inline-flex items-center gap-1.5 min-h-9 md:min-h-7 px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
              >
                <ImagePlus className="size-3.5" aria-hidden="true" />
                <span>Add cover image</span>
              </button>
            ) : null}
          </div>

          {/* Live Cover Image */}
          {cover ? (
            <div className="group/cover space-y-2">
              <div className="relative overflow-hidden rounded-2xl border border-gray-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={toStudioPreviewSrc(cover)}
                  alt={coverAlt || title}
                  className="w-full object-cover block"
                />
                <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover/cover:opacity-100 sm:group-focus-within/cover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => setMediaModal({ kind: "cover" })}
                    className="studio-pressable inline-flex items-center gap-1.5 min-h-9 md:min-h-8 px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur-xs border border-zinc-200 shadow-xs text-xs font-medium text-zinc-800 hover:bg-white cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-zinc-900"
                  >
                    <ImagePlus className="size-3.5" aria-hidden="true" />
                    <span>Change</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverAltOpen((v) => !v)}
                    className="studio-pressable inline-flex items-center min-h-9 md:min-h-8 px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur-xs border border-zinc-200 shadow-xs text-xs font-medium text-zinc-800 hover:bg-white cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-zinc-900"
                  >
                    Alt
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCover("");
                      setCoverAltOpen(false);
                    }}
                    aria-label="Remove cover image"
                    className="studio-pressable inline-flex items-center justify-center size-9 md:size-8 rounded-lg bg-white/95 backdrop-blur-xs border border-zinc-200 shadow-xs text-red-600 hover:bg-red-50 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-zinc-900"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {coverAltOpen ? (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="inline-cover-alt"
                    className="text-xs font-medium text-zinc-500 shrink-0"
                  >
                    Cover alt
                  </label>
                  <input
                    id="inline-cover-alt"
                    type="text"
                    value={coverAlt}
                    onChange={(e) =>
                      updateActiveDraft({ coverAlt: e.target.value })
                    }
                    placeholder={
                      activeLocale === "en"
                        ? "Describe cover image…"
                        : "Deskripsi gambar sampul…"
                    }
                    className="flex-1 min-w-0 min-h-9 md:min-h-8 px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 text-base md:text-xs text-zinc-800 focus-visible:outline-2 focus-visible:outline-zinc-900"
                  />
                  <button
                    type="button"
                    onClick={() => setCoverAltOpen(false)}
                    className="studio-pressable min-h-9 md:min-h-8 px-2.5 py-1 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer select-none"
                  >
                    Done
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          </div>
        </header>

        {isLossyBody ? (
          <div
            role="status"
            data-testid="lossy-mdx-notice"
            className="px-6 sm:px-10 py-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900"
          >
            <div className="max-w-[780px] mx-auto flex items-center gap-2">
              <AlertTriangle
                className="size-4 text-amber-700 shrink-0"
                aria-hidden="true"
              />
              <span>
                This {activeLocale.toUpperCase()} version contains custom or
                unsupported MDX syntax, so it stays in MDX source mode to
                protect your content from data loss.
              </span>
            </div>
          </div>
        ) : null}

        {/* Sticky Formatting Toolbar + Live Tiptap Canvas / MDX Source */}
        <ArticleWysiwygCanvas
          ref={canvasRef}
          body={body}
          docKey={docKey}
          mode={effectiveEditorMode}
          visualDisabled={isLossyBody}
          onModeChange={handleModeChange}
          placeholder={
            activeLocale === "en"
              ? "Start writing your article… (Markdown shortcuts like #, ##, >, -, ``` work directly)"
              : "Mulai tulis artikel… (shortcut Markdown seperti #, ##, >, -, ``` langsung aktif)"
          }
          onChange={handleBodyChange}
          onRequestInsertImage={() => setMediaModal({ kind: "inline" })}
          onRequestReplaceImage={handleRequestReplaceImage}
        />
      </article>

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
        open={mediaModal !== null}
        title={
          mediaModal?.kind === "cover"
            ? "Select or Upload Cover Image"
            : mediaModal?.kind === "replace"
              ? "Replace Article Image"
              : "Insert Image into Article"
        }
        onClose={() => setMediaModal(null)}
        onSelect={(url, altSuggestion) => {
          if (!mediaModal) return;
          if (mediaModal.kind === "cover") {
            setCover(url);
            if (!coverAlt) updateActiveDraft({ coverAlt: altSuggestion });
          } else if (mediaModal.kind === "replace") {
            mediaModal.onSelect(url, altSuggestion);
          } else {
            canvasRef.current?.insertImage(url, altSuggestion);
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
