"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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
  Undo2,
  Trash2,
} from "lucide-react";

import {
  ArticleRenderer,
  InlineMarkdown,
} from "@/app/components/ArticleRenderer";
import { isValidSlug } from "@/app/lib/content/frontmatter";
import { extractTocFromMarkdown } from "@/app/lib/content/markdown";
import type {
  Article,
  ArticleCategory,
  ArticleStatus,
} from "@/app/lib/content/types";
import { formatDate } from "@/app/lib/dayjs";
import {
  isSafeArticleCover,
  toStudioPreviewSrc,
} from "@/app/lib/studio/preview";
import { MediaPickerModal } from "./MediaPickerModal";
import { ConflictBanner, DeployWarningBanner } from "./SaveNotices";
import { useStudio } from "./StudioContext";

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
  commitUrl?: string;
  actionsUrl?: string;
  deployed?: boolean;
  deployError?: string;
}

export function ArticleEditor({ initialSlug }: { initialSlug?: string }) {
  const isNew = !initialSlug;
  const router = useRouter();
  const { href, user } = useStudio();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState<SaveAction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saveResult, setSaveResult] = useState<SaveResultState | null>(null);

  const [sha, setSha] = useState<string | undefined>(undefined);
  const [slug, setSlug] = useState(initialSlug || "");
  const [slugEditedManually, setSlugEditedManually] = useState(!isNew);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [category, setCategory] = useState<ArticleCategory>("Blog");
  const [status, setStatus] = useState<ArticleStatus>("draft");
  const [cover, setCover] = useState("");
  const [coverAlt, setCoverAlt] = useState("");
  const [publishedOn, setPublishedOn] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [updatedOn, setUpdatedOn] = useState("");
  const [body, setBody] = useState("");

  const [metaOpen, setMetaOpen] = useState(true);
  const [mobilePane, setMobilePane] = useState<"write" | "preview">("write");
  const [mediaTarget, setMediaTarget] = useState<"cover" | "inline" | null>(
    null,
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
          error?: string;
        };
        if (!res.ok || !json.article) {
          throw new Error(json.error || "Article not found");
        }
        if (!active) return;
        const a = json.article;
        setSlug(a.slug);
        setTitle(a.title);
        setDesc(a.desc);
        setCategory(a.category);
        setStatus(a.status);
        setCover(a.cover);
        setCoverAlt(a.coverAlt);
        setPublishedOn(a.publishedOn || "");
        setUpdatedOn(a.updatedOn || "");
        setBody(a.body);
        setSha(json.sha);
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

  const toc = useMemo(() => extractTocFromMarkdown(body), [body]);
  const slugValid = isValidSlug(slug);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (isNew && !slugEditedManually) {
      setSlug(slugifyTitle(nextTitle));
    }
  }

  function insertSnippet(snippet: string) {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => (prev ? `${prev}\n\n${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = body.slice(0, start) + snippet + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  }

  async function handleSave(action: SaveAction) {
    setError("");
    setConflict(false);
    setSaveResult(null);

    if (
      action === "unpublish" &&
      !window.confirm(
        "Kembalikan artikel ini ke draft? Artikel akan hilang dari situs setelah deploy produksi berjalan.",
      )
    ) {
      return;
    }

    if (!title.trim()) {
      setError("Judul artikel wajib diisi.");
      return;
    }
    if (!slugValid) {
      setError(
        "Slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (contoh: catatan-rilis-baru).",
      );
      return;
    }

    if (!isSafeArticleCover(cover.trim())) {
      setError(
        "Cover harus berupa path lokal di bawah /images/ atau /content/ (URL eksternal tidak didukung).",
      );
      return;
    }

    setSaving(action);
    try {
      const res = await fetch(
        `/api/studio/articles/${encodeURIComponent(slug)}`,
        {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            desc,
            category,
            cover,
            coverAlt,
            publishedOn,
            body,
            action,
            create: isNew,
            sha: isNew ? undefined : sha,
          }),
        },
      );

      const json = (await res.json()) as {
        article?: Article;
        sha?: string;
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

      setSha(json.sha);
      setStatus(json.article.status);
      setPublishedOn(json.article.publishedOn);
      setUpdatedOn(json.article.updatedOn);
      setSaveResult({
        type: action,
        keptPublished: json.article.status === "published",
        commitUrl: json.commitUrl,
        actionsUrl: json.actionsUrl,
        deployed: json.deployed,
        deployError: json.deployError,
      });

      if (isNew) {
        router.replace(href(`/articles/${slug}`));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan artikel");
    } finally {
      setSaving(null);
    }
  }

  async function handleDelete() {
    if (isNew || !slug) return;
    if (
      !window.confirm(
        `Hapus artikel "${title || slug}" dari repositori? Tindakan ini akan membuat commit penghapusan di main.`,
      )
    ) {
      return;
    }
    setDeleting(true);
    setError("");
    try {
      const res = await fetch(
        `/api/studio/articles/${encodeURIComponent(slug)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sha, deploy: false }),
        },
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Gagal menghapus artikel");
      router.replace(href("/"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus artikel");
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-zinc-500">
        Loading article…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={href("/")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900"
          >
            <ArrowLeft className="size-4" />
            <span>Articles</span>
          </Link>
          <span className="text-zinc-300">/</span>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              status === "published"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-zinc-100 text-zinc-600 border-zinc-200"
            }`}
          >
            {status === "published" ? "Published" : "Draft"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isNew ? (
            <button
              type="button"
              disabled={deleting || saving !== null}
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 border border-zinc-200 cursor-pointer transition-colors disabled:opacity-50"
            >
              <Trash2 className="size-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          ) : null}

          <button
            type="button"
            disabled={saving !== null}
            onClick={() => void handleSave("save")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium text-zinc-800 bg-white hover:bg-zinc-100 border border-zinc-200 cursor-pointer transition-colors disabled:opacity-50"
          >
            <Save className="size-4" />
            <span>
              {saving === "save"
                ? "Saving…"
                : status === "published"
                  ? "Save Changes"
                  : "Save Draft"}
            </span>
          </button>

          {!isNew && status === "published" ? (
            <button
              type="button"
              disabled={saving !== null}
              onClick={() => void handleSave("unpublish")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium text-amber-800 bg-white hover:bg-amber-50 border border-amber-200 cursor-pointer transition-colors disabled:opacity-50"
            >
              <Undo2 className="size-4" />
              <span>{saving === "unpublish" ? "Unpublishing…" : "Unpublish"}</span>
            </button>
          ) : null}

          <button
            type="button"
            disabled={saving !== null}
            onClick={() => void handleSave("publish")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-white bg-accent hover:bg-accent-hover cursor-pointer transition-colors disabled:opacity-50"
          >
            <Rocket className="size-4" />
            <span>{saving === "publish" ? "Publishing…" : "Publish"}</span>
          </button>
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
            <CheckCircle2 className="size-4 text-emerald-700 shrink-0" />
            <span>
              {saveResult.type === "publish"
                ? saveResult.deployed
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
                <ExternalLink className="size-3" />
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
                <ExternalLink className="size-3" />
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Frontmatter Panel */}
      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setMetaOpen((v) => !v)}
          className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500 hover:bg-zinc-50 cursor-pointer"
        >
          <span>Article Metadata (Frontmatter)</span>
          {metaOpen ? (
            <ChevronUp className="size-4" />
          ) : (
            <ChevronDown className="size-4" />
          )}
        </button>

        {metaOpen ? (
          <div className="p-5 pt-2 border-t border-zinc-100 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Judul artikel…"
                className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200 focus:outline-none focus:border-zinc-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Slug{" "}
                {!isNew ? (
                  <span className="text-zinc-400 font-normal">(locked)</span>
                ) : null}
              </label>
              <input
                type="text"
                value={slug}
                readOnly={!isNew}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="slug-artikel-anda"
                className={`w-full px-3 py-2 rounded-xl text-sm font-mono border focus:outline-none ${
                  !isNew
                    ? "bg-zinc-50 text-zinc-500 border-zinc-200"
                    : slug && !slugValid
                      ? "border-red-300 focus:border-red-400"
                      : "border-zinc-200 focus:border-zinc-400"
                }`}
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Description (supports inline Markdown)
              </label>
              <textarea
                rows={2}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Ringkasan singkat artikel…"
                className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200 focus:outline-none focus:border-zinc-400 resize-y"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ArticleCategory)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-white border border-zinc-200 focus:outline-none focus:border-zinc-400"
              >
                <option value="Blog">Blog</option>
                <option value="Jurnal Proyek">Jurnal Proyek</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Published Date
              </label>
              <input
                type="text"
                value={publishedOn}
                onChange={(e) => setPublishedOn(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200 focus:outline-none focus:border-zinc-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Cover Image Path
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cover}
                  onChange={(e) => setCover(e.target.value)}
                  placeholder="/content/cover.png or /images/... (local only)"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200 focus:outline-none focus:border-zinc-400"
                />
                <button
                  type="button"
                  onClick={() => setMediaTarget("cover")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-800 cursor-pointer shrink-0"
                >
                  <ImagePlus className="size-3.5" />
                  <span>Pick / Upload</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Cover Alt Text
              </label>
              <input
                type="text"
                value={coverAlt}
                onChange={(e) => setCoverAlt(e.target.value)}
                placeholder="Deskripsi singkat gambar sampul…"
                className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200 focus:outline-none focus:border-zinc-400"
              />
            </div>
          </div>
        ) : null}
      </section>

      {/* Mobile View Switcher */}
      <div className="flex lg:hidden items-center p-1 rounded-xl bg-zinc-200/70 w-fit">
        <button
          type="button"
          onClick={() => setMobilePane("write")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
            mobilePane === "write"
              ? "bg-white text-zinc-900 shadow-2xs"
              : "text-zinc-600"
          }`}
        >
          <PenLine className="size-3.5" />
          <span>Write</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("preview")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
            mobilePane === "preview"
              ? "bg-white text-zinc-900 shadow-2xs"
              : "text-zinc-600"
          }`}
        >
          <Eye className="size-3.5" />
          <span>Live Preview</span>
        </button>
      </div>

      {/* Split Editor & Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Markdown Editor */}
        <div
          className={`bg-white border border-zinc-200 rounded-2xl overflow-hidden flex flex-col ${
            mobilePane === "preview" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="px-4 py-2.5 border-b border-zinc-200 bg-zinc-50/70 flex flex-wrap items-center gap-1.5">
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
                className="px-2 py-1 rounded-md text-xs font-mono text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 cursor-pointer transition-colors"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMediaTarget("inline")}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-accent hover:bg-emerald-50 cursor-pointer transition-colors ml-auto"
            >
              <ImagePlus className="size-3.5" />
              <span>Insert Image</span>
            </button>
          </div>

          <textarea
            ref={textareaRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Tulis artikel dalam Markdown / MDX di sini…"
            spellCheck
            className="w-full min-h-[540px] lg:min-h-[680px] p-5 text-sm font-mono leading-relaxed text-zinc-900 focus:outline-none resize-y"
          />
        </div>

        {/* Live Preview (exact same ArticleRenderer as public site) */}
        <div
          className={`bg-white border border-zinc-200 rounded-2xl overflow-hidden ${
            mobilePane === "write" ? "hidden lg:block" : "block"
          }`}
        >
          <div className="px-5 py-2.5 border-b border-zinc-200 bg-zinc-50/70 flex items-center justify-between text-xs text-zinc-500">
            <span className="font-medium text-zinc-700">Live Preview</span>
            <span className="font-mono">
              {toc.length} heading{toc.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="p-6 sm:p-8 max-h-[760px] overflow-y-auto">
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
                  {category}
                </span>
                <span>{formatDate(publishedOn) || "Unscheduled"}</span>
                {updatedOn ? (
                  <span>· Updated {formatDate(updatedOn)}</span>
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
            if (!coverAlt) setCoverAlt(altSuggestion);
          } else {
            insertSnippet(
              `\n<LocalImage src="${url}" alt="${altSuggestion}" />\n`,
            );
          }
        }}
      />
    </div>
  );
}
