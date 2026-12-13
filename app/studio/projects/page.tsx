"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Plus,
  Rocket,
  Save,
  Trash2,
} from "lucide-react";

import type { Project } from "@/app/lib/content/types";
import { useStudio } from "../components/StudioContext";
import { ConflictBanner, DeployWarningBanner } from "../components/SaveNotices";
import { StudioShell } from "../components/StudioShell";

function createEmptyProject(index: number): Project {
  return {
    id: `project-${index + 1}`,
    kind: "personal",
    featured: false,
    status: "active",
    year: new Date().getFullYear().toString(),
    stack: ["Next.js", "TypeScript"],
    title: { en: "New Project", id: "Proyek Baru" },
    role: { en: "Creator & Developer", id: "Pembuat & Developer" },
    summary: { en: "", id: "" },
    outcome: { en: "", id: "" },
  };
}

export default function StudioProjectsPage() {
  const { user } = useStudio();
  const [projects, setProjects] = useState<Project[]>([]);
  const [sha, setSha] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<"save" | "publish" | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{
    message: string;
    commitUrl?: string;
    actionsUrl?: string;
    deployError?: string;
  } | null>(null);
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch("/api/studio/projects", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const json = (await res.json()) as {
          projects?: Project[];
          sha?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || "Failed to load projects");
        if (!active) return;
        setProjects(json.projects || []);
        setSha(json.sha || "");
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load projects",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const activeProject = projects[selectedIndex] || null;

  function updateProject(patch: Partial<Project>) {
    setProjects((prev) =>
      prev.map((item, idx) =>
        idx === selectedIndex ? { ...item, ...patch } : item,
      ),
    );
  }

  function moveProject(delta: number) {
    const nextIdx = selectedIndex + delta;
    if (nextIdx < 0 || nextIdx >= projects.length) return;
    setProjects((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(selectedIndex, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
    setSelectedIndex(nextIdx);
  }

  function removeProject() {
    if (!activeProject) return;
    if (!window.confirm(`Hapus proyek "${activeProject.title.en}"?`)) return;
    setProjects((prev) => prev.filter((_, idx) => idx !== selectedIndex));
    setSelectedIndex((idx) => Math.max(0, idx - 1));
  }

  async function handleSave(publish: boolean) {
    setConflict(false);
    setSaving(publish ? "publish" : "save");
    setError("");
    setFeedback(null);
    try {
      const res = await fetch("/api/studio/projects", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projects, sha, publish }),
      });
      const json = (await res.json()) as {
        projects?: Project[];
        sha?: string;
        commitUrl?: string;
        actionsUrl?: string;
        deployed?: boolean;
        deployError?: string;
        error?: string;
      };
      if (!res.ok) {
        if (res.status === 409) setConflict(true);
        throw new Error(json.error || "Failed to save projects");
      }
      setConflict(false);
      if (json.projects) setProjects(json.projects);
      if (json.sha) setSha(json.sha);
      setFeedback({
        message:
          publish && json.deployed
            ? "projects.json tersimpan & deploy produksi dipicu."
            : publish
              ? "projects.json tersimpan ke main."
              : "projects.json tersimpan ke main tanpa deploy.",
        commitUrl: json.commitUrl,
        actionsUrl: json.actionsUrl,
        deployError: json.deployError,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save projects");
    } finally {
      setSaving(null);
    }
  }

  return (
    <StudioShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              Projects
            </h1>
            <p className="text-sm text-zinc-600">
              Sunting daftar proyek terstruktur di{" "}
              <span className="font-mono text-xs">content/projects.json</span>{" "}
              (EN &amp; ID).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving !== null}
              onClick={() => void handleSave(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium text-zinc-800 bg-white hover:bg-zinc-100 border border-zinc-200 cursor-pointer disabled:opacity-50"
            >
              <Save className="size-4" />
              <span>{saving === "save" ? "Saving…" : "Save"}</span>
            </button>
            <button
              type="button"
              disabled={saving !== null}
              onClick={() => void handleSave(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-white bg-accent hover:bg-accent-hover cursor-pointer disabled:opacity-50"
            >
              <Rocket className="size-4" />
              <span>
                {saving === "publish" ? "Publishing…" : "Save & Publish"}
              </span>
            </button>
          </div>
        </div>

        {error && conflict ? <ConflictBanner message={error} /> : null}
        {error && !conflict ? (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <DeployWarningBanner error={feedback?.deployError} />

        {feedback ? (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-700" />
              {feedback.message}
            </span>
            <div className="flex items-center gap-3 text-xs font-medium">
              {feedback.commitUrl ? (
                <a
                  href={feedback.commitUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  View Commit <ExternalLink className="size-3" />
                </a>
              ) : null}
              {feedback.actionsUrl ? (
                <a
                  href={feedback.actionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white"
                >
                  Actions Run <ExternalLink className="size-3" />
                </a>
              ) : null}
            </div>
          </div>
        ) : null}

        {loading ? (
          <div className="py-16 text-center text-sm text-zinc-500">
            Loading projects…
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-5 items-start">
            <aside className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
              <div className="p-3 border-b border-zinc-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-600">
                  {projects.length} Projects
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = createEmptyProject(projects.length);
                    setProjects((prev) => [...prev, next]);
                    setSelectedIndex(projects.length);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <Plus className="size-3" />
                  <span>Add</span>
                </button>
              </div>
              <ul className="divide-y divide-zinc-100 max-h-[600px] overflow-y-auto">
                {projects.map((p, idx) => (
                  <li key={`${p.id}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      className={`w-full text-left px-4 py-3 cursor-pointer transition-colors ${
                        idx === selectedIndex
                          ? "bg-zinc-100 text-zinc-900"
                          : "hover:bg-zinc-50 text-zinc-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm truncate">
                          {p.title.en || p.id}
                        </span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-zinc-200/70 text-zinc-600 shrink-0">
                          {p.kind}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-zinc-400 truncate mt-0.5">
                        {p.id}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </aside>

            {activeProject ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-100">
                  <div>
                    <h2 className="font-semibold text-base text-zinc-900">
                      {activeProject.title.en || activeProject.id}
                    </h2>
                    <p className="text-xs font-mono text-zinc-400">
                      #{selectedIndex + 1} · {activeProject.id}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => moveProject(-1)}
                      disabled={selectedIndex === 0}
                      aria-label="Move up"
                      className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveProject(1)}
                      disabled={selectedIndex === projects.length - 1}
                      aria-label="Move down"
                      className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={removeProject}
                      aria-label="Remove project"
                      className="p-1.5 rounded-lg border border-zinc-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      ID (slug)
                    </label>
                    <input
                      type="text"
                      value={activeProject.id}
                      onChange={(e) =>
                        updateProject({ id: e.target.value.toLowerCase() })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Year
                    </label>
                    <input
                      type="text"
                      value={activeProject.year}
                      onChange={(e) => updateProject({ year: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Kind
                    </label>
                    <select
                      value={activeProject.kind}
                      onChange={(e) =>
                        updateProject({
                          kind: e.target.value as Project["kind"],
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm bg-white border border-zinc-200"
                    >
                      <option value="personal">Personal (Open)</option>
                      <option value="work">Work (High-level Public)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Status
                    </label>
                    <select
                      value={activeProject.status}
                      onChange={(e) =>
                        updateProject({
                          status: e.target.value as Project["status"],
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm bg-white border border-zinc-200"
                    >
                      <option value="live">Live</option>
                      <option value="active">Active</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Title (EN)
                    </label>
                    <input
                      type="text"
                      value={activeProject.title.en}
                      onChange={(e) =>
                        updateProject({
                          title: { ...activeProject.title, en: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Title (ID)
                    </label>
                    <input
                      type="text"
                      value={activeProject.title.id}
                      onChange={(e) =>
                        updateProject({
                          title: { ...activeProject.title, id: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Role (EN)
                    </label>
                    <input
                      type="text"
                      value={activeProject.role.en}
                      onChange={(e) =>
                        updateProject({
                          role: { ...activeProject.role, en: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Role (ID)
                    </label>
                    <input
                      type="text"
                      value={activeProject.role.id}
                      onChange={(e) =>
                        updateProject({
                          role: { ...activeProject.role, id: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Summary (EN)
                    </label>
                    <textarea
                      rows={3}
                      value={activeProject.summary.en}
                      onChange={(e) =>
                        updateProject({
                          summary: {
                            ...activeProject.summary,
                            en: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Summary (ID)
                    </label>
                    <textarea
                      rows={3}
                      value={activeProject.summary.id}
                      onChange={(e) =>
                        updateProject({
                          summary: {
                            ...activeProject.summary,
                            id: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Outcome (EN)
                    </label>
                    <textarea
                      rows={2}
                      value={activeProject.outcome.en}
                      onChange={(e) =>
                        updateProject({
                          outcome: {
                            ...activeProject.outcome,
                            en: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Outcome (ID)
                    </label>
                    <textarea
                      rows={2}
                      value={activeProject.outcome.id}
                      onChange={(e) =>
                        updateProject({
                          outcome: {
                            ...activeProject.outcome,
                            id: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Stack (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={activeProject.stack.join(", ")}
                      onChange={(e) =>
                        updateProject({
                          stack: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Cover Image Path (optional)
                    </label>
                    <input
                      type="text"
                      value={activeProject.cover || ""}
                      onChange={(e) =>
                        updateProject({ cover: e.target.value || undefined })
                      }
                      placeholder="/images/..."
                      className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Article Slug (optional)
                    </label>
                    <input
                      type="text"
                      value={activeProject.articleSlug || ""}
                      onChange={(e) =>
                        updateProject({
                          articleSlug: e.target.value.trim() || undefined,
                        })
                      }
                      placeholder="slug-artikel"
                      className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Live URL (optional)
                    </label>
                    <input
                      type="text"
                      value={activeProject.liveUrl || ""}
                      onChange={(e) =>
                        updateProject({
                          liveUrl: e.target.value.trim() || undefined,
                        })
                      }
                      placeholder="/lab/... or https://..."
                      className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-5">
                    <input
                      id="project-featured"
                      type="checkbox"
                      checked={activeProject.featured}
                      onChange={(e) =>
                        updateProject({ featured: e.target.checked })
                      }
                      className="size-4 accent-accent"
                    />
                    <label
                      htmlFor="project-featured"
                      className="text-sm text-zinc-700"
                    >
                      Featured project
                    </label>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </StudioShell>
  );
}
