export type StudioEnv = Record<string, string | undefined>;

/** OAuth is identity-only: it must never request repository scopes. */
export const STUDIO_OAUTH_SCOPE = "read:user";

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
