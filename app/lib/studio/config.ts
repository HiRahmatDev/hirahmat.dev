import path from "node:path";

export type StudioEnv = Record<string, string | undefined>;

/** OAuth is identity-only: it must never request repository scopes. */
export const STUDIO_OAUTH_SCOPE = "read:user";

const GITHUB_SLUG_RE = /^[A-Za-z0-9._-]+$/;

export interface ParsedGithubRepo {
  owner: string;
  repo: string;
}

export interface NgopiRepoTarget extends ParsedGithubRepo {
  branch: string;
}

export function isLocalFsMode(env: StudioEnv = process.env): boolean {
  return env.NODE_ENV !== "production" && env.STUDIO_LOCAL_FS === "true";
}

/**
 * Server-only Fine-Grained PAT scoped to the content repo
 * (Contents: read/write, Actions: read/write). Never sent to the client.
 */
export function getStudioGithubToken(env: StudioEnv = process.env): string | null {
  const token = env.STUDIO_GITHUB_TOKEN?.trim();
  return token ? token : null;
}

/** GitHub backend mode needs STUDIO_GITHUB_TOKEN; local-fs mode does not. */
export function isStudioBackendConfigured(env: StudioEnv = process.env): boolean {
  return isLocalFsMode(env) || getStudioGithubToken(env) !== null;
}

/**
 * Safely parses `"owner/repo"` (e.g. `"HiRahmatDev/hirahmat-notes"`) into
 * `{ owner, repo }`, rejecting malformed specs or traversal segments.
 */
export function parseGithubRepoSpec(
  raw: string | null | undefined,
): ParsedGithubRepo | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const parts = trimmed.split("/");
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (
    !owner ||
    !repo ||
    owner === "." ||
    owner === ".." ||
    repo === "." ||
    repo === ".." ||
    !GITHUB_SLUG_RE.test(owner) ||
    !GITHUB_SLUG_RE.test(repo)
  ) {
    return null;
  }
  return { owner, repo };
}

/**
 * Optional local filesystem root for private Ngopi storage containing
 * `content/notes/` and `content/notes-media/`. Ignored in production.
 */
export function getNgopiLocalDir(env: StudioEnv = process.env): string | null {
  if (env.NODE_ENV === "production") return null;
  const raw = env.NGOPI_LOCAL_DIR?.trim();
  if (!raw) return null;
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), raw);
}

/**
 * Resolves the private GitHub repository target for `ngopi.hirahmat.dev`
 * from `NGOPI_GITHUB_REPO` ("owner/repo") and optional `NGOPI_GITHUB_BRANCH`.
 */
export function getNgopiRepoTarget(
  env: StudioEnv = process.env,
): NgopiRepoTarget | null {
  const parsed = parseGithubRepoSpec(env.NGOPI_GITHUB_REPO);
  if (!parsed) return null;
  return {
    ...parsed,
    branch: env.NGOPI_GITHUB_BRANCH?.trim() || "main",
  };
}

/**
 * Server-only Fine-Grained PAT for the private Ngopi notes repository.
 * Falls back to `STUDIO_GITHUB_TOKEN` when `NGOPI_GITHUB_TOKEN` is unset.
 */
export function getNgopiGithubToken(env: StudioEnv = process.env): string | null {
  const dedicated = env.NGOPI_GITHUB_TOKEN?.trim();
  if (dedicated) return dedicated;
  return getStudioGithubToken(env);
}

/** True when Ngopi storage has either a non-prod local directory or GitHub repo+token. */
export function isNgopiBackendConfigured(env: StudioEnv = process.env): boolean {
  if (getNgopiLocalDir(env) !== null || isLocalFsMode(env)) return true;
  return getNgopiRepoTarget(env) !== null && getNgopiGithubToken(env) !== null;
}
