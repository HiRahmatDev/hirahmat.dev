import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "studio_session";
export const OAUTH_STATE_COOKIE_NAME = "studio_oauth_state";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const OAUTH_STATE_TTL_SECONDS = 10 * 60; // 10 minutes

const SESSION_AAD = Buffer.from("hirahmat-studio-session-v1", "utf8");
const SESSION_VERSION = "v1";

export interface StudioSessionPayload {
  githubId: number;
  login: string;
  name?: string;
  avatarUrl?: string;
  iat: number;
  exp: number;
}

export interface StudioPublicUser {
  githubId: number;
  login: string;
  name?: string;
  avatarUrl?: string;
}

export interface StudioAuthConfig {
  sessionSecret: string;
  allowedGithubId: number;
  allowedGithubLogin: string;
}

export function getStudioAuthConfig(
  env: Record<string, string | undefined> = process.env,
): StudioAuthConfig | null {
  const sessionSecret = env.STUDIO_SESSION_SECRET?.trim() || "";
  if (sessionSecret.length < 32) {
    return null;
  }

  const rawId = env.STUDIO_ALLOWED_GITHUB_ID?.trim() || "";
  if (!/^\d+$/.test(rawId)) {
    return null;
  }
  const allowedGithubId = Number(rawId);
  if (!Number.isSafeInteger(allowedGithubId) || allowedGithubId <= 0) {
    return null;
  }

  const allowedGithubLogin = (
    env.STUDIO_ALLOWED_GITHUB_LOGIN?.trim() || "hirahmatdev"
  ).toLowerCase();

  if (!allowedGithubLogin) {
    return null;
  }

  return {
    sessionSecret,
    allowedGithubId,
    allowedGithubLogin,
  };
}

export function isAllowlistedGithubUser(
  user: { id: number; login: string },
  config: StudioAuthConfig | null,
): boolean {
  if (!config) return false;
  if (!Number.isSafeInteger(user.id) || user.id <= 0) return false;
  if (typeof user.login !== "string" || !user.login.trim()) return false;
  return (
    user.id === config.allowedGithubId &&
    user.login.trim().toLowerCase() === config.allowedGithubLogin
  );
}

function deriveKey(secret: string): Buffer {
  return crypto.createHash("sha256").update(secret, "utf8").digest();
}

export function encryptSessionToken(
  payload: StudioSessionPayload,
  secret: string,
): string {
  if (secret.length < 32) {
    throw new Error("STUDIO_SESSION_SECRET must be at least 32 characters");
  }
  const key = deriveKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(SESSION_AAD);

  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    SESSION_VERSION,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptSessionToken(
  token: string,
  config: StudioAuthConfig | null,
  nowMs = Date.now(),
): StudioSessionPayload | null {
  if (!config || !token) return null;

  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== SESSION_VERSION) {
    return null;
  }

  try {
    const iv = Buffer.from(parts[1], "base64url");
    const authTag = Buffer.from(parts[2], "base64url");
    const ciphertext = Buffer.from(parts[3], "base64url");

    if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
      return null;
    }

    const key = deriveKey(config.sessionSecret);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(SESSION_AAD);
    decipher.setAuthTag(authTag);

    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");

    const parsed = JSON.parse(plaintext) as Partial<StudioSessionPayload>;
    if (
      typeof parsed.githubId !== "number" ||
      typeof parsed.login !== "string" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.iat !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= nowMs) {
      return null;
    }

    if (
      !isAllowlistedGithubUser(
        { id: parsed.githubId, login: parsed.login },
        config,
      )
    ) {
      return null;
    }

    // Rebuild from validated fields so legacy/extra claims (e.g. a token) are dropped.
    const clean: StudioSessionPayload = {
      githubId: parsed.githubId,
      login: parsed.login,
      iat: parsed.iat,
      exp: parsed.exp,
    };
    if (typeof parsed.name === "string") clean.name = parsed.name;
    if (typeof parsed.avatarUrl === "string") clean.avatarUrl = parsed.avatarUrl;
    return clean;
  } catch {
    return null;
  }
}

export function generateOAuthState(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function verifyOAuthState(
  expectedState: string | undefined | null,
  receivedState: string | undefined | null,
): boolean {
  if (!expectedState || !receivedState) return false;
  const expectedBuf = Buffer.from(expectedState, "utf8");
  const receivedBuf = Buffer.from(receivedState, "utf8");
  if (expectedBuf.length !== receivedBuf.length || expectedBuf.length < 32) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function toPublicUser(session: StudioSessionPayload): StudioPublicUser {
  return {
    githubId: session.githubId,
    login: session.login,
    name: session.name,
    avatarUrl: session.avatarUrl,
  };
}

export function shouldUseSecureCookie(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.NODE_ENV === "production";
}
