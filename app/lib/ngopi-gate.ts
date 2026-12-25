import crypto from "node:crypto";

import { isValidSlug } from "@/app/lib/content/frontmatter";

export const NGOPI_COOKIE_NAME = "ngopi_gate";
export const NGOPI_HANDOFF_TTL_SECONDS = 5 * 60; // 5 minutes
export const NGOPI_COOKIE_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

const TOKEN_VERSION = "v1";
const SUBKEY_DOMAIN = "ngopi-gate-v1";
const DEV_FALLBACK_SECRET = "hirahmat-ngopi-dev-fallback-secret-v1";
const MAX_SCOPED_SLUGS = 50;
export const NGOPI_MAX_COOKIE_BYTES = 3500;

export type NgopiEnv = Record<string, string | undefined>;

export type NgopiGateCookiePayload =
  | { scope: "all"; exp: number }
  | { scope: "slugs"; slugs: string[]; exp: number };

/**
 * Resolves the 32-byte HMAC signing key for the ngopi gate:
 * 1. Dedicated `NGOPI_GATE_SECRET` (hashed with domain separator)
 * 2. Domain-separated subkey derived from `STUDIO_SESSION_SECRET` with `"ngopi-gate-v1"`
 * 3. Deterministic dev fallback ONLY when `NODE_ENV !== "production"`
 * In production without either secret, returns `null` (fail-closed -> 404).
 */
export function getNgopiGateKey(env: NgopiEnv = process.env): Buffer | null {
  const dedicated = env.NGOPI_GATE_SECRET?.trim();
  if (dedicated) {
    return crypto
      .createHmac("sha256", Buffer.from(dedicated, "utf8"))
      .update(SUBKEY_DOMAIN, "utf8")
      .digest();
  }

  const studioSecret = env.STUDIO_SESSION_SECRET?.trim();
  if (studioSecret) {
    return crypto
      .createHmac("sha256", Buffer.from(studioSecret, "utf8"))
      .update(SUBKEY_DOMAIN, "utf8")
      .digest();
  }

  if (env.NODE_ENV !== "production") {
    return crypto
      .createHmac("sha256", Buffer.from(DEV_FALLBACK_SECRET, "utf8"))
      .update(SUBKEY_DOMAIN, "utf8")
      .digest();
  }

  return null;
}

function signBase64Url(key: Buffer, message: string): string {
  return crypto
    .createHmac("sha256", key)
    .update(message, "utf8")
    .digest("base64url");
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Creates a short-lived signed handoff token (`?t=`) for the Easter-Egg unlock redirect.
 */
export function createHandoffToken(
  env: NgopiEnv = process.env,
  nowMs = Date.now(),
): string | null {
  const key = getNgopiGateKey(env);
  if (!key) return null;

  const expSec = Math.floor(nowMs / 1000) + NGOPI_HANDOFF_TTL_SECONDS;
  const nonce = crypto.randomBytes(12).toString("base64url");
  const payload = `${TOKEN_VERSION}.h.${expSec}.${nonce}`;
  const sig = signBase64Url(key, `handoff:${payload}`);
  return `${payload}.${sig}`;
}

export function verifyHandoffToken(
  token: string | null | undefined,
  env: NgopiEnv = process.env,
  nowMs = Date.now(),
): boolean {
  if (!token || typeof token !== "string") return false;
  const key = getNgopiGateKey(env);
  if (!key) return false;

  const parts = token.split(".");
  if (parts.length !== 5) return false;
  const [ver, kind, expRaw, nonce, sig] = parts;
  if (ver !== TOKEN_VERSION || kind !== "h" || !nonce || !sig) return false;
  if (!/^\d+$/.test(expRaw)) return false;

  const expSec = Number(expRaw);
  if (!Number.isSafeInteger(expSec) || expSec <= Math.floor(nowMs / 1000)) {
    return false;
  }

  const payload = `${ver}.${kind}.${expRaw}.${nonce}`;
  const expected = signBase64Url(key, `handoff:${payload}`);
  return timingSafeStringEqual(sig, expected);
}

/**
 * Creates a deterministic, slug-bound invite token (`?k=`) for sharing a single note.
 */
export function createInviteToken(
  slug: string,
  env: NgopiEnv = process.env,
): string | null {
  if (!isValidSlug(slug)) return null;
  const key = getNgopiGateKey(env);
  if (!key) return null;

  return signBase64Url(key, `ngopi-invite-v1:${slug}`);
}

export function verifyInviteToken(
  token: string | null | undefined,
  slug: string,
  env: NgopiEnv = process.env,
): boolean {
  if (!token || typeof token !== "string" || !isValidSlug(slug)) return false;
  const expected = createInviteToken(slug, env);
  if (!expected) return false;
  return timingSafeStringEqual(token.trim(), expected);
}

/**
 * Creates a signed HttpOnly gate cookie granting either full access (`"all"`)
 * or read access scoped strictly to specific invited slugs (`slugs`).
 */
export function createGateCookieValue(
  access: { scope: "all" } | { scope: "slugs"; slugs: string[] },
  env: NgopiEnv = process.env,
  nowMs = Date.now(),
): string | null {
  const key = getNgopiGateKey(env);
  if (!key) return null;

  const expSec = Math.floor(nowMs / 1000) + NGOPI_COOKIE_TTL_SECONDS;
  const nonce = crypto.randomBytes(8).toString("base64url");

  if (access.scope === "all") {
    const payload = `${TOKEN_VERSION}.u.all.${expSec}.${nonce}`;
    const sig = signBase64Url(key, `cookie:${payload}`);
    return `${payload}.${sig}`;
  }

  // Deduplicate keeping newest-last order so the latest invite is never evicted first.
  const deduped: string[] = [];
  for (const rawSlug of access.slugs) {
    if (!isValidSlug(rawSlug)) continue;
    const prevIdx = deduped.indexOf(rawSlug);
    if (prevIdx !== -1) deduped.splice(prevIdx, 1);
    deduped.push(rawSlug);
  }

  let validSlugs = deduped.slice(-MAX_SCOPED_SLUGS);
  if (validSlugs.length === 0) return null;

  // Evict oldest leading slugs until the signed cookie stays safely under 4 KB browser limits.
  while (validSlugs.length > 0) {
    const encodedSlugs = Buffer.from(validSlugs.join(","), "utf8").toString(
      "base64url",
    );
    const payload = `${TOKEN_VERSION}.u.s.${encodedSlugs}.${expSec}.${nonce}`;
    const sig = signBase64Url(key, `cookie:${payload}`);
    const signed = `${payload}.${sig}`;
    if (Buffer.byteLength(signed, "utf8") <= NGOPI_MAX_COOKIE_BYTES) {
      return signed;
    }
    if (validSlugs.length === 1) {
      return null;
    }
    validSlugs = validSlugs.slice(1);
  }

  return null;
}

export function verifyGateCookieValue(
  cookieValue: string | null | undefined,
  env: NgopiEnv = process.env,
  nowMs = Date.now(),
): NgopiGateCookiePayload | null {
  if (!cookieValue || typeof cookieValue !== "string") return null;
  const key = getNgopiGateKey(env);
  if (!key) return null;

  const parts = cookieValue.split(".");
  if (parts.length === 6) {
    const [ver, kind, scope, expRaw, nonce, sig] = parts;
    if (
      ver !== TOKEN_VERSION ||
      kind !== "u" ||
      scope !== "all" ||
      !nonce ||
      !sig ||
      !/^\d+$/.test(expRaw)
    ) {
      return null;
    }

    const expSec = Number(expRaw);
    if (!Number.isSafeInteger(expSec) || expSec <= Math.floor(nowMs / 1000)) {
      return null;
    }

    const payload = `${ver}.${kind}.${scope}.${expRaw}.${nonce}`;
    const expected = signBase64Url(key, `cookie:${payload}`);
    if (!timingSafeStringEqual(sig, expected)) return null;

    return { scope: "all", exp: expSec * 1000 };
  }

  if (parts.length === 7) {
    const [ver, kind, scope, encodedSlugs, expRaw, nonce, sig] = parts;
    if (
      ver !== TOKEN_VERSION ||
      kind !== "u" ||
      scope !== "s" ||
      !encodedSlugs ||
      !nonce ||
      !sig ||
      !/^\d+$/.test(expRaw)
    ) {
      return null;
    }

    const expSec = Number(expRaw);
    if (!Number.isSafeInteger(expSec) || expSec <= Math.floor(nowMs / 1000)) {
      return null;
    }

    const payload = `${ver}.${kind}.${scope}.${encodedSlugs}.${expRaw}.${nonce}`;
    const expected = signBase64Url(key, `cookie:${payload}`);
    if (!timingSafeStringEqual(sig, expected)) return null;

    let decoded: string;
    try {
      decoded = Buffer.from(encodedSlugs, "base64url").toString("utf8");
    } catch {
      return null;
    }

    const slugs = decoded
      .split(",")
      .map((s) => s.trim())
      .filter((s) => isValidSlug(s));
    if (slugs.length === 0) return null;

    return { scope: "slugs", slugs, exp: expSec * 1000 };
  }

  return null;
}

export function canAccessNgopiListing(
  cookie: NgopiGateCookiePayload | null,
): boolean {
  return cookie?.scope === "all";
}

export function canAccessNgopiSlug(
  cookie: NgopiGateCookiePayload | null,
  slug: string,
): boolean {
  if (!cookie || !isValidSlug(slug)) return false;
  if (cookie.scope === "all") return true;
  return cookie.slugs.includes(slug);
}

/**
 * Merges a newly invited slug into an existing gate cookie (preserving full `"all"`
 * access if already unlocked).
 */
export function mintCookieForInvitedSlug(
  slug: string,
  existingCookieValue: string | null | undefined,
  env: NgopiEnv = process.env,
  nowMs = Date.now(),
): string | null {
  if (!isValidSlug(slug)) return null;
  const existing = verifyGateCookieValue(existingCookieValue, env, nowMs);
  if (existing?.scope === "all") {
    return createGateCookieValue({ scope: "all" }, env, nowMs);
  }
  const merged = existing
    ? [...existing.slugs.filter((s) => s !== slug), slug]
    : [slug];
  return createGateCookieValue({ scope: "slugs", slugs: merged }, env, nowMs);
}
