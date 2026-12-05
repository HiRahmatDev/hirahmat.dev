import { promises as fs } from "node:fs";
import path from "node:path";

import { validateSafeRepoPath } from "./validation";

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

export function isLocalFsMode(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.NODE_ENV !== "production" && env.STUDIO_LOCAL_FS === "true";
}

function githubHeaders(token: string): Record<string, string> {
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
  token: string,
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
    headers: githubHeaders(token),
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

export interface RepoDirEntry {
  name: string;
  path: string;
  sha: string;
  type: "file" | "dir";
}

export async function listRepoDirectory(
  token: string,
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
    headers: githubHeaders(token),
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
  token: string,
  params: {
    repoPath: string;
    allowedPrefix: string;
    contentBuffer: Buffer;
    message: string;
    sha?: string;
  },
): Promise<WriteRepoFileResult> {
  const pathCheck = validateSafeRepoPath(params.repoPath, params.allowedPrefix);
  if (!pathCheck.ok || !pathCheck.normalized) {
    throw new Error(pathCheck.error || "Invalid repository path");
  }

  if (isLocalFsMode()) {
    const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), pathCheck.normalized);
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

  let sha = params.sha;
  if (!sha) {
    const existingRes = await fetch(
      `${url}?ref=${encodeURIComponent(branch)}`,
      { headers: githubHeaders(token), cache: "no-store" },
    );
    if (existingRes.ok) {
      const existingJson = (await existingRes.json()) as { sha?: string };
      sha = existingJson.sha;
    }
  }

  const body: Record<string, string> = {
    message: params.message,
    content: params.contentBuffer.toString("base64"),
    branch,
  };
  if (sha) {
    body.sha = sha;
  }

  const putRes = await fetch(url, {
    method: "PUT",
    headers: {
      ...githubHeaders(token),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!putRes.ok) {
    const text = await putRes.text().catch(() => "");
    throw new Error(`GitHub write failed (${putRes.status}): ${text.slice(0, 300)}`);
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
  token: string,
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
      token,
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
      ...githubHeaders(token),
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
    throw new Error(`GitHub delete failed (${delRes.status}): ${text.slice(0, 300)}`);
  }

  const delJson = (await delRes.json()) as {
    commit?: { html_url?: string };
  };
  return { commitUrl: delJson.commit?.html_url || "" };
}

export async function triggerProductionDeploy(
  token: string,
): Promise<{ actionsUrl: string; dispatched: boolean }> {
  const { owner, repo, branch } = getRepoTarget();
  const fallbackUrl = `https://github.com/${owner}/${repo}/actions/workflows/deploy-production.yml`;

  if (isLocalFsMode()) {
    return { actionsUrl: fallbackUrl, dispatched: false };
  }

  const dispatchUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/deploy-production.yml/dispatches`;
  const res = await fetch(dispatchUrl, {
    method: "POST",
    headers: {
      ...githubHeaders(token),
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
    const runsUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/deploy-production.yml/runs?event=workflow_dispatch&per_page=1`;
    const runsRes = await fetch(runsUrl, {
      headers: githubHeaders(token),
      cache: "no-store",
    });
    if (runsRes.ok) {
      const runsJson = (await runsRes.json()) as {
        workflow_runs?: { html_url?: string; created_at?: string }[];
      };
      const latest = runsJson.workflow_runs?.[0];
      if (latest?.html_url) {
        actionsUrl = latest.html_url;
      }
    }
  } catch {
    // Fall back to workflow page URL
  }

  return { actionsUrl, dispatched: true };
}
