import { promises as fs } from "node:fs";
import path from "node:path";

import { getStudioGithubToken, isLocalFsMode } from "./config";
import { validateSafeRepoPath } from "./validation";

export { isLocalFsMode };

const GITHUB_API_BASE = "https://api.github.com";

export interface RepoTarget {
  owner: string;
  repo: string;
  branch: string;
}

export function getRepoTarget(
  env: Record<string, string | undefined> = process.env,
): RepoTarget {
  return {
    owner: env.STUDIO_GITHUB_OWNER?.trim() || "HiRahmatDev",
    repo: env.STUDIO_GITHUB_REPO?.trim() || "hirahmat.dev",
    branch: env.STUDIO_GITHUB_BRANCH?.trim() || "main",
  };
}

export class StudioHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "StudioHttpError";
    this.status = status;
  }
}

export const CONFLICT_MESSAGE =
  "Content was updated elsewhere. Reload to fetch the latest version.";
export const ARTICLE_EXISTS_MESSAGE =
  "An article with this slug already exists.";

/**
 * Maps a failed GitHub Contents PUT/DELETE to an error. Create conflicts
 * (422: file exists) and update SHA conflicts (409/422) become HTTP 409.
 */
export function mapGithubWriteFailure(
  status: number,
  detail: string,
  options: { create?: boolean; existsMessage?: string } = {},
): Error {
  if (options.create && (status === 422 || status === 409)) {
    return new StudioHttpError(
      409,
      options.existsMessage || "A file with this name already exists.",
    );
  }
  if (!options.create && (status === 409 || status === 422)) {
    return new StudioHttpError(409, CONFLICT_MESSAGE);
  }
  return new Error(`GitHub write failed (${status}): ${detail.slice(0, 300)}`);
}

function githubHeaders(): Record<string, string> {
  const token = getStudioGithubToken();
  if (!token) {
    throw new StudioHttpError(503, "Studio GitHub backend is not configured");
  }
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "hirahmat-dev-studio",
  };
}

export interface RepoFileResult {
  path: string;
  content: string;
  sha: string;
}

export async function readRepoTextFile(
  repoPath: string,
  allowedPrefix: string,
): Promise<RepoFileResult | null> {
  const pathCheck = validateSafeRepoPath(repoPath, allowedPrefix);
  if (!pathCheck.ok || !pathCheck.normalized) {
    throw new Error(pathCheck.error || "Invalid repository path");
  }

  if (isLocalFsMode()) {
    const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), pathCheck.normalized);
    try {
      const content = await fs.readFile(/*turbopackIgnore: true*/ absPath, "utf8");
      return { path: pathCheck.normalized, content, sha: "local" };
    } catch {
      return null;
    }
  }

  const { owner, repo, branch } = getRepoTarget();
  const encodedPath = pathCheck.normalized
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;

  const res = await fetch(url, {
    headers: githubHeaders(),
    cache: "no-store",
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub read failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    content?: string;
    encoding?: string;
    sha?: string;
    path?: string;
  };
  const decoded =
    json.encoding === "base64" && json.content
      ? Buffer.from(json.content.replace(/\n/g, ""), "base64").toString("utf8")
      : "";

  return {
    path: json.path || pathCheck.normalized,
    content: decoded,
    sha: json.sha || "",
  };
}

export async function readRepoBinaryFile(
  repoPath: string,
  allowedPrefix: string,
): Promise<Buffer | null> {
  const pathCheck = validateSafeRepoPath(repoPath, allowedPrefix);
  if (!pathCheck.ok || !pathCheck.normalized) {
    throw new Error(pathCheck.error || "Invalid repository path");
  }

  if (isLocalFsMode()) {
    const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), pathCheck.normalized);
    try {
      return await fs.readFile(/*turbopackIgnore: true*/ absPath);
    } catch {
      return null;
    }
  }

  const { owner, repo, branch } = getRepoTarget();
  const encodedPath = pathCheck.normalized
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;

  const res = await fetch(url, {
    headers: {
      ...githubHeaders(),
      Accept: "application/vnd.github.raw+json",
    },
    cache: "no-store",
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub read failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

export interface RepoDirEntry {
  name: string;
  path: string;
  sha: string;
  type: "file" | "dir";
}

export async function listRepoDirectory(
  dirPath: string,
  allowedPrefix: string,
): Promise<RepoDirEntry[]> {
  const pathCheck = validateSafeRepoPath(dirPath, allowedPrefix);
  if (!pathCheck.ok || !pathCheck.normalized) {
    throw new Error(pathCheck.error || "Invalid directory path");
  }

  if (isLocalFsMode()) {
    const absDir = path.join(/*turbopackIgnore: true*/ process.cwd(), pathCheck.normalized);
    try {
      const entries = await fs.readdir(/*turbopackIgnore: true*/ absDir, { withFileTypes: true });
      return entries.map((entry) => ({
        name: entry.name,
        path: `${pathCheck.normalized}/${entry.name}`,
        sha: "local",
        type: entry.isDirectory() ? "dir" : "file",
      }));
    } catch {
      return [];
    }
  }

  const { owner, repo, branch } = getRepoTarget();
  const encodedPath = pathCheck.normalized
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;

  const res = await fetch(url, {
    headers: githubHeaders(),
    cache: "no-store",
  });

  if (res.status === 404) return [];
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub list failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const json = await res.json();
  if (!Array.isArray(json)) return [];

  return json.map((item: { name: string; path: string; sha: string; type: string }) => ({
    name: item.name,
    path: item.path,
    sha: item.sha,
    type: item.type === "dir" ? "dir" : "file",
  }));
}

export interface WriteRepoFileResult {
  sha: string;
  commitSha: string;
  commitUrl: string;
}

export async function writeRepoFile(
  params: {
    repoPath: string;
    allowedPrefix: string;
    contentBuffer: Buffer;
    message: string;
    /** true = create a new file (never overwrites); false = update (requires sha). */
    create: boolean;
    sha?: string;
    existsMessage?: string;
  },
): Promise<WriteRepoFileResult> {
  const pathCheck = validateSafeRepoPath(params.repoPath, params.allowedPrefix);
  if (!pathCheck.ok || !pathCheck.normalized) {
    throw new Error(pathCheck.error || "Invalid repository path");
  }
  if (!params.create && !params.sha) {
    throw new StudioHttpError(
      400,
      "Missing sha. Reload to fetch the latest version before saving.",
    );
  }

  if (isLocalFsMode()) {
    const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), pathCheck.normalized);
    if (params.create) {
      const exists = await fs
        .access(/*turbopackIgnore: true*/ absPath)
        .then(() => true)
        .catch(() => false);
      if (exists) {
        throw new StudioHttpError(
          409,
          params.existsMessage || "A file with this name already exists.",
        );
      }
    }
    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(absPath), { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ absPath, params.contentBuffer);
    return {
      sha: "local",
      commitSha: "local",
      commitUrl: "",
    };
  }

  const { owner, repo, branch } = getRepoTarget();
  const encodedPath = pathCheck.normalized
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;

  const body: Record<string, string> = {
    message: params.message,
    content: params.contentBuffer.toString("base64"),
    branch,
  };
  if (!params.create && params.sha) {
    body.sha = params.sha;
  }

  const putRes = await fetch(url, {
    method: "PUT",
    headers: {
      ...githubHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!putRes.ok) {
    const text = await putRes.text().catch(() => "");
    throw mapGithubWriteFailure(putRes.status, text, {
      create: params.create,
      existsMessage: params.existsMessage,
    });
  }

  const putJson = (await putRes.json()) as {
    content?: { sha?: string };
    commit?: { sha?: string; html_url?: string };
  };

  return {
    sha: putJson.content?.sha || "",
    commitSha: putJson.commit?.sha || "",
    commitUrl: putJson.commit?.html_url || "",
  };
}

export async function deleteRepoFile(
  params: {
    repoPath: string;
    allowedPrefix: string;
    message: string;
    sha?: string;
  },
): Promise<{ commitUrl: string }> {
  const pathCheck = validateSafeRepoPath(params.repoPath, params.allowedPrefix);
  if (!pathCheck.ok || !pathCheck.normalized) {
    throw new Error(pathCheck.error || "Invalid repository path");
  }

  if (isLocalFsMode()) {
    const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), pathCheck.normalized);
    await fs.unlink(/*turbopackIgnore: true*/ absPath);
    return { commitUrl: "" };
  }

  const { owner, repo, branch } = getRepoTarget();
  const encodedPath = pathCheck.normalized
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;

  let sha = params.sha;
  if (!sha) {
    const existing = await readRepoTextFile(
      pathCheck.normalized,
      params.allowedPrefix,
    );
    if (!existing?.sha) {
      throw new Error("File not found");
    }
    sha = existing.sha;
  }

  const delRes = await fetch(url, {
    method: "DELETE",
    headers: {
      ...githubHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: params.message,
      sha,
      branch,
    }),
    cache: "no-store",
  });

  if (!delRes.ok) {
    const text = await delRes.text().catch(() => "");
    if (delRes.status === 409 || delRes.status === 422) {
      throw new StudioHttpError(409, CONFLICT_MESSAGE);
    }
    throw new Error(`GitHub delete failed (${delRes.status}): ${text.slice(0, 300)}`);
  }

  const delJson = (await delRes.json()) as {
    commit?: { html_url?: string };
  };
  return { commitUrl: delJson.commit?.html_url || "" };
}

/** Returns the first run created at/after the dispatch (5s clock-skew grace). */
export function pickRunAfterDispatch(
  runs: { html_url?: string; created_at?: string }[] | undefined,
  dispatchedAtMs: number,
): string | null {
  for (const run of runs ?? []) {
    const created = run.created_at ? Date.parse(run.created_at) : NaN;
    if (run.html_url && !Number.isNaN(created) && created >= dispatchedAtMs - 5000) {
      return run.html_url;
    }
  }
  return null;
}

export async function triggerProductionDeploy(
): Promise<{ actionsUrl: string; dispatched: boolean }> {
  const { owner, repo, branch } = getRepoTarget();
  const fallbackUrl = `https://github.com/${owner}/${repo}/actions/workflows/deploy-production.yml`;

  if (isLocalFsMode()) {
    return { actionsUrl: fallbackUrl, dispatched: false };
  }

  const dispatchUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/deploy-production.yml/dispatches`;
  const dispatchedAt = Date.now();
  const res = await fetch(dispatchUrl, {
    method: "POST",
    headers: {
      ...githubHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: branch }),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Workflow dispatch failed (${res.status}): ${text.slice(0, 300)}`,
    );
  }

  // Try to resolve the direct run link (brief best-effort lookup)
  let actionsUrl = fallbackUrl;
  try {
    const runsUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/deploy-production.yml/runs?event=workflow_dispatch&per_page=5`;
    const runsRes = await fetch(runsUrl, {
      headers: githubHeaders(),
      cache: "no-store",
    });
    if (runsRes.ok) {
      const runsJson = (await runsRes.json()) as {
        workflow_runs?: { html_url?: string; created_at?: string }[];
      };
      actionsUrl =
        pickRunAfterDispatch(runsJson.workflow_runs, dispatchedAt) ||
        fallbackUrl;
    }
  } catch {
    // Fall back to workflow page URL
  }

  return { actionsUrl, dispatched: true };
}

export interface StudioDeployStatus {
  hasUndeployedChanges: boolean;
  deploying: boolean;
  mainHeadSha: string | null;
  lastDeployedSha: string | null;
  latestRunUrl: string | null;
  source: "github" | "local-fs" | "unknown";
}

export interface DeployWorkflowRunSummary {
  head_sha?: string;
  head_branch?: string;
  status?: string;
  conclusion?: string | null;
  html_url?: string;
}

const ACTIVE_RUN_STATUSES = new Set([
  "queued",
  "in_progress",
  "waiting",
  "requested",
  "pending",
]);

/**
 * Computes whether `mainHeadSha` has changes not yet deployed to production
 * from recent `deploy-production.yml` workflow runs (covering both `main`
 * `workflow_dispatch` and `v*` tag releases).
 */
export function computeDeployStatus(
  mainHeadSha: string | null,
  runs: DeployWorkflowRunSummary[] | undefined,
  targetBranch = "main",
): StudioDeployStatus {
  if (!mainHeadSha) {
    return {
      hasUndeployedChanges: true,
      deploying: false,
      mainHeadSha: null,
      lastDeployedSha: null,
      latestRunUrl: null,
      source: "unknown",
    };
  }

  const eligible = (runs ?? []).filter((run) => {
    const b = run.head_branch || "";
    return b === targetBranch || b.startsWith("v");
  });

  const activeForHead = eligible.find(
    (run) =>
      run.head_sha === mainHeadSha &&
      ACTIVE_RUN_STATUSES.has(String(run.status || "")),
  );
  if (activeForHead) {
    return {
      hasUndeployedChanges: false,
      deploying: true,
      mainHeadSha,
      lastDeployedSha: null,
      latestRunUrl: activeForHead.html_url || null,
      source: "github",
    };
  }

  const lastSuccess = eligible.find(
    (run) => run.status === "completed" && run.conclusion === "success",
  );
  const lastDeployedSha = lastSuccess?.head_sha || null;

  return {
    hasUndeployedChanges: mainHeadSha !== lastDeployedSha,
    deploying: false,
    mainHeadSha,
    lastDeployedSha,
    latestRunUrl: lastSuccess?.html_url || eligible[0]?.html_url || null,
    source: "github",
  };
}

export async function getProductionDeployStatus(): Promise<StudioDeployStatus> {
  if (isLocalFsMode()) {
    return {
      hasUndeployedChanges: false,
      deploying: false,
      mainHeadSha: "local",
      lastDeployedSha: "local",
      latestRunUrl: null,
      source: "local-fs",
    };
  }

  const { owner, repo, branch } = getRepoTarget();
  const commitUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(branch)}`;
  const runsUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/deploy-production.yml/runs?per_page=10`;

  try {
    const [commitRes, runsRes] = await Promise.all([
      fetch(commitUrl, { headers: githubHeaders(), cache: "no-store" }),
      fetch(runsUrl, { headers: githubHeaders(), cache: "no-store" }),
    ]);

    if (!commitRes.ok || !runsRes.ok) {
      return computeDeployStatus(null, undefined, branch);
    }

    const commitJson = (await commitRes.json()) as { sha?: string };
    const runsJson = (await runsRes.json()) as {
      workflow_runs?: DeployWorkflowRunSummary[];
    };

    return computeDeployStatus(
      commitJson.sha || null,
      runsJson.workflow_runs,
      branch,
    );
  } catch {
    return computeDeployStatus(null, undefined, branch);
  }
}
