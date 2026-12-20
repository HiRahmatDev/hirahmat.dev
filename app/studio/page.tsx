"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Pencil, Plus, RefreshCw, Search } from "lucide-react";

import type { ArticleSummary } from "@/app/lib/content/types";
import { formatDate } from "@/app/lib/dayjs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStudio } from "./components/StudioContext";
import { StudioShell } from "./components/StudioShell";

type StatusFilter = "all" | "published" | "draft";

export default function StudioDashboardPage() {
  const { href, user } = useStudio();
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  async function loadArticles() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/studio/articles", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const json = (await res.json()) as {
        articles?: ArticleSummary[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load articles");
      }
      setArticles(json.articles || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load articles");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- trigger async article list fetch once authenticated
      void loadArticles();
    }
  }, [user]);

  const counts = useMemo(() => {
    let published = 0;
    let draft = 0;
    for (const art of articles) {
      if (art.status === "draft") draft++;
      else published++;
    }
    return { all: articles.length, published, draft };
  }, [articles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((art) => {
      if (statusFilter !== "all" && art.status !== statusFilter) return false;
      if (!q) return true;
      return (
        art.plainTitle.toLowerCase().includes(q) ||
        art.slug.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q)
      );
    });
  }, [articles, query, statusFilter]);

  return (
    <StudioShell>
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              Articles &amp; Drafts
            </h1>
            <p className="text-sm text-zinc-600">
              Kelola tulisan MDX di repositori. Simpan draft tanpa deploy, atau
              publish untuk memicu rilis produksi.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => void loadArticles()}
              aria-label="Refresh articles"
            >
              <RefreshCw
                className={`size-4 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Link
              href={href("/articles/new")}
              className={buttonVariants({
                variant: "accent",
                className: "flex-1 sm:flex-initial",
              })}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>New Article</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Tabs
            value={statusFilter}
            onValueChange={(value) => {
              if (value === "all" || value === "published" || value === "draft") {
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
              placeholder="Search title, slug, category…"
              aria-label="Search articles"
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
              Loading articles…
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-700">
                No matching articles
              </p>
              <p className="text-xs text-zinc-500">
                Try clearing your filter or start a fresh draft.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200">
              {filtered.map((article) => (
                <li
                  key={article.slug}
                  className="p-4 sm:px-5 hover:bg-zinc-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border select-none ${
                          article.status === "published"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-zinc-100 text-zinc-600 border-zinc-200"
                        }`}
                      >
                        {article.status === "published" ? "Published" : "Draft"}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-50 text-zinc-600 border border-zinc-200 select-none">
                        {article.category}
                      </span>
                      <span className="text-xs font-mono text-zinc-400 truncate max-w-full">
                        /{article.slug}
                      </span>
                    </div>
                    <Link
                      href={href(`/articles/${article.slug}`)}
                      className="block font-semibold text-base text-zinc-900 hover:text-text-accent truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 rounded"
                    >
                      {article.plainTitle || article.slug}
                    </Link>
                    <p className="text-xs text-zinc-500">
                      Published{" "}
                      <span className="font-medium text-zinc-700">
                        {formatDate(article.publishedOn) || "—"}
                      </span>
                      {" · "}
                      Updated{" "}
                      <span className="font-medium text-zinc-700">
                        {formatDate(article.updatedOn) || "—"}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {article.status === "published" ? (
                      <a
                        href={`https://hirahmat.dev/articles/${article.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "text-zinc-600 hover:text-zinc-900",
                        })}
                      >
                        <span>Live</span>
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    ) : null}
                    <Link
                      href={href(`/articles/${article.slug}`)}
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
              ))}
            </ul>
          )}
        </div>
      </div>
    </StudioShell>
  );
}
