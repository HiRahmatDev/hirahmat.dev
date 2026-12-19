import crypto from "node:crypto";

import { contentRepo } from "@/app/lib/content";

import { getAnalyticsRepository } from "./index";
import {
  classifyDevice,
  computeDailyIpHash,
  computeDailyVisitorHash,
  extractClientIp,
  extractCountry,
  getSharedDailySaltManager,
  isBotRequest,
  isPrivacyOptOut,
  toUtcDay,
  type DailySaltManager,
} from "./privacy";
import {
  getSharedCollectRateLimiter,
  type HashedClientRateLimiter,
} from "./rate-limit";
import type { AnalyticsRepository } from "./repository";
import {
  bucketTrackedPath,
  getAllowedCollectHosts,
  isCollectPayloadTooLarge,
  MAX_COLLECT_BYTES,
  validateCollectPayload,
  verifyCollectOrigin,
} from "./validation";

const ARTICLE_SLUG_CACHE_TTL_MS = 60_000;
let cachedArticleSlugs: { slugs: ReadonlySet<string>; expiresAt: number } | null =
  null;

async function getKnownArticleSlugs(nowMs: number): Promise<ReadonlySet<string>> {
  if (cachedArticleSlugs && cachedArticleSlugs.expiresAt > nowMs) {
    return cachedArticleSlugs.slugs;
  }
  try {
    const articles = await contentRepo.listArticles({ includeDrafts: false });
    const slugs = new Set(articles.map((a) => a.slug));
    cachedArticleSlugs = {
      slugs,
      expiresAt: nowMs + ARTICLE_SLUG_CACHE_TTL_MS,
    };
    return slugs;
  } catch {
    return cachedArticleSlugs?.slugs ?? new Set<string>();
  }
}

const BASE_COLLECT_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

function collectJson(
  data: unknown,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(data, {
    status,
    headers: {
      ...BASE_COLLECT_HEADERS,
      ...(extraHeaders ?? {}),
    },
  });
}

function collectNoContent(extraHeaders?: Record<string, string>): Response {
  return new Response(null, {
    status: 204,
    headers: {
      ...BASE_COLLECT_HEADERS,
      ...(extraHeaders ?? {}),
    },
  });
}

async function readBoundedBodyText(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; tooLarge: true }> {
  const reader = request.body?.getReader();
  if (!reader) {
    const text = await request.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      return { ok: false, tooLarge: true };
    }
    return { ok: true, text };
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { ok: false, tooLarge: true };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return { ok: true, text: combined.toString("utf8") };
}

export interface CollectHandlerDeps {
  repository?: AnalyticsRepository;
  rateLimiter?: HashedClientRateLimiter;
  saltManager?: DailySaltManager;
  knownArticleSlugs?: ReadonlySet<string>;
  env?: Record<string, string | undefined>;
  now?: () => Date;
}

export async function handleCollectRequest(
  request: Request,
  deps: CollectHandlerDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;

  // 1. Strict Host + Origin allowlist (blocks foreign origins & studio hosts)
  const originCheck = verifyCollectOrigin(request.headers, env);
  if (!originCheck.ok || !originCheck.site) {
    return collectJson(
      { error: originCheck.reason || "Invalid request origin" },
      403,
    );
  }

  // 2. Respect DNT: 1 and Sec-GPC: 1 without storing anything
  if (isPrivacyOptOut(request.headers)) {
    return collectNoContent({ "X-Analytics-Ignored": "privacy" });
  }

  // 3. Filter known bots, headless browsers, and prefetch requests
  if (isBotRequest(request.headers)) {
    return collectNoContent({ "X-Analytics-Ignored": "bot" });
  }

  // 4. Reject oversized payloads early via Content-Length and bounded stream read
  if (isCollectPayloadTooLarge(request.headers.get("content-length"))) {
    return collectJson({ error: "Payload exceeds 4 KB limit" }, 413);
  }

  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (
    contentType &&
    !contentType.includes("application/json") &&
    !contentType.includes("text/plain")
  ) {
    return collectJson({ error: "Unsupported content type" }, 415);
  }

  const bodyResult = await readBoundedBodyText(request, MAX_COLLECT_BYTES);
  if (!bodyResult.ok) {
    return collectJson({ error: "Payload exceeds 4 KB limit" }, 413);
  }

  if (!bodyResult.text.trim()) {
    return collectJson({ error: "Empty request body" }, 400);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(bodyResult.text);
  } catch {
    return collectJson({ error: "Malformed JSON payload" }, 400);
  }

  // 5. Strict payload schema & path/meta validation
  const allowedHosts = getAllowedCollectHosts(env);
  const validated = validateCollectPayload(parsedJson, allowedHosts);
  if (!validated.ok) {
    return collectJson({ error: validated.error }, 400);
  }

  // 6. Compute daily-rotating salted SHA-256 hashes in memory;
  //    raw IP and full UA are immediately discarded and never persisted.
  const nowDate = deps.now ? deps.now() : new Date();
  const nowMs = nowDate.getTime();
  const day = toUtcDay(nowDate);
  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent") || "";
  const saltManager = deps.saltManager ?? getSharedDailySaltManager(env);
  const visitorHash = computeDailyVisitorHash({
    ip,
    userAgent,
    site: originCheck.site,
    day,
    saltManager,
  });
  const rateLimitKey = computeDailyIpHash({
    ip,
    site: originCheck.site,
    day,
    saltManager,
  });

  // 7. Per-hashed-IP rate limiting + global safety cap (UA rotation cannot bypass)
  const rateLimiter = deps.rateLimiter ?? getSharedCollectRateLimiter();
  const limit = rateLimiter.check(rateLimitKey, nowMs);
  if (!limit.allowed) {
    return collectJson({ error: "Too many requests" }, 429, {
      "Retry-After": String(limit.retryAfterSeconds),
    });
  }

  // 8. Persist privacy-safe event via AnalyticsRepository adapter
  const repository = deps.repository ?? getAnalyticsRepository(env);
  if (!repository.isConfigured()) {
    return collectNoContent({ "X-Analytics-Ignored": "unconfigured" });
  }

  const knownArticleSlugs =
    deps.knownArticleSlugs ?? (await getKnownArticleSlugs(nowMs));
  const boundedPath = bucketTrackedPath(validated.data.path, knownArticleSlugs);

  const device = classifyDevice(userAgent);
  const country = extractCountry(request.headers);

  try {
    await repository.recordEvent({
      id: crypto.randomUUID(),
      occurredAt: nowMs,
      day,
      visitorHash,
      eventType: validated.data.type,
      eventName: validated.data.name,
      path: boundedPath,
      referrer: validated.data.referrer,
      country,
      device,
      ...(validated.data.meta ? { meta: validated.data.meta } : {}),
    });
  } catch {
    // Analytics must never break or degrade public page UX
    return collectJson({ error: "Failed to record analytics event" }, 500);
  }

  return collectNoContent();
}
