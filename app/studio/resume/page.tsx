"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Code2,
  ExternalLink,
  FileText,
  Rocket,
  Save,
} from "lucide-react";
import { toast } from "sonner";

import type { ResumeData } from "@/app/lib/content/types";
import {
  isStudioSnapshotDirty,
  serializeStudioSnapshot,
} from "@/app/lib/studio/dirty";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConflictBanner, DeployWarningBanner } from "../components/SaveNotices";
import { useStudio } from "../components/StudioContext";
import { StudioShell } from "../components/StudioShell";
import { useStudioDirtyGuard } from "../components/useStudioDirtyGuard";

export default function StudioResumePage() {
  const {
    user,
    hasUndeployedChanges,
    isDeploying,
    markUndeployedChanges,
    markDeployTriggered,
  } = useStudio();
  const [resume, setResume] = useState<ResumeData | null>(null);
  const [baselineSnapshot, setBaselineSnapshot] = useState<string | null>(null);
  const [rawJson, setRawJson] = useState("");
  const [mode, setMode] = useState<"structured" | "json">("structured");
  const [sha, setSha] = useState("");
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
        const res = await fetch("/api/studio/resume", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const json = (await res.json()) as {
          resume?: ResumeData;
          sha?: string;
          error?: string;
        };
        if (!res.ok || !json.resume) {
          throw new Error(json.error || "Failed to load resume");
        }
        if (!active) return;
        setResume(json.resume);
        setRawJson(JSON.stringify(json.resume, null, 2));
        setBaselineSnapshot(serializeStudioSnapshot(json.resume));
        setSha(json.sha || "");
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load resume",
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

  const isDirty = useMemo(() => {
    if (baselineSnapshot === null) return false;
    if (mode === "json") {
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        return isStudioSnapshotDirty(baselineSnapshot, parsed);
      } catch {
        return true;
      }
    }
    return isStudioSnapshotDirty(baselineSnapshot, resume);
  }, [baselineSnapshot, mode, rawJson, resume]);

  const { clearDirtyNow } = useStudioDirtyGuard(isDirty);

  const canSave = saving === null && !loading && isDirty;
  const canPublish =
    saving === null && !loading && !isDeploying && (isDirty || hasUndeployedChanges);

  function switchMode(nextMode: "structured" | "json") {
    if (nextMode === mode) return;
    setError("");
    if (nextMode === "json" && resume) {
      setRawJson(JSON.stringify(resume, null, 2));
      setMode("json");
      return;
    }
    if (nextMode === "structured") {
      try {
        const parsed = JSON.parse(rawJson) as ResumeData;
        setResume(parsed);
        setMode("structured");
      } catch {
        const msg =
          "JSON belum valid. Perbaiki sintaks JSON sebelum berpindah tampilan.";
        setError(msg);
        toast.error(msg);
      }
    }
  }

  async function handleSave(publish: boolean) {
    setConflict(false);
    setError("");
    setFeedback(null);

    let payload: ResumeData | null = resume;
    if (mode === "json") {
      try {
        payload = JSON.parse(rawJson) as ResumeData;
      } catch {
        const msg = "Format JSON tidak valid.";
        setError(msg);
        toast.error(msg);
        return;
      }
    }

    if (!payload) return;

    const normalizedPayload: ResumeData =
      mode === "structured"
        ? {
            ...payload,
            capabilities: payload.capabilities.map((cap) => ({
              ...cap,
              items: cap.items.map((s) => s.trim()).filter(Boolean),
            })),
          }
        : payload;

    setSaving(publish ? "publish" : "save");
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

      const res = await fetch("/api/studio/resume", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume: normalizedPayload, sha, publish }),
      });
      const json = (await res.json()) as {
        resume?: ResumeData;
        sha?: string;
        commitUrl?: string;
        actionsUrl?: string;
        deployed?: boolean;
        deployError?: string;
        error?: string;
      };
      if (!res.ok) {
        if (res.status === 409) setConflict(true);
        throw new Error(json.error || "Failed to save resume");
      }
      setConflict(false);
      const savedResume = json.resume || payload;
      setResume(savedResume);
      setRawJson(JSON.stringify(savedResume, null, 2));
      setBaselineSnapshot(serializeStudioSnapshot(savedResume));
      clearDirtyNow();
      if (json.sha) setSha(json.sha);
      setFeedback({
        message:
          publish && json.deployed
            ? "resume.json tersimpan & deploy produksi dipicu."
            : publish
              ? "resume.json tersimpan ke main."
              : "resume.json tersimpan ke main tanpa deploy.",
        commitUrl: json.commitUrl,
        actionsUrl: json.actionsUrl,
        deployError: json.deployError,
      });
      if (json.deployError) {
        markUndeployedChanges();
        toast.warning("Resume saved, but deploy failed to trigger.");
      } else if (publish) {
        markDeployTriggered(json.actionsUrl);
        toast.success("Resume saved & published");
      } else {
        markUndeployedChanges();
        toast.success("Resume saved");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to save resume";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(null);
    }
  }

  return (
    <StudioShell hasMobileActionBar>
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
                Resume / CV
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
              Sunting profil CV dwibahasa (EN &amp; ID) di{" "}
              <span className="font-mono text-xs">content/resume.json</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              value={mode}
              onValueChange={(value) => {
                if (value === "structured" || value === "json") {
                  switchMode(value);
                }
              }}
            >
              <TabsList>
                <TabsTrigger value="structured">
                  <FileText className="size-3.5" aria-hidden="true" />
                  <span>Form</span>
                </TabsTrigger>
                <TabsTrigger value="json">
                  <Code2 className="size-3.5" aria-hidden="true" />
                  <span>JSON</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="hidden md:flex items-center gap-2">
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

        {loading || !resume ? (
          <div className="py-16 text-center text-sm text-zinc-500">
            Loading resume…
          </div>
        ) : mode === "json" ? (
          <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
            <Textarea
              id="resume-raw-json"
              aria-label="Resume JSON"
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              spellCheck={false}
              className="min-h-[540px] sm:min-h-[620px] p-4 sm:p-5 font-mono rounded-none border-0 focus-visible:outline-none focus-visible:ring-0"
            />
          </div>
        ) : (
          <div className="space-y-5">
            <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900">Profile</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="resume-name">Full Name</Label>
                  <Input
                    id="resume-name"
                    type="text"
                    value={resume.name}
                    onChange={(e) =>
                      setResume({ ...resume, name: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resume-handle">Handle</Label>
                  <Input
                    id="resume-handle"
                    type="text"
                    value={resume.handle}
                    onChange={(e) =>
                      setResume({ ...resume, handle: e.target.value })
                    }
                    className="font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resume-headline-en">Headline (EN)</Label>
                  <Input
                    id="resume-headline-en"
                    type="text"
                    value={resume.headline.en}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        headline: { ...resume.headline, en: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resume-headline-id">Headline (ID)</Label>
                  <Input
                    id="resume-headline-id"
                    type="text"
                    value={resume.headline.id}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        headline: { ...resume.headline, id: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resume-location-en">Location (EN)</Label>
                  <Input
                    id="resume-location-en"
                    type="text"
                    value={resume.location.en}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        location: { ...resume.location, en: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resume-location-id">Location (ID)</Label>
                  <Input
                    id="resume-location-id"
                    type="text"
                    value={resume.location.id}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        location: { ...resume.location, id: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resume-summary-en">Summary (EN)</Label>
                  <Textarea
                    id="resume-summary-en"
                    rows={3}
                    value={resume.summary.en}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        summary: { ...resume.summary, en: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resume-summary-id">Summary (ID)</Label>
                  <Textarea
                    id="resume-summary-id"
                    rows={3}
                    value={resume.summary.id}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        summary: { ...resume.summary, id: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
            </section>

            <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900">
                  Experience ({resume.experience.length})
                </h2>
                <span className="text-xs text-zinc-400">
                  Switch to JSON tab for bulk structural edits
                </span>
              </div>
              <div className="space-y-4">
                {resume.experience.map((exp, idx) => (
                  <div
                    key={`${exp.company}-${idx}`}
                    className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label
                          htmlFor={`exp-${idx}-company`}
                          className="text-[11px] text-zinc-500"
                        >
                          Company
                        </Label>
                        <Input
                          id={`exp-${idx}-company`}
                          type="text"
                          value={exp.company}
                          onChange={(e) => {
                            const next = [...resume.experience];
                            next[idx] = { ...exp, company: e.target.value };
                            setResume({ ...resume, experience: next });
                          }}
                          placeholder="Company"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor={`exp-${idx}-role-en`}
                          className="text-[11px] text-zinc-500"
                        >
                          Role (EN)
                        </Label>
                        <Input
                          id={`exp-${idx}-role-en`}
                          type="text"
                          value={exp.role.en}
                          onChange={(e) => {
                            const next = [...resume.experience];
                            next[idx] = {
                              ...exp,
                              role: { ...exp.role, en: e.target.value },
                            };
                            setResume({ ...resume, experience: next });
                          }}
                          placeholder="Role (EN)"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor={`exp-${idx}-period-en`}
                          className="text-[11px] text-zinc-500"
                        >
                          Period (EN)
                        </Label>
                        <Input
                          id={`exp-${idx}-period-en`}
                          type="text"
                          value={exp.period.en}
                          onChange={(e) => {
                            const next = [...resume.experience];
                            next[idx] = {
                              ...exp,
                              period: { ...exp.period, en: e.target.value },
                            };
                            setResume({ ...resume, experience: next });
                          }}
                          placeholder="Period (EN)"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label
                          htmlFor={`exp-${idx}-highlights-en`}
                          className="text-[11px] text-zinc-500"
                        >
                          Highlights EN (one per line)
                        </Label>
                        <Textarea
                          id={`exp-${idx}-highlights-en`}
                          rows={4}
                          value={exp.highlights.en.join("\n")}
                          onChange={(e) => {
                            const next = [...resume.experience];
                            next[idx] = {
                              ...exp,
                              highlights: {
                                ...exp.highlights,
                                en: e.target.value.split("\n"),
                              },
                            };
                            setResume({ ...resume, experience: next });
                          }}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor={`exp-${idx}-highlights-id`}
                          className="text-[11px] text-zinc-500"
                        >
                          Highlights ID (one per line)
                        </Label>
                        <Textarea
                          id={`exp-${idx}-highlights-id`}
                          rows={4}
                          value={exp.highlights.id.join("\n")}
                          onChange={(e) => {
                            const next = [...resume.experience];
                            next[idx] = {
                              ...exp,
                              highlights: {
                                ...exp.highlights,
                                id: e.target.value.split("\n"),
                              },
                            };
                            setResume({ ...resume, experience: next });
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-900">
                Capabilities &amp; Selected Systems
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {resume.capabilities.map((cap, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2"
                  >
                    <Label
                      htmlFor={`cap-${idx}`}
                      className="text-xs font-semibold text-zinc-800"
                    >
                      {cap.group.en}
                    </Label>
                    <Textarea
                      id={`cap-${idx}`}
                      rows={5}
                      value={cap.items.join("\n")}
                      onChange={(e) => {
                        const next = [...resume.capabilities];
                        next[idx] = {
                          ...cap,
                          items: e.target.value.split("\n"),
                        };
                        setResume({ ...resume, capabilities: next });
                      }}
                      onBlur={() => {
                        const next = [...resume.capabilities];
                        next[idx] = {
                          ...cap,
                          items: cap.items
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setResume({ ...resume, capabilities: next });
                      }}
                      className="font-mono"
                    />
                  </div>
                ))}
              </div>
            </section>
          </div>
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
    </StudioShell>
  );
}
