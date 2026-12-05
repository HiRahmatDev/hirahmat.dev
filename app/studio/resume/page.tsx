"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Code2, ExternalLink, FileText, Rocket, Save } from "lucide-react";

import type { ResumeData } from "@/app/lib/content/types";
import { useStudio } from "../components/StudioContext";
import { ConflictBanner, DeployWarningBanner } from "../components/SaveNotices";
import { StudioShell } from "../components/StudioShell";

export default function StudioResumePage() {
  const { user } = useStudio();
  const [resume, setResume] = useState<ResumeData | null>(null);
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
        setSha(json.sha || "");
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load resume");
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

  function switchMode(nextMode: "structured" | "json") {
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
        setError("JSON belum valid. Perbaiki sintaks JSON sebelum berpindah tampilan.");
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
        setError("Format JSON tidak valid.");
        return;
      }
    }

    if (!payload) return;

    setSaving(publish ? "publish" : "save");
    try {
      const res = await fetch("/api/studio/resume", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume: payload, sha, publish }),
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
      if (json.resume) {
        setResume(json.resume);
        setRawJson(JSON.stringify(json.resume, null, 2));
      }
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save resume");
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
              Resume / CV
            </h1>
            <p className="text-sm text-zinc-600">
              Sunting profil CV dwibahasa (EN &amp; ID) di{" "}
              <span className="font-mono text-xs">content/resume.json</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-zinc-200/70">
              <button
                type="button"
                onClick={() => switchMode("structured")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  mode === "structured"
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-600"
                }`}
              >
                <FileText className="size-3.5" />
                <span>Form</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode("json")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  mode === "json"
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-600"
                }`}
              >
                <Code2 className="size-3.5" />
                <span>JSON</span>
              </button>
            </div>

            <button
              type="button"
              disabled={saving !== null || loading}
              onClick={() => void handleSave(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium text-zinc-800 bg-white hover:bg-zinc-100 border border-zinc-200 cursor-pointer disabled:opacity-50"
            >
              <Save className="size-4" />
              <span>{saving === "save" ? "Saving…" : "Save"}</span>
            </button>
            <button
              type="button"
              disabled={saving !== null || loading}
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

        {loading || !resume ? (
          <div className="py-16 text-center text-sm text-zinc-500">
            Loading resume…
          </div>
        ) : mode === "json" ? (
          <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
            <textarea
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              spellCheck={false}
              className="w-full min-h-[620px] p-5 text-xs sm:text-sm font-mono leading-relaxed text-zinc-900 focus:outline-none"
            />
          </div>
        ) : (
          <div className="space-y-5">
            <section className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900">Profile</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={resume.name}
                    onChange={(e) =>
                      setResume({ ...resume, name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Handle
                  </label>
                  <input
                    type="text"
                    value={resume.handle}
                    onChange={(e) =>
                      setResume({ ...resume, handle: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-zinc-200"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Headline (EN)
                  </label>
                  <input
                    type="text"
                    value={resume.headline.en}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        headline: { ...resume.headline, en: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Headline (ID)
                  </label>
                  <input
                    type="text"
                    value={resume.headline.id}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        headline: { ...resume.headline, id: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Location (EN)
                  </label>
                  <input
                    type="text"
                    value={resume.location.en}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        location: { ...resume.location, en: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Location (ID)
                  </label>
                  <input
                    type="text"
                    value={resume.location.id}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        location: { ...resume.location, id: e.target.value },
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
                    value={resume.summary.en}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        summary: { ...resume.summary, en: e.target.value },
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
                    value={resume.summary.id}
                    onChange={(e) =>
                      setResume({
                        ...resume,
                        summary: { ...resume.summary, id: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm border border-zinc-200"
                  />
                </div>
              </div>
            </section>

            <section className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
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
                      <input
                        type="text"
                        value={exp.company}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, company: e.target.value };
                          setResume({ ...resume, experience: next });
                        }}
                        placeholder="Company"
                        className="px-3 py-1.5 rounded-lg text-sm bg-white border border-zinc-200"
                      />
                      <input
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
                        className="px-3 py-1.5 rounded-lg text-sm bg-white border border-zinc-200"
                      />
                      <input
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
                        className="px-3 py-1.5 rounded-lg text-sm bg-white border border-zinc-200"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-zinc-500">
                          Highlights EN (one per line)
                        </label>
                        <textarea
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
                          className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-zinc-200"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-zinc-500">
                          Highlights ID (one per line)
                        </label>
                        <textarea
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
                          className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-zinc-200"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-900">
                Capabilities &amp; Selected Systems
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {resume.capabilities.map((cap, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2"
                  >
                    <p className="text-xs font-semibold text-zinc-800">
                      {cap.group.en}
                    </p>
                    <textarea
                      rows={5}
                      value={cap.items.join("\n")}
                      onChange={(e) => {
                        const next = [...resume.capabilities];
                        next[idx] = {
                          ...cap,
                          items: e.target.value
                            .split("\n")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setResume({ ...resume, capabilities: next });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white border border-zinc-200"
                    />
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </StudioShell>
  );
}
