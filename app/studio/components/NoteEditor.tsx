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
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Link2,
  Rocket,
  Save,
  SlidersHorizontal,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";

import { InlineMarkdown } from "@/app/components/ArticleRenderer";
import { isValidSlug } from "@/app/lib/content/frontmatter";
import type { Note, NoteStatus } from "@/app/lib/content/notes";
import { formatDate } from "@/app/lib/dayjs";
import {
  isStudioSnapshotDirty,
  serializeStudioSnapshot,
} from "@/app/lib/studio/dirty";
import { hasLossyRoundTrip } from "@/app/lib/studio/mdx-tiptap";
import { ConfirmAlertDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type MediaModalState =
  | { kind: "inline" }
  | { kind: "replace"; onSelect: (url: string, altSuggestion: string) => void }
  | null;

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

export function NoteEditor({ initialSlug }: { initialSlug?: string }) {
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
  const [copyingInvite, setCopyingInvite] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saveResult, setSaveResult] = useState<SaveResultState | null>(null);

  const [sha, setSha] = useState<string | undefined>(undefined);
  const [slug, setSlug] = useState(initialSlug || "");
  const [slugEditedManually, setSlugEditedManually] = useState(!isNew);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<NoteStatus>("draft");
  const [publishedOn, setPublishedOn] = useState(initialDate);
  const [updatedOn, setUpdatedOn] = useState("");

  const [baselineSnapshot, setBaselineSnapshot] = useState<string | null>(() =>
    isNew
      ? serializeStudioSnapshot({
          slug: "",
          title: "",
          desc: "",
          body: "",
          publishedOn: initialDate,
        })
      : null,
  );

  const [detailsOpen, setDetailsOpen] = useState(isNew);
  const [editorMode, setEditorMode] = useState<EditorMode>("visual");
  const [docRevision, setDocRevision] = useState(0);
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [mediaModal, setMediaModal] = useState<MediaModalState>(null);
  const [confirmUnpublishOpen, setConfirmUnpublishOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!initialSlug || !user) return;
    let active = true;

    async function loadNote() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(
          `/api/studio/notes/${encodeURIComponent(initialSlug!)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
          },
        );
        const json = (await res.json()) as {
          note?: Note;
          sha?: string;
          error?: string;
        };
        if (!res.ok || !json.note) {
          throw new Error(json.error || "Note not found");
        }
        if (!active) return;

        const loaded = json.note;
        if (hasLossyRoundTrip(loaded.body)) {
          setEditorMode("mdx");
        }
        setSlug(loaded.slug);
        setTitle(loaded.title);
        setDesc(loaded.desc);
        setBody(loaded.body);
        setStatus(loaded.status);
        setPublishedOn(loaded.publishedOn || "");
        setUpdatedOn(loaded.updatedOn || "");
        setSha(json.sha);
        setDocRevision((r) => r + 1);
        setBaselineSnapshot(
          serializeStudioSnapshot({
            slug: loaded.slug,
            title: loaded.title,
            desc: loaded.desc,
            body: loaded.body,
            publishedOn: loaded.publishedOn || "",
          }),
        );
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load note");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadNote();
    return () => {
      active = false;
    };
  }, [initialSlug, user]);

  const currentSnapshotInput = useMemo(
    () => ({
      slug,
      title,
      desc,
      body,
      publishedOn,
    }),
    [slug, title, desc, body, publishedOn],
  );

  const isDirty = useMemo(
    () => isStudioSnapshotDirty(baselineSnapshot, currentSnapshotInput),
    [baselineSnapshot, currentSnapshotInput],
  );

  const { clearDirtyNow } = useStudioDirtyGuard(isDirty);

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
    setTitle(singleLine);
    if (isNew && !slugEditedManually) {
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
      navigate(href("/notes"));
    }
  }

  const handleRequestReplaceImage = useCallback(
    (payload: ReplaceImagePayload) => {
      setMediaModal({ kind: "replace", onSelect: payload.onSelect });
    },
    [],
  );

  async function handleCopyInvite() {
    if (isNew || status !== "published" || !slug) return;
    setCopyingInvite(true);
    try {
      const res = await fetch(
        `/api/studio/notes/${encodeURIComponent(slug)}/invite`,
        {
          method: "POST",
          credentials: "same-origin",
        },
      );
      const json = (await res.json()) as {
        inviteUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.inviteUrl) {
        throw new Error(json.error || "Gagal membuat link undangan");
      }
      await navigator.clipboard.writeText(json.inviteUrl);
      setCopiedInvite(true);
      toast.success("Link undangan disalin ke clipboard");
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyalin link undangan",
      );
    } finally {
      setCopyingInvite(false);
    }
  }

  async function executeSave(action: SaveAction) {
    setError("");
    setConflict(false);
    setSaveResult(null);

    if (!title.trim()) {
      const msg = "Judul catatan wajib diisi.";
      setError(msg);
      toast.error(msg);
      return;
    }

    if (!slugValid) {
      const msg =
        "Slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (contoh: catatan-sore-ini).";
      setDetailsOpen(true);
      setError(msg);
      toast.error(msg);
      return;
    }

    setSaving(action);
    try {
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
        `/api/studio/notes/${encodeURIComponent(slug)}`,
        {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            desc,
            body,
            publishedOn,
            action,
            create: isNew,
            sha: isNew ? undefined : sha,
          }),
        },
      );

      const json = (await res.json()) as {
        note?: Note;
        sha?: string;
        commitUrl?: string;
        actionsUrl?: string;
        deployed?: boolean;
        deployError?: string;
        error?: string;
      };

      if (res.status === 409 && !isNew) setConflict(true);
      if (!res.ok || !json.note) {
        throw new Error(json.error || "Gagal menyimpan catatan");
      }

      const saved = json.note;
      setSha(json.sha);
      setTitle(saved.title);
      setDesc(saved.desc);
      setBody(saved.body);
      setStatus(saved.status);
      setPublishedOn(saved.publishedOn || "");
      setUpdatedOn(saved.updatedOn);
      setBaselineSnapshot(
        serializeStudioSnapshot({
          slug: saved.slug,
          title: saved.title,
          desc: saved.desc,
          body: saved.body,
          publishedOn: saved.publishedOn || "",
        }),
      );
      clearDirtyNow();

      setSaveResult({
        type: action,
        keptPublished: saved.status === "published",
        commitUrl: json.commitUrl,
        actionsUrl: json.actionsUrl,
        deployed: json.deployed,
        deployError: json.deployError,
      });

      if (json.deployError) {
        markUndeployedChanges();
        toast.warning("Saved, but production deploy failed to trigger.");
      } else if (action === "publish") {
        markDeployTriggered(json.actionsUrl);
        toast.success(
          json.deployed
            ? "Note published & deploy triggered"
            : "Note published",
        );
      } else if (action === "unpublish") {
        markDeployTriggered(json.actionsUrl);
        toast.success("Note reverted to draft");
      } else {
        markUndeployedChanges();
        toast.success(
          saved.status === "published" ? "Changes saved" : "Draft saved",
        );
      }

      if (isNew) {
        router.replace(href(`/notes/${slug}`));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan catatan";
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
        `/api/studio/notes/${encodeURIComponent(slug)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sha, deploy: false }),
        },
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Gagal menghapus catatan");
      setBaselineSnapshot(null);
      clearDirtyNow();
      setConfirmDeleteOpen(false);
      toast.success("Note deleted");
      router.replace(href("/notes"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menghapus catatan";
      setError(msg);
      toast.error(msg);
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-zinc-500">
        Loading note…
      </div>
    );
  }

  const saveLabel =
    saving === "save"
      ? "Saving…"
      : status === "published"
        ? "Save Changes"
        : "Save Draft";

  const docKey = `note:${slug || "new"}:${docRevision}`;

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <Link
            href={href("/notes")}
            onClick={handleBackClick}
            className="studio-pressable inline-flex items-center gap-1.5 min-h-11 md:min-h-8 px-1.5 -ml-1.5 rounded-lg text-sm font-medium text-zinc-600 hover:text-zinc-900 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Catatan</span>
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
          {!isNew && status === "published" ? (
            <Button
              variant="outline"
              size="sm"
              disabled={copyingInvite}
              onClick={() => void handleCopyInvite()}
            >
              {copiedInvite ? (
                <Check className="size-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Link2 className="size-3.5" aria-hidden="true" />
              )}
              <span>{copiedInvite ? "Copied!" : "Copy Invite"}</span>
            </Button>
          ) : null}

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
                    ? "Catatan berhasil di-commit & deploy produksi dipicu."
                    : "Catatan berhasil di-commit ke main."
                : saveResult.type === "unpublish"
                  ? "Catatan dikembalikan ke draft."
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

      {/* Collapsible Details Panel */}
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
              {slug ? `ngopi.hirahmat.dev/${slug}` : "slug, date"}
            </span>
          </span>
          <span className="inline-flex items-center gap-2 shrink-0 text-zinc-500">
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
              <Label htmlFor="note-slug">
                Slug{" "}
                {!isNew ? (
                  <span className="text-zinc-500 font-normal">(locked)</span>
                ) : null}
              </Label>
              <Input
                id="note-slug"
                type="text"
                value={slug}
                readOnly={!isNew}
                aria-invalid={isNew && Boolean(slug) && !slugValid}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="slug-catatan-anda"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="note-published-on">Published Date</Label>
              <Input
                id="note-published-on"
                type="text"
                value={publishedOn}
                onChange={(e) => setPublishedOn(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="font-mono"
              />
            </div>
          </div>
        ) : null}
      </section>

      {/* Main Editor Card */}
      <article
        lang="id"
        className="-mx-4 bg-white border-y border-zinc-200 rounded-none sm:mx-0 sm:border sm:rounded-2xl shadow-2xs"
      >
        <header className="px-6 sm:px-10 pt-7 sm:pt-10 pb-6 border-b border-zinc-100">
          <div className="max-w-[780px] mx-auto space-y-4">
            <div className="space-y-2.5">
              {title.trim() && !editingTitle ? (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Edit note title"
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
                  <label htmlFor="note-title" className="sr-only">
                    Judul
                  </label>
                  <AutoGrowTextarea
                    id="note-title"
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
                    placeholder="Judul catatan…"
                    ariaLabel="Judul"
                    className="w-full block bg-transparent border-0 p-0 resize-none overflow-hidden text-3xl/[36px] sm:text-4xl/[44px] tracking-[-0.5px] sm:tracking-[-1px] font-bold text-foreground placeholder:text-zinc-300 focus:outline-none"
                  />
                </>
              )}

              {desc.trim() && !editingDesc ? (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Edit note excerpt"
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
                  <label htmlFor="note-desc" className="sr-only">
                    Kutipan singkat
                  </label>
                  <AutoGrowTextarea
                    id="note-desc"
                    value={desc}
                    autoFocus={editingDesc}
                    onChange={setDesc}
                    onBlur={() => setEditingDesc(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        setEditingDesc(false);
                      }
                    }}
                    placeholder="Tulis kutipan singkat catatan…"
                    ariaLabel="Kutipan singkat"
                    className="w-full block bg-transparent border-0 p-0 resize-none overflow-hidden text-base/normal sm:text-lg/normal -tracking-[.2px] text-gray-500 placeholder:text-zinc-300 focus:outline-none"
                  />
                </>
              )}
            </div>

            <p className="flex flex-wrap items-center gap-y-1.5 text-xs/[20px] sm:text-sm/[24px] tracking-[-0.15px] text-zinc-500">
              <span className="inline-block text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                #NulisAjaDulu
              </span>
              <span aria-hidden="true">&ensp;•&ensp;</span>
              <strong className="font-medium text-zinc-600">
                {formatDate(publishedOn, "id") || "Belum dijadwalkan"}
              </strong>
              {updatedOn ? (
                <>
                  <span aria-hidden="true">&ensp;•&ensp;</span>
                  <span>
                    Diperbarui{" "}
                    <strong className="font-medium text-zinc-600">
                      {formatDate(updatedOn, "id")}
                    </strong>
                  </span>
                </>
              ) : null}
            </p>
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
                Catatan ini memakai sintaks MDX khusus (seperti embed YouTube),
                jadi tetap di mode sumber MDX agar tidak ada konten yang hilang.
              </span>
            </div>
          </div>
        ) : null}

        <ArticleWysiwygCanvas
          ref={canvasRef}
          body={body}
          docKey={docKey}
          mode={effectiveEditorMode}
          visualDisabled={isLossyBody}
          onModeChange={handleModeChange}
          placeholder="Nulis aja dulu… (shortcut Markdown seperti #, ##, >, -, ``` langsung aktif)"
          onChange={setBody}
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
        scope="ngopi"
        title={
          mediaModal?.kind === "replace"
            ? "Replace Image"
            : "Insert Image into Note"
        }
        onClose={() => setMediaModal(null)}
        onSelect={(url, altSuggestion) => {
          if (!mediaModal) return;
          if (mediaModal.kind === "replace") {
            mediaModal.onSelect(url, altSuggestion);
          } else {
            canvasRef.current?.insertImage(url, altSuggestion);
          }
        }}
      />

      <ConfirmAlertDialog
        open={confirmUnpublishOpen}
        onOpenChange={setConfirmUnpublishOpen}
        title="Kembalikan catatan ke draft?"
        description="Catatan ini akan ditandai sebagai draft dan tidak bisa diakses di ngopi.hirahmat.dev setelah deploy produksi berikutnya."
        cancelLabel="Batal"
        confirmLabel={saving === "unpublish" ? "Unpublishing…" : "Unpublish"}
        confirmVariant="warning"
        busy={saving !== null}
        onConfirm={() => executeSave("unpublish")}
      />

      <ConfirmAlertDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Hapus catatan?"
        description={`Hapus "${title || slug}" dari repositori? Tindakan ini tidak bisa dibatalkan.`}
        cancelLabel="Batal"
        confirmLabel={deleting ? "Deleting…" : "Delete Note"}
        confirmVariant="destructive"
        busy={deleting}
        onConfirm={() => executeDelete()}
      />
    </div>
  );
}
