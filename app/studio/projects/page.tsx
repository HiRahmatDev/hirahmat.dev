"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronsUpDown,
  ExternalLink,
  Plus,
  Rocket,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import type { Project } from "@/app/lib/content/types";
import {
  isStudioSnapshotDirty,
  serializeStudioSnapshot,
} from "@/app/lib/studio/dirty";
import { ConfirmAlertDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConflictBanner, DeployWarningBanner } from "../components/SaveNotices";
import { useStudio } from "../components/StudioContext";
import { StudioShell } from "../components/StudioShell";
import { useStudioDirtyGuard } from "../components/useStudioDirtyGuard";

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

const KIND_ITEMS: Record<Project["kind"], string> = {
  personal: "Personal (Open)",
  work: "Work (High-level Public)",
};

const STATUS_ITEMS: Record<Project["status"], string> = {
  live: "Live",
  active: "Active",
  maintenance: "Maintenance",
  archived: "Archived",
};

export default function StudioProjectsPage() {
  const {
    user,
    hasUndeployedChanges,
    isDeploying,
    markUndeployedChanges,
    markDeployTriggered,
  } = useStudio();
  const [projects, setProjects] = useState<Project[]>([]);
  const [baselineSnapshot, setBaselineSnapshot] = useState<string | null>(null);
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
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [mobileSwitcherOpen, setMobileSwitcherOpen] = useState(false);
  const [stackDraft, setStackDraft] = useState<{
    index: number;
    value: string;
  } | null>(null);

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
        const loaded = json.projects || [];
        setProjects(loaded);
        setBaselineSnapshot(serializeStudioSnapshot(loaded));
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

  const isDirty = useMemo(
    () => isStudioSnapshotDirty(baselineSnapshot, projects),
    [baselineSnapshot, projects],
  );

  const { clearDirtyNow } = useStudioDirtyGuard(isDirty);

  const activeProject = projects[selectedIndex] || null;
  const canSave = saving === null && !loading && isDirty;
  const canPublish =
    saving === null && !loading && !isDeploying && (isDirty || hasUndeployedChanges);

  function updateProject(patch: Partial<Project>) {
    setProjects((prev) =>
      prev.map((item, idx) =>
        idx === selectedIndex ? { ...item, ...patch } : item,
      ),
    );
  }

  function addProject() {
    const next = createEmptyProject(projects.length);
    setProjects((prev) => [...prev, next]);
    setSelectedIndex(projects.length);
    setMobileSwitcherOpen(false);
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

  function confirmRemoveProject() {
    if (!activeProject) return;
    setProjects((prev) => prev.filter((_, idx) => idx !== selectedIndex));
    setSelectedIndex((idx) => Math.max(0, idx - 1));
    setConfirmRemoveOpen(false);
    toast.success("Project removed (save to commit)");
  }

  async function handleSave(publish: boolean) {
    setConflict(false);
    setSaving(publish ? "publish" : "save");
    setError("");
    setFeedback(null);
    try {
      if (publish && !isDirty) {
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
          throw new Error(json.error || "Failed to trigger deploy");
        }
        markDeployTriggered(json.actionsUrl);
        setFeedback({
          message: json.deployed
            ? "Deploy produksi dipicu dari main."
            : "Perubahan siap di-deploy.",
          actionsUrl: json.actionsUrl,
        });
        toast.success(
          json.deployed
            ? "Production deploy triggered"
            : "Changes are ready to deploy",
        );
        return;
      }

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
      const savedProjects = json.projects || projects;
      setProjects(savedProjects);
      setStackDraft(null);
      setBaselineSnapshot(serializeStudioSnapshot(savedProjects));
      clearDirtyNow();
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
      if (json.deployError) {
        markUndeployedChanges();
        toast.warning("Projects saved, but deploy failed to trigger.");
      } else if (publish) {
        markDeployTriggered(json.actionsUrl);
        toast.success("Projects saved & published");
      } else {
        markUndeployedChanges();
        toast.success("Projects saved");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to save projects";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(null);
    }
  }

  function renderProjectList(onSelectAfter?: () => void) {
    return (
      <ul className="divide-y divide-zinc-100">
        {projects.map((p, idx) => (
          <li key={`${p.id}-${idx}`}>
            <button
              type="button"
              onClick={() => {
                setSelectedIndex(idx);
                onSelectAfter?.();
              }}
              className={`studio-pressable w-full text-left px-4 py-3 min-h-12 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-zinc-900 ${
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
    );
  }

  return (
    <StudioShell hasMobileActionBar>
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
                Projects
              </h1>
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
            <p className="text-sm text-zinc-600">
              Sunting daftar proyek terstruktur di{" "}
              <span className="font-mono text-xs">content/projects.json</span>{" "}
              (EN &amp; ID).
            </p>
          </div>
          <div className="hidden md:flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={!canSave}
              onClick={() => void handleSave(false)}
            >
              <Save className="size-4" aria-hidden="true" />
              <span>{saving === "save" ? "Saving…" : "Save"}</span>
            </Button>
            <Button
              variant="accent"
              disabled={!canPublish}
              onClick={() => void handleSave(true)}
            >
              <Rocket className="size-4" aria-hidden="true" />
              <span>
                {saving === "publish"
                  ? "Publishing…"
                  : isDirty
                    ? "Save & Publish"
                    : "Publish"}
              </span>
            </Button>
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

        <DeployWarningBanner error={feedback?.deployError} />

        {feedback ? (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2
                className="size-4 text-emerald-700 shrink-0"
                aria-hidden="true"
              />
              <span>{feedback.message}</span>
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
          <>
            {/* Mobile Project Switcher Bar (< lg) */}
            <div className="lg:hidden flex items-center gap-2 bg-white border border-zinc-200 rounded-2xl p-2.5">
              <button
                type="button"
                onClick={() => setMobileSwitcherOpen(true)}
                className="studio-pressable flex-1 min-w-0 min-h-11 px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-2 text-left cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-mono text-zinc-500">
                    {projects.length} Projects · #{selectedIndex + 1}
                  </p>
                  <p className="text-sm font-medium text-zinc-900 truncate">
                    {activeProject
                      ? activeProject.title.en || activeProject.id
                      : "Select project"}
                  </p>
                </div>
                <ChevronsUpDown
                  className="size-4 text-zinc-400 shrink-0"
                  aria-hidden="true"
                />
              </button>
              <Button variant="default" size="sm" onClick={addProject}>
                <Plus className="size-3.5" aria-hidden="true" />
                <span>Add</span>
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-5 items-start">
              {/* Desktop Sidebar (lg+) */}
              <aside className="hidden lg:block bg-white border border-zinc-200 rounded-2xl overflow-hidden">
                <div className="p-3 border-b border-zinc-200 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-600">
                    {projects.length} Projects
                  </span>
                  <Button variant="default" size="sm" onClick={addProject}>
                    <Plus className="size-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </Button>
                </div>
                <div className="max-h-[600px] overflow-y-auto overscroll-contain">
                  {renderProjectList()}
                </div>
              </aside>

              {activeProject ? (
                <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-100">
                    <div className="min-w-0">
                      <h2 className="font-semibold text-base text-zinc-900 truncate">
                        {activeProject.title.en || activeProject.id}
                      </h2>
                      <p className="text-xs font-mono text-zinc-400 truncate">
                        #{selectedIndex + 1} · {activeProject.id}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => moveProject(-1)}
                        disabled={selectedIndex === 0}
                        aria-label="Move up"
                      >
                        <ArrowUp className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => moveProject(1)}
                        disabled={selectedIndex === projects.length - 1}
                        aria-label="Move down"
                      >
                        <ArrowDown className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => setConfirmRemoveOpen(true)}
                        aria-label="Remove project"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="project-id">ID (slug)</Label>
                      <Input
                        id="project-id"
                        type="text"
                        value={activeProject.id}
                        onChange={(e) =>
                          updateProject({ id: e.target.value.toLowerCase() })
                        }
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-year">Year</Label>
                      <Input
                        id="project-year"
                        type="text"
                        value={activeProject.year}
                        onChange={(e) => updateProject({ year: e.target.value })}
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-kind">Kind</Label>
                      <Select
                        items={KIND_ITEMS}
                        value={activeProject.kind}
                        onValueChange={(value) => {
                          if (value === "personal" || value === "work") {
                            updateProject({ kind: value });
                          }
                        }}
                      >
                        <SelectTrigger id="project-kind" aria-label="Kind">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="personal">
                            Personal (Open)
                          </SelectItem>
                          <SelectItem value="work">
                            Work (High-level Public)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-status">Status</Label>
                      <Select
                        items={STATUS_ITEMS}
                        value={activeProject.status}
                        onValueChange={(value) => {
                          if (
                            value === "live" ||
                            value === "active" ||
                            value === "maintenance" ||
                            value === "archived"
                          ) {
                            updateProject({ status: value });
                          }
                        }}
                      >
                        <SelectTrigger id="project-status" aria-label="Status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="live">Live</SelectItem>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="maintenance">
                            Maintenance
                          </SelectItem>
                          <SelectItem value="archived">Archived</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="project-title-en">Title (EN)</Label>
                      <Input
                        id="project-title-en"
                        type="text"
                        value={activeProject.title.en}
                        onChange={(e) =>
                          updateProject({
                            title: {
                              ...activeProject.title,
                              en: e.target.value,
                            },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-title-id">Title (ID)</Label>
                      <Input
                        id="project-title-id"
                        type="text"
                        value={activeProject.title.id}
                        onChange={(e) =>
                          updateProject({
                            title: {
                              ...activeProject.title,
                              id: e.target.value,
                            },
                          })
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="project-role-en">Role (EN)</Label>
                      <Input
                        id="project-role-en"
                        type="text"
                        value={activeProject.role.en}
                        onChange={(e) =>
                          updateProject({
                            role: { ...activeProject.role, en: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-role-id">Role (ID)</Label>
                      <Input
                        id="project-role-id"
                        type="text"
                        value={activeProject.role.id}
                        onChange={(e) =>
                          updateProject({
                            role: { ...activeProject.role, id: e.target.value },
                          })
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="project-summary-en">Summary (EN)</Label>
                      <Textarea
                        id="project-summary-en"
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
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-summary-id">Summary (ID)</Label>
                      <Textarea
                        id="project-summary-id"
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
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="project-outcome-en">Outcome (EN)</Label>
                      <Textarea
                        id="project-outcome-en"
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
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-outcome-id">Outcome (ID)</Label>
                      <Textarea
                        id="project-outcome-id"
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
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1.5">
                      <Label htmlFor="project-stack">
                        Stack (comma-separated)
                      </Label>
                      <Input
                        id="project-stack"
                        type="text"
                        value={
                          stackDraft && stackDraft.index === selectedIndex
                            ? stackDraft.value
                            : activeProject.stack.join(", ")
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          setStackDraft({ index: selectedIndex, value: raw });
                          updateProject({
                            stack: raw
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          });
                        }}
                        onBlur={() => setStackDraft(null)}
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="project-cover">
                        Cover Image Path (optional)
                      </Label>
                      <Input
                        id="project-cover"
                        type="text"
                        value={activeProject.cover || ""}
                        onChange={(e) =>
                          updateProject({ cover: e.target.value || undefined })
                        }
                        placeholder="/images/..."
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="project-article-slug">
                        Article Slug (optional)
                      </Label>
                      <Input
                        id="project-article-slug"
                        type="text"
                        value={activeProject.articleSlug || ""}
                        onChange={(e) =>
                          updateProject({
                            articleSlug: e.target.value.trim() || undefined,
                          })
                        }
                        placeholder="slug-artikel"
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="project-live-url">
                        Live URL (optional)
                      </Label>
                      <Input
                        id="project-live-url"
                        type="text"
                        value={activeProject.liveUrl || ""}
                        onChange={(e) =>
                          updateProject({
                            liveUrl: e.target.value.trim() || undefined,
                          })
                        }
                        placeholder="/lab/... or https://..."
                        className="font-mono"
                      />
                    </div>

                    <div className="flex items-center justify-between sm:justify-start gap-3 pt-2 sm:pt-6">
                      <Switch
                        id="project-featured"
                        checked={activeProject.featured}
                        onCheckedChange={(checked) =>
                          updateProject({ featured: checked })
                        }
                      />
                      <Label
                        htmlFor="project-featured"
                        className="text-sm font-medium text-zinc-700 cursor-pointer"
                      >
                        Featured project
                      </Label>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-zinc-200 px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))]">
        <div className="flex items-center gap-2 max-w-xl mx-auto">
          <Button
            variant="outline"
            disabled={!canSave}
            onClick={() => void handleSave(false)}
            className="flex-1"
          >
            <Save className="size-4" aria-hidden="true" />
            <span>{saving === "save" ? "Saving…" : "Save"}</span>
          </Button>
          <Button
            variant="accent"
            disabled={!canPublish}
            onClick={() => void handleSave(true)}
            className="flex-1"
          >
            <Rocket className="size-4" aria-hidden="true" />
            <span>
              {saving === "publish"
                ? "Publishing…"
                : isDirty
                  ? "Save & Publish"
                  : "Publish"}
            </span>
          </Button>
        </div>
      </div>

      {/* Mobile Project Switcher Bottom Sheet (Base UI Drawer, 1:1 finger tracking) */}
      <Drawer
        open={mobileSwitcherOpen}
        swipeDirection="down"
        onOpenChange={setMobileSwitcherOpen}
      >
        <DrawerContent className="h-[75dvh]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 shrink-0">
            <DrawerTitle>{projects.length} Projects</DrawerTitle>
            <div className="flex items-center gap-2">
              <Button variant="default" size="sm" onClick={addProject}>
                <Plus className="size-3.5" aria-hidden="true" />
                <span>Add</span>
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileSwitcherOpen(false)}
                aria-label="Close project list"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          <div className="overflow-y-auto overscroll-contain flex-1 min-h-0">
            {renderProjectList(() => setMobileSwitcherOpen(false))}
          </div>
        </DrawerContent>
      </Drawer>

      <ConfirmAlertDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title="Remove project?"
        description={`Remove "${activeProject?.title.en || activeProject?.id || ""}" from the list? Save afterward to commit this change.`}
        cancelLabel="Cancel"
        confirmLabel="Remove"
        confirmVariant="destructive"
        onConfirm={confirmRemoveProject}
      />
    </StudioShell>
  );
}
