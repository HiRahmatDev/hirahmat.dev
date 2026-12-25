import { isNgopiHostname } from "@/app/lib/ngopi-host";
import { isPreviewHostname } from "@/app/lib/preview-host";
import { isUnknownSubdomainHost } from "@/app/lib/subdomain-host";
import { extractHostname } from "@/app/lib/studio/security";

import {
  ANALYTICS_EVENT_NAMES,
  type AnalyticsEventMeta,
  type AnalyticsEventName,
  type ValidatedCollectPayload,
} from "./types";
import type { HeaderReader } from "./privacy";

export const MAX_COLLECT_BYTES = 4096; // 4 KB strict payload cap
const MAX_PATH_LENGTH = 300;
const MAX_REFERRER_LENGTH = 512;
const MAX_SOURCE_LENGTH = 64;
const MAX_META_STRING_LENGTH = 120;

const PRODUCTION_COLLECT_HOSTS = ["hirahmat.dev", "www.hirahmat.dev"];
const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const ALLOWED_EVENT_NAME_SET = new Set<string>(ANALYTICS_EVENT_NAMES);
const ALLOWED_PAYLOAD_KEYS = new Set([
  "type",
  "path",
  "name",
  "referrer",
  "source",
  "meta",
]);
const ALLOWED_META_KEYS = new Set([
  "target",
  "location",
  "slug",
  "lang",
  "depth",
  "engagedSec",
]);

const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LABEL_PATTERN = /^[a-zA-Z0-9._:/-]{1,120}$/;

export function isCollectPayloadTooLarge(
  contentLengthHeader: string | null | undefined,
  byteLength?: number,
): boolean {
  if (typeof byteLength === "number" && byteLength > MAX_COLLECT_BYTES) {
    return true;
  }
  if (!contentLengthHeader) return false;
  const parsed = Number(contentLengthHeader.trim());
  if (!Number.isFinite(parsed) || parsed < 0) return true;
  return parsed > MAX_COLLECT_BYTES;
}

export function getAllowedCollectHosts(
  env: Record<string, string | undefined> = process.env,
): Set<string> {
  const hosts = new Set(PRODUCTION_COLLECT_HOSTS);
  if (env.NODE_ENV !== "production") {
    for (const host of LOCAL_DEV_HOSTS) hosts.add(host);
  }
  const extra = env.ANALYTICS_ALLOWED_HOSTS || "";
  for (const part of extra.split(",")) {
    const cleaned = extractHostname(part);
    if (
      cleaned &&
      !cleaned.startsWith("studio.") &&
      !cleaned.startsWith("preview.") &&
      !cleaned.startsWith("ngopi.") &&
      !isPreviewHostname(cleaned, env) &&
      !isNgopiHostname(cleaned, env) &&
      !isUnknownSubdomainHost(cleaned, env)
    ) {
      hosts.add(cleaned);
    }
  }
  return hosts;
}

export interface CollectOriginCheckResult {
  ok: boolean;
  site?: string;
  reason?: string;
}

/**
 * Enforces strict Host + Origin allowlist for POST /api/collect.
 * Blocks studio hostnames, foreign origins, missing origins, and non-HTTPS production origins.
 */
export function verifyCollectOrigin(
  headers: HeaderReader,
  env: Record<string, string | undefined> = process.env,
): CollectOriginCheckResult {
  const hostHeader = headers.get("host");
  if (!hostHeader) {
    return { ok: false, reason: "Missing host header" };
  }

  const hostname = extractHostname(hostHeader);
  if (
    !hostname ||
    hostname.startsWith("studio.") ||
    hostname.startsWith("preview.") ||
    isPreviewHostname(hostname, env)
  ) {
    return { ok: false, reason: "Host not allowed for analytics collection" };
  }

  const allowedHosts = getAllowedCollectHosts(env);
  if (!allowedHosts.has(hostname)) {
    return { ok: false, reason: "Host not in analytics allowlist" };
  }

  const originHeader = headers.get("origin");
  if (!originHeader || originHeader === "null") {
    return { ok: false, reason: "Missing or null Origin header" };
  }

  let originUrl: URL;
  try {
    originUrl = new URL(originHeader);
  } catch {
    return { ok: false, reason: "Malformed Origin header" };
  }

  const isLocal = LOCAL_DEV_HOSTS.has(hostname);
  if (!isLocal && originUrl.protocol !== "https:") {
    return { ok: false, reason: "HTTPS origin required" };
  }
  if (
    isLocal &&
    originUrl.protocol !== "http:" &&
    originUrl.protocol !== "https:"
  ) {
    return { ok: false, reason: "Invalid protocol in Origin header" };
  }

  const normalizedHost = hostHeader.trim().toLowerCase();
  const originHost = originUrl.host.toLowerCase();
  if (originHost !== normalizedHost) {
    return { ok: false, reason: "Origin host mismatch" };
  }

  return { ok: true, site: hostname };
}

/**
 * Normalizes and validates a tracked pathname.
 * Rejects /studio, /api, protocol-relative paths, control characters, and excessive length.
 */
export function normalizeTrackedPath(rawPath: unknown): string | null {
  if (typeof rawPath !== "string") return null;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.length > MAX_PATH_LENGTH) return null;
  if (CONTROL_CHAR_PATTERN.test(trimmed)) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return null;
  }

  const withoutHash = trimmed.split("#")[0] ?? "";
  const withoutQuery = withoutHash.split("?")[0] ?? "";
  if (!withoutQuery.startsWith("/")) return null;

  // Collapse repeated slashes and remove trailing slash except root "/"
  const collapsed = withoutQuery.replace(/\/{2,}/g, "/");
  const normalized =
    collapsed.length > 1 && collapsed.endsWith("/")
      ? collapsed.slice(0, -1)
      : collapsed;

  if (
    normalized === "/studio" ||
    normalized.startsWith("/studio/") ||
    normalized === "/api" ||
    normalized.startsWith("/api/") ||
    normalized.startsWith("/_next")
  ) {
    return null;
  }

  return normalized;
}

export const KNOWN_STATIC_ANALYTICS_PATHS = new Set<string>([
  "/",
  "/id",
  "/articles",
  "/id/articles",
  "/labs",
  "/id/labs",
  "/resume",
  "/id/resume",
  "/lab/murajaah-at-taisir",
  "/lab/project-aidah",
  "/lab/stt-alquran",
]);

export const OTHER_ANALYTICS_PATH = "/other";

/**
 * Bounds stored path cardinality by allowing only known static routes and
 * known published article routes (`/articles/<slug>`, `/id/articles/<slug>`).
 * Any unknown path is bucketed to `/other` so arbitrary URL flooding cannot
 * inflate `analytics_daily_paths`.
 */
export function bucketTrackedPath(
  normalizedPath: string,
  knownArticleSlugs: ReadonlySet<string>,
): string {
  if (KNOWN_STATIC_ANALYTICS_PATHS.has(normalizedPath)) {
    return normalizedPath;
  }

  if (normalizedPath.startsWith("/articles/")) {
    const slug = normalizedPath.slice("/articles/".length);
    if (slug && !slug.includes("/") && knownArticleSlugs.has(slug)) {
      return normalizedPath;
    }
  }

  if (normalizedPath.startsWith("/id/articles/")) {
    const slug = normalizedPath.slice("/id/articles/".length);
    if (slug && !slug.includes("/") && knownArticleSlugs.has(slug)) {
      return normalizedPath;
    }
  }

  return OTHER_ANALYTICS_PATH;
}

const REFERRER_ALIASES: Record<string, string> = {
  "www.google.com": "Google",
  "google.com": "Google",
  "google.co.id": "Google",
  "www.google.co.id": "Google",
  "l.instagram.com": "Instagram",
  "instagram.com": "Instagram",
  "www.instagram.com": "Instagram",
  "www.linkedin.com": "LinkedIn",
  "linkedin.com": "LinkedIn",
  "lnkd.in": "LinkedIn",
  "t.co": "X / Twitter",
  "x.com": "X / Twitter",
  "twitter.com": "X / Twitter",
  "github.com": "GitHub",
  "www.github.com": "GitHub",
  "news.ycombinator.com": "Hacker News",
  "reddit.com": "Reddit",
  "www.reddit.com": "Reddit",
  "old.reddit.com": "Reddit",
  "search.brave.com": "Brave Search",
  "duckduckgo.com": "DuckDuckGo",
  "www.bing.com": "Bing",
  "bing.com": "Bing",
  "chatgpt.com": "ChatGPT",
  "perplexity.ai": "Perplexity",
  "www.perplexity.ai": "Perplexity",
  "youtube.com": "YouTube",
  "www.youtube.com": "YouTube",
  "youtu.be": "YouTube",
};

const CAMPAIGN_SOURCE_ALIASES: Record<string, string> = {
  ig: "Instagram",
  instagram: "Instagram",
  li: "LinkedIn",
  linkedin: "LinkedIn",
  lnkd: "LinkedIn",
  wa: "WhatsApp",
  whatsapp: "WhatsApp",
  tg: "Telegram",
  telegram: "Telegram",
  x: "X / Twitter",
  twitter: "X / Twitter",
  gh: "GitHub",
  github: "GitHub",
  yt: "YouTube",
  youtube: "YouTube",
  google: "Google",
  threads: "Threads",
  tiktok: "TikTok",
  fb: "Facebook",
  facebook: "Facebook",
  dc: "Discord",
  discord: "Discord",
  medium: "Medium",
  cv: "Resume / CV",
  resume: "Resume / CV",
  email: "Email",
  mail: "Email",
  newsletter: "Email",
  reddit: "Reddit",
  hn: "Hacker News",
  hackernews: "Hacker News",
  "hacker-news": "Hacker News",
  chatgpt: "ChatGPT",
  perplexity: "Perplexity",
};

const SAFE_CAMPAIGN_SOURCE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;

/**
 * Normalizes an explicit campaign query parameter (`utm_source` or `ref`)
 * into a clean source label matching `REFERRER_ALIASES` where applicable.
 * Returns null if empty or invalid.
 */
export function normalizeCampaignSource(rawSource: unknown): string | null {
  if (typeof rawSource !== "string") return null;
  const trimmed = rawSource.trim().toLowerCase();
  if (!trimmed || trimmed.length > MAX_SOURCE_LENGTH) return null;
  if (CONTROL_CHAR_PATTERN.test(trimmed)) return null;

  if (CAMPAIGN_SOURCE_ALIASES[trimmed]) {
    return CAMPAIGN_SOURCE_ALIASES[trimmed];
  }

  if (!SAFE_CAMPAIGN_SOURCE_PATTERN.test(trimmed)) {
    return null;
  }

  return trimmed;
}

/**
 * Extracts explicit campaign source (`utm_source` preferred, then `ref`)
 * from a URL search string.
 */
export function extractCampaignSource(search: string): string | undefined {
  if (!search) return undefined;
  const params = new URLSearchParams(search);
  const raw = params.get("utm_source") ?? params.get("ref");
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, MAX_SOURCE_LENGTH) : undefined;
}

/**
 * Collapses a raw referrer URL to a clean source label or domain.
 * Self-referrers, empty referrers, and non-HTTP URLs normalize to "Direct".
 */
export function normalizeReferrer(
  rawReferrer: unknown,
  selfHosts: Set<string>,
): string {
  if (typeof rawReferrer !== "string") return "Direct";
  const trimmed = rawReferrer.trim();
  if (!trimmed || trimmed.length > MAX_REFERRER_LENGTH) return "Direct";
  if (CONTROL_CHAR_PATTERN.test(trimmed)) return "Direct";

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "Direct";
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return "Direct";
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || selfHosts.has(host) || LOCAL_DEV_HOSTS.has(host)) {
    return "Direct";
  }

  if (REFERRER_ALIASES[host]) {
    return REFERRER_ALIASES[host];
  }

  if (host.endsWith(".google.com") || host.startsWith("google.")) {
    return "Google";
  }
  if (host.endsWith(".linkedin.com")) {
    return "LinkedIn";
  }

  return host.replace(/^www\./, "").slice(0, 80);
}

function validateMeta(
  rawMeta: unknown,
): { ok: true; meta?: AnalyticsEventMeta } | { ok: false; error: string } {
  if (rawMeta === undefined) return { ok: true };
  if (
    typeof rawMeta !== "object" ||
    rawMeta === null ||
    Array.isArray(rawMeta)
  ) {
    return { ok: false, error: "Invalid meta object" };
  }

  const entries = Object.entries(rawMeta as Record<string, unknown>);
  if (entries.length > 6) {
    return { ok: false, error: "Too many meta fields" };
  }

  const cleaned: AnalyticsEventMeta = {};

  for (const [key, value] of entries) {
    if (!ALLOWED_META_KEYS.has(key)) {
      return { ok: false, error: `Unexpected meta field: ${key}` };
    }
    if (value === undefined) continue;

    if (key === "lang") {
      if (value !== "id" && value !== "en") {
        return { ok: false, error: "Invalid meta.lang" };
      }
      cleaned.lang = value;
      continue;
    }

    if (key === "depth") {
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 100
      ) {
        return { ok: false, error: "Invalid meta.depth" };
      }
      cleaned.depth = Math.round(value);
      continue;
    }

    if (key === "engagedSec") {
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 3600
      ) {
        return { ok: false, error: "Invalid meta.engagedSec" };
      }
      cleaned.engagedSec = Math.round(value);
      continue;
    }

    if (key === "slug") {
      if (
        typeof value !== "string" ||
        value.length > MAX_META_STRING_LENGTH ||
        !SLUG_PATTERN.test(value)
      ) {
        return { ok: false, error: "Invalid meta.slug" };
      }
      cleaned.slug = value;
      continue;
    }

    if (key === "target" || key === "location") {
      if (
        typeof value !== "string" ||
        value.length === 0 ||
        value.length > MAX_META_STRING_LENGTH ||
        CONTROL_CHAR_PATTERN.test(value) ||
        !LABEL_PATTERN.test(value)
      ) {
        return { ok: false, error: `Invalid meta.${key}` };
      }
      cleaned[key] = value;
    }
  }

  return Object.keys(cleaned).length > 0 ? { ok: true, meta: cleaned } : { ok: true };
}

export type PayloadValidationResult =
  | { ok: true; data: ValidatedCollectPayload }
  | { ok: false; error: string };

export function validateCollectPayload(
  rawInput: unknown,
  selfHosts: Set<string>,
): PayloadValidationResult {
  if (
    typeof rawInput !== "object" ||
    rawInput === null ||
    Array.isArray(rawInput)
  ) {
    return { ok: false, error: "Payload must be a JSON object" };
  }

  const record = rawInput as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!ALLOWED_PAYLOAD_KEYS.has(key)) {
      return { ok: false, error: `Unexpected field: ${key}` };
    }
  }

  const type = record.type;
  if (type !== "pageview" && type !== "event") {
    return { ok: false, error: "type must be 'pageview' or 'event'" };
  }

  const path = normalizeTrackedPath(record.path);
  if (!path) {
    return { ok: false, error: "Invalid or disallowed path" };
  }

  let name: "pageview" | AnalyticsEventName = "pageview";
  if (type === "event") {
    if (
      typeof record.name !== "string" ||
      !ALLOWED_EVENT_NAME_SET.has(record.name)
    ) {
      return { ok: false, error: "Invalid custom event name" };
    }
    name = record.name as AnalyticsEventName;
  } else if (record.name !== undefined && record.name !== "pageview") {
    return { ok: false, error: "pageview must not include a custom name" };
  }

  if (
    record.referrer !== undefined &&
    (typeof record.referrer !== "string" ||
      record.referrer.length > MAX_REFERRER_LENGTH)
  ) {
    return { ok: false, error: "Invalid referrer" };
  }

  if (
    record.source !== undefined &&
    (typeof record.source !== "string" ||
      record.source.length > MAX_SOURCE_LENGTH)
  ) {
    return { ok: false, error: "Invalid source" };
  }

  const metaCheck = validateMeta(record.meta);
  if (!metaCheck.ok) {
    return { ok: false, error: metaCheck.error };
  }

  const campaignSource = normalizeCampaignSource(record.source);
  const referrer =
    campaignSource ?? normalizeReferrer(record.referrer, selfHosts);

  return {
    ok: true,
    data: {
      type,
      name,
      path,
      referrer,
      ...(metaCheck.meta ? { meta: metaCheck.meta } : {}),
    },
  };
}
