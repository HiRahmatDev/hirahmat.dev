import crypto from "node:crypto";
import { isIP } from "node:net";

import type { AnalyticsDeviceType } from "./types";

export interface HeaderReader {
  get(name: string): string | null;
}

const BOT_UA_PATTERN =
  /bot\b|crawler|spider|slurp|mediapartners|bingpreview|facebookexternalhit|facebot|slackbot|discordbot|twitterbot|linkedinbot|whatsapp|telegrambot|applebot|duckduckbot|yandex|baiduspider|sogou|exabot|ia_archiver|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|anthropic-ai|ccbot|oai-searchbot|perplexitybot|headlesschrome|phantomjs|playwright|puppeteer|selenium|webdriver|cypress|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|datadog|newrelic|vercel|curl\/|wget\/|httpie|python-requests|python-urllib|aiohttp|httpx|go-http-client|java\/|okhttp|axios\/|node-fetch|undici|libwww-perl|scrapy|postmanruntime/i;

const TABLET_UA_PATTERN = /ipad|tablet|playbook|silk|kindle|(android(?!.*mobile))/i;
const MOBILE_UA_PATTERN =
  /mobile|iphone|ipod|android.*mobile|blackberry|iemobile|opera mini|windows phone/i;

const ISO_COUNTRY_PATTERN = /^[A-Z]{2}$/;
const IGNORED_COUNTRY_CODES = new Set(["XX", "T1", "ZZ"]);

/** Formats a Date into UTC YYYY-MM-DD. */
export function toUtcDay(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Shifts a UTC YYYY-MM-DD day string by deltaDays. */
export function shiftUtcDay(day: string, deltaDays: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return toUtcDay(dt);
}

/** Respects Do Not Track (DNT: 1) and Global Privacy Control (Sec-GPC: 1). */
export function isPrivacyOptOut(headers: HeaderReader): boolean {
  const dnt = headers.get("dnt")?.trim();
  if (dnt === "1") return true;

  const gpc = headers.get("sec-gpc")?.trim();
  if (gpc === "1") return true;

  return false;
}

/** Filters known bots, crawlers, CLI clients, headless signals, and prefetch requests. */
export function isBotRequest(headers: HeaderReader): boolean {
  const ua = headers.get("user-agent")?.trim() ?? "";
  if (!ua || ua.length < 8) return true;
  if (BOT_UA_PATTERN.test(ua)) return true;

  const secChUa = headers.get("sec-ch-ua") ?? "";
  if (/headless/i.test(secChUa)) return true;

  const purpose = (
    headers.get("sec-purpose") ||
    headers.get("purpose") ||
    headers.get("x-purpose") ||
    ""
  ).toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("preview")) {
    return true;
  }

  if (headers.get("next-router-prefetch") === "1") {
    return true;
  }

  return false;
}

/** Classifies User-Agent into coarse device bucket in memory; UA is never persisted. */
export function classifyDevice(userAgent: string | null | undefined): AnalyticsDeviceType {
  if (!userAgent) return "desktop";
  if (TABLET_UA_PATTERN.test(userAgent)) return "tablet";
  if (MOBILE_UA_PATTERN.test(userAgent)) return "mobile";
  return "desktop";
}

/** Extracts 2-letter ISO country from edge proxy headers (Vercel / Cloudflare). */
export function extractCountry(headers: HeaderReader): string {
  const raw =
    headers.get("x-vercel-ip-country") ||
    headers.get("cf-ipcountry") ||
    "";
  const normalized = raw.trim().toUpperCase();
  if (
    ISO_COUNTRY_PATTERN.test(normalized) &&
    !IGNORED_COUNTRY_CODES.has(normalized)
  ) {
    return normalized;
  }
  return "Unknown";
}

function parseValidIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate) return null;
  if (candidate.startsWith("[") && candidate.endsWith("]")) {
    candidate = candidate.slice(1, -1).trim();
  }
  return isIP(candidate) !== 0 ? candidate : null;
}

/**
 * Extracts client IP strictly in memory for daily salted hashing.
 * Reads ONLY Vercel platform-set IP headers (`x-vercel-forwarded-for`, then
 * `x-real-ip`) and ignores spoofable client headers (`cf-connecting-ip`,
 * `x-forwarded-for`). Never logged, serialized, or written to storage.
 */
export function extractClientIp(headers: HeaderReader): string {
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    for (const part of vercelForwarded.split(",")) {
      const valid = parseValidIp(part);
      if (valid) return valid;
    }
  }

  const realIp = parseValidIp(headers.get("x-real-ip"));
  if (realIp) return realIp;

  return "0.0.0.0";
}

/**
 * Manages a daily-rotating salt held strictly in memory.
 *
 * - Default mode: generates a fresh 32-byte random salt per UTC day in memory
 *   and discards the previous day's salt immediately on day rollover.
 *   Never persisted to disk or database.
 * - Optional serverless multi-instance mode: if ANALYTICS_SALT_SECRET (>= 32 chars)
 *   is configured in server env, derives a per-day ephemeral salt via HMAC-SHA256
 *   in memory without ever persisting the daily salt raw.
 */
export class DailySaltManager {
  private currentDay: string | null = null;
  private currentSalt: string | null = null;
  private readonly secret: string | null;

  constructor(options?: { secret?: string }) {
    const trimmed = options?.secret?.trim() ?? "";
    this.secret = trimmed.length >= 32 ? trimmed : null;
  }

  getSaltForDay(day: string): string {
    if (this.currentDay === day && this.currentSalt !== null) {
      return this.currentSalt;
    }

    // Explicitly discard previous day's salt before rotating.
    this.currentDay = day;
    if (this.secret) {
      this.currentSalt = crypto
        .createHmac("sha256", this.secret)
        .update(`hirahmat-analytics-daily-salt-v1:${day}`, "utf8")
        .digest("hex");
    } else {
      this.currentSalt = crypto.randomBytes(32).toString("hex");
    }
    return this.currentSalt;
  }

  /** Exposed strictly for tests to assert previous day's salt was discarded. */
  getActiveDay(): string | null {
    return this.currentDay;
  }
}

let sharedSaltManager: DailySaltManager | null = null;

export function getSharedDailySaltManager(
  env: Record<string, string | undefined> = process.env,
): DailySaltManager {
  if (!sharedSaltManager) {
    sharedSaltManager = new DailySaltManager({
      secret: env.ANALYTICS_SALT_SECRET,
    });
  }
  return sharedSaltManager;
}

/**
 * Computes a daily-rotating salted SHA-256 hash of `IP + UA + site`.
 * The output cannot be correlated across days and never exposes IP or UA.
 */
export function computeDailyVisitorHash(input: {
  ip: string;
  userAgent: string;
  site: string;
  day: string;
  saltManager?: DailySaltManager;
}): string {
  const manager = input.saltManager ?? getSharedDailySaltManager();
  const dailySalt = manager.getSaltForDay(input.day);
  return crypto
    .createHash("sha256")
    .update(
      `${dailySalt}\0${input.site.toLowerCase()}\0${input.ip}\0${input.userAgent}`,
      "utf8",
    )
    .digest("hex");
}

/**
 * Computes a daily-rotating salted SHA-256 hash of `IP + site` (excluding UA)
 * strictly for per-IP rate limiting so rotating User-Agent cannot bypass limits.
 * Raw IP is never stored or exposed.
 */
export function computeDailyIpHash(input: {
  ip: string;
  site: string;
  day: string;
  saltManager?: DailySaltManager;
}): string {
  const manager = input.saltManager ?? getSharedDailySaltManager();
  const dailySalt = manager.getSaltForDay(input.day);
  return crypto
    .createHash("sha256")
    .update(
      `rl\0${dailySalt}\0${input.site.toLowerCase()}\0${input.ip}`,
      "utf8",
    )
    .digest("hex");
}
