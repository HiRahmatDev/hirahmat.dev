"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";

import type { NoteSummary } from "@/app/lib/content/notes";
import { formatDate } from "@/app/lib/dayjs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStudio } from "../components/StudioContext";
import { StudioShell } from "../components/StudioShell";

type StatusFilter = "all" | "published" | "draft";

export default function StudioNotesPage() {
  const { href, user } = useStudio();
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [copyingSlug, setCopyingSlug] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  async function loadNotes() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/studio/notes", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const json = (await res.json()) as {
        notes?: NoteSummary[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load notes");
      }
      setNotes(json.notes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load notes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- load notes once authenticated
      void loadNotes();
    }
  }, [user]);

  const counts = useMemo(() => {
    let published = 0;
    let draft = 0;
    for (const note of notes) {
      if (note.status === "draft") draft++;
      else published++;
    }
    return { all: notes.length, published, draft };
  }, [notes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((note) => {
      if (statusFilter !== "all" && note.status !== statusFilter) return false;
      if (!q) return true;
      return (
        note.plainTitle.toLowerCase().includes(q) ||
        note.slug.toLowerCase().includes(q) ||
        note.plainDesc.toLowerCase().includes(q)
      );
    });
  }, [notes, query, statusFilter]);

  async function handleCopyInvite(slug: string) {
    setCopyingSlug(slug);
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
      setCopiedSlug(slug);
      toast.success("Link undangan disalin ke clipboard");
      setTimeout(() => {
        setCopiedSlug((prev) => (prev === slug ? null : prev));
      }, 2000);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyalin link undangan",
      );
    } finally {
      setCopyingSlug(null);
    }
  }

  return (
    <StudioShell>
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              Catatan Pribadi (#NulisAjaDulu)
            </h1>
            <p className="text-sm text-zinc-600">
              Kelola catatan di <span className="font-mono">ngopi.hirahmat.dev</span>.
              Salin link undangan untuk berbagi satu tulisan tanpa membuka halaman lainnya.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => void loadNotes()}
              aria-label="Refresh notes"
            >
              <RefreshCw
                className={`size-4 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Link
              href={href("/notes/new")}
              className={buttonVariants({
                variant: "accent",
                className: "flex-1 sm:flex-initial",
              })}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>New Note</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Tabs
            value={statusFilter}
            onValueChange={(value) => {
              if (
                value === "all" ||
                value === "published" ||
                value === "draft"
              ) {
                setStatusFilter(value);
              }
            }}
          >
            <TabsList className="w-full sm:w-fit grid grid-cols-3 sm:inline-flex">
              <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
              <TabsTrigger value="published">
                Published ({counts.published})
              </TabsTrigger>
              <TabsTrigger value="draft">Draft ({counts.draft})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative w-full sm:w-72">
            <Search
              className="size-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, slug, excerpt…"
              aria-label="Search notes"
              className="pl-9"
            />
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}

        <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              Loading notes…
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-700">
                No matching notes
              </p>
              <p className="text-xs text-zinc-500">
                Try clearing your filter or start a new note.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200">
              {filtered.map((note) => {
                const isCopied = copiedSlug === note.slug;
                const isCopying = copyingSlug === note.slug;

                return (
                  <li
                    key={note.slug}
                    className="p-4 sm:px-5 hover:bg-zinc-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border select-none ${
                            note.status === "published"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-zinc-100 text-zinc-600 border-zinc-200"
                          }`}
                        >
                          {note.status === "published" ? "Published" : "Draft"}
                        </span>
                        <span className="text-xs font-mono text-zinc-400 truncate max-w-full">
                          /{note.slug}
                        </span>
                      </div>
                      <Link
                        href={href(`/notes/${note.slug}`)}
                        className="block font-semibold text-base text-zinc-900 hover:text-text-accent truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 rounded"
                      >
                        {note.plainTitle || note.slug}
                      </Link>
                      <p className="text-xs text-zinc-500">
                        Published{" "}
                        <span className="font-medium text-zinc-700">
                          {formatDate(note.publishedOn, "id") || "—"}
                        </span>
                        {note.plainDesc ? (
                          <span className="hidden md:inline text-zinc-400">
                            {" · "}
                            {note.plainDesc.slice(0, 90)}
                            {note.plainDesc.length > 90 ? "…" : ""}
                          </span>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {note.status === "published" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isCopying}
                          onClick={() => void handleCopyInvite(note.slug)}
                          className="text-zinc-600 hover:text-zinc-900"
                        >
                          {isCopied ? (
                            <Check
                              className="size-3.5 text-emerald-600"
                              aria-hidden="true"
                            />
                          ) : (
                            <Link2 className="size-3.5" aria-hidden="true" />
                          )}
                          <span>{isCopied ? "Copied" : "Copy Invite"}</span>
                        </Button>
                      ) : null}
                      <Link
                        href={href(`/notes/${note.slug}`)}
                        className={buttonVariants({
                          variant: "secondary",
                          size: "sm",
                        })}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </StudioShell>
  );
}
