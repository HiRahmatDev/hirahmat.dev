import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";

import {
  bucketTrackedPath,
  CloudflareD1AnalyticsRepository,
  computeDailyVisitorHash,
  D1_READ_TIMEOUT_MS,
  D1_WRITE_TIMEOUT_MS,
  DailySaltManager,
  extractCampaignSource,
  extractClientIp,
  getAnalyticsRepository,
  HashedClientRateLimiter,
  LocalJsonlAnalyticsRepository,
  MAX_COLLECT_BYTES,
  normalizeCampaignSource,
  normalizeReferrer,
  normalizeTrackedPath,
  OTHER_ANALYTICS_PATH,
  UnconfiguredAnalyticsRepository,
  verifyCollectOrigin,
} from "../app/lib/analytics";
import { handleCollectRequest } from "../app/lib/analytics/collect-handler";
import {
  handleStudioAnalyticsRequest,
  parseAnalyticsRange,
} from "../app/lib/analytics/studio-handler";
import {
  encryptSessionToken,
  SESSION_COOKIE_NAME,
} from "../app/lib/studio/auth";
import { resolveLocaleRedirect } from "../app/lib/i18n/config";

const CHROME_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

function createTempAnalyticsDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `hirahmat-analytics-${prefix}-`));
}

function makeCollectRequest(
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new Request("https://hirahmat.dev/api/collect", {
    method: "POST",
    headers: {
      host: "hirahmat.dev",
      origin: "https://hirahmat.dev",
      "content-type": "application/json",
      "user-agent": CHROME_UA,
      "x-vercel-forwarded-for": "203.0.113.42",
      "x-vercel-ip-country": "ID",
      ...headers,
    },
    body: payload,
  });
}

describe("First-party analytics: POST /api/collect security & privacy", () => {
  const prodEnv = { NODE_ENV: "production" };

  it("enforces strict Origin/Host allowlist and blocks foreign or studio hosts", async () => {
    const dir = createTempAnalyticsDir("origin");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);

      const foreign = await handleCollectRequest(
        makeCollectRequest(
          { type: "pageview", path: "/" },
          { origin: "https://evil.example" },
        ),
        { repository: repo, env: prodEnv, rateLimiter: new HashedClientRateLimiter() },
      );
      assert.equal(foreign.status, 403);

      const missingOrigin = await handleCollectRequest(
        new Request("https://hirahmat.dev/api/collect", {
          method: "POST",
          headers: {
            host: "hirahmat.dev",
            "content-type": "application/json",
            "user-agent": CHROME_UA,
          },
          body: JSON.stringify({ type: "pageview", path: "/" }),
        }),
        { repository: repo, env: prodEnv, rateLimiter: new HashedClientRateLimiter() },
      );
      assert.equal(missingOrigin.status, 403);

      const httpInProd = await handleCollectRequest(
        makeCollectRequest(
          { type: "pageview", path: "/" },
          { origin: "http://hirahmat.dev" },
        ),
        { repository: repo, env: prodEnv, rateLimiter: new HashedClientRateLimiter() },
      );
      assert.equal(httpInProd.status, 403);

      const studioHost = await handleCollectRequest(
        makeCollectRequest(
          { type: "pageview", path: "/" },
          { host: "studio.hirahmat.dev", origin: "https://studio.hirahmat.dev" },
        ),
        { repository: repo, env: prodEnv, rateLimiter: new HashedClientRateLimiter() },
      );
      assert.equal(studioHost.status, 403);

      // Local dev host allowed outside production
      const devCheck = verifyCollectOrigin(
        new Headers({
          host: "localhost:3000",
          origin: "http://localhost:3000",
        }),
        { NODE_ENV: "development" },
      );
      assert.equal(devCheck.ok, true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("enforces strict payload schema and 4 KB byte-size cap", async () => {
    const dir = createTempAnalyticsDir("schema");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);
      const limiter = new HashedClientRateLimiter();

      // Oversized via Content-Length header
      const bigHeader = await handleCollectRequest(
        makeCollectRequest(
          { type: "pageview", path: "/" },
          { "content-length": String(MAX_COLLECT_BYTES + 1) },
        ),
        { repository: repo, env: prodEnv, rateLimiter: limiter },
      );
      assert.equal(bigHeader.status, 413);

      // Oversized actual body (> 4 KB)
      const hugePayload = JSON.stringify({
        type: "pageview",
        path: "/" + "a".repeat(MAX_COLLECT_BYTES + 100),
      });
      const bigBody = await handleCollectRequest(
        makeCollectRequest(hugePayload),
        { repository: repo, env: prodEnv, rateLimiter: limiter },
      );
      assert.equal(bigBody.status, 413);

      // Malformed JSON
      const badJson = await handleCollectRequest(
        makeCollectRequest("{not-json"),
        { repository: repo, env: prodEnv, rateLimiter: limiter },
      );
      assert.equal(badJson.status, 400);

      // Unknown top-level field
      const extraField = await handleCollectRequest(
        makeCollectRequest({ type: "pageview", path: "/", evil: true }),
        { repository: repo, env: prodEnv, rateLimiter: limiter },
      );
      assert.equal(extraField.status, 400);

      // Disallowed paths (/studio, /api, protocol-relative)
      for (const badPath of ["/studio", "/studio/analytics", "/api/collect", "//evil.com"]) {
        assert.equal(normalizeTrackedPath(badPath), null, badPath);
        const res = await handleCollectRequest(
          makeCollectRequest({ type: "pageview", path: badPath }),
          { repository: repo, env: prodEnv, rateLimiter: limiter },
        );
        assert.equal(res.status, 400, badPath);
      }

      // Unknown custom event name
      const badEvent = await handleCollectRequest(
        makeCollectRequest({ type: "event", name: "arbitrary_exec", path: "/" }),
        { repository: repo, env: prodEnv, rateLimiter: limiter },
      );
      assert.equal(badEvent.status, 400);

      // Invalid meta field / bounds
      const badMeta = await handleCollectRequest(
        makeCollectRequest({
          type: "event",
          name: "article_read",
          path: "/articles/test",
          meta: { depth: 999 },
        }),
        { repository: repo, env: prodEnv, rateLimiter: limiter },
      );
      assert.equal(badMeta.status, 400);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("honors DNT: 1 and Sec-GPC: 1 without persisting any events", async () => {
    const dir = createTempAnalyticsDir("dnt-gpc");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);

      const dntRes = await handleCollectRequest(
        makeCollectRequest({ type: "pageview", path: "/" }, { dnt: "1" }),
        { repository: repo, env: prodEnv, rateLimiter: new HashedClientRateLimiter() },
      );
      assert.equal(dntRes.status, 204);
      assert.equal(dntRes.headers.get("x-analytics-ignored"), "privacy");

      const gpcRes = await handleCollectRequest(
        makeCollectRequest({ type: "pageview", path: "/" }, { "sec-gpc": "1" }),
        { repository: repo, env: prodEnv, rateLimiter: new HashedClientRateLimiter() },
      );
      assert.equal(gpcRes.status, 204);
      assert.equal(gpcRes.headers.get("x-analytics-ignored"), "privacy");

      const summary = await repo.getSummary(7);
      assert.equal(summary.totals.pageviews, 0);
      assert.equal(summary.totals.visitors, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("filters bots, headless browsers, and prefetch requests", async () => {
    const dir = createTempAnalyticsDir("bots");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);
      const botHeadersList: Array<Record<string, string>> = [
        { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
        { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0.0.0 Safari/537.36" },
        { "user-agent": "curl/8.7.1" },
        { "user-agent": "" },
        { "user-agent": CHROME_UA, "sec-ch-ua": '"HeadlessChrome";v="131"' },
        { "user-agent": CHROME_UA, "sec-purpose": "prefetch" },
        { "user-agent": CHROME_UA, "next-router-prefetch": "1" },
      ];

      for (const extraHeaders of botHeadersList) {
        const res = await handleCollectRequest(
          makeCollectRequest({ type: "pageview", path: "/" }, extraHeaders),
          { repository: repo, env: prodEnv, rateLimiter: new HashedClientRateLimiter() },
        );
        assert.equal(res.status, 204);
        assert.equal(res.headers.get("x-analytics-ignored"), "bot");
      }

      const summary = await repo.getSummary(7);
      assert.equal(summary.totals.pageviews, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rotates daily salted SHA-256 hashes, discards prior salt, and NEVER stores raw IP or UA", async () => {
    const dir = createTempAnalyticsDir("privacy-hash");
    try {
      const saltManager = new DailySaltManager();
      const saltDay1 = saltManager.getSaltForDay("2026-12-17");
      const hashDay1A = computeDailyVisitorHash({
        ip: "203.0.113.42",
        userAgent: CHROME_UA,
        site: "hirahmat.dev",
        day: "2026-12-17",
        saltManager,
      });
      const hashDay1B = computeDailyVisitorHash({
        ip: "203.0.113.42",
        userAgent: CHROME_UA,
        site: "hirahmat.dev",
        day: "2026-12-17",
        saltManager,
      });
      assert.equal(hashDay1A, hashDay1B);
      assert.equal(hashDay1A.length, 64);

      // Next UTC day rotates and discards previous day's salt
      const hashDay2 = computeDailyVisitorHash({
        ip: "203.0.113.42",
        userAgent: CHROME_UA,
        site: "hirahmat.dev",
        day: "2026-12-18",
        saltManager,
      });
      assert.notEqual(hashDay1A, hashDay2);
      assert.equal(saltManager.getActiveDay(), "2026-12-18");
      const saltDay2 = saltManager.getSaltForDay("2026-12-18");
      assert.notEqual(saltDay1, saltDay2);

      // Record real events and assert raw IP, raw UA, and raw salt never touch disk
      const repo = new LocalJsonlAnalyticsRepository(dir);
      const res = await handleCollectRequest(
        makeCollectRequest(
          {
            type: "pageview",
            path: "/articles/nextjs-v16-sudah-rilis-gan?utm_source=linkedin",
            referrer: "https://www.linkedin.com/feed/update/urn:li:activity:123",
          },
          {
            "user-agent": MOBILE_UA,
            "x-vercel-forwarded-for": "198.51.100.77",
            "x-vercel-ip-country": "SG",
          },
        ),
        {
          repository: repo,
          env: prodEnv,
          saltManager,
          rateLimiter: new HashedClientRateLimiter(),
          now: () => new Date("2026-12-18T10:00:00.000Z"),
        },
      );
      assert.equal(res.status, 204);

      const rawDisk = fs.readFileSync(path.join(dir, "events.jsonl"), "utf8");
      assert.doesNotMatch(rawDisk, /198\.51\.100\.77/);
      assert.doesNotMatch(rawDisk, /iPhone OS 18_1/);
      assert.doesNotMatch(rawDisk, new RegExp(saltDay2));
      assert.match(rawDisk, /"device":"mobile"/);
      assert.match(rawDisk, /"country":"SG"/);
      assert.match(rawDisk, /"referrer":"LinkedIn"/);
      assert.match(rawDisk, /"path":"\/articles\/nextjs-v16-sudah-rilis-gan"/);
      assert.doesNotMatch(rawDisk, /utm_source/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reads only Vercel platform IP headers and ignores spoofed x-forwarded-for / cf-connecting-ip", () => {
    const spoofedOnly = new Headers({
      "x-forwarded-for": "198.51.100.1",
      "cf-connecting-ip": "198.51.100.2",
    });
    assert.equal(extractClientIp(spoofedOnly), "0.0.0.0");

    const vercelPreferred = new Headers({
      "cf-connecting-ip": "198.51.100.2",
      "x-forwarded-for": "198.51.100.1",
      "x-real-ip": "203.0.113.10",
      "x-vercel-forwarded-for": "not-an-ip, 203.0.113.55, 198.51.100.99",
    });
    assert.equal(extractClientIp(vercelPreferred), "203.0.113.55");

    const realIpFallback = new Headers({
      "cf-connecting-ip": "198.51.100.2",
      "x-forwarded-for": "198.51.100.1",
      "x-real-ip": "2001:db8::1",
    });
    assert.equal(extractClientIp(realIpFallback), "2001:db8::1");
  });

  it("enforces IP-only rate limiting across rotating User-Agents and global safety cap", async () => {
    const dir = createTempAnalyticsDir("ratelimit");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);
      const limiter = new HashedClientRateLimiter({
        maxRequests: 2,
        maxGlobalRequests: 3,
        windowMs: 60_000,
      });
      const saltManager = new DailySaltManager();
      const fixedNow = () => new Date("2026-12-18T12:00:00.000Z");

      const r1 = await handleCollectRequest(
        makeCollectRequest(
          { type: "pageview", path: "/" },
          {
            "user-agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
          },
        ),
        { repository: repo, env: prodEnv, rateLimiter: limiter, saltManager, now: fixedNow },
      );
      const r2 = await handleCollectRequest(
        makeCollectRequest(
          { type: "event", name: "contact_open", path: "/" },
          {
            "user-agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0",
          },
        ),
        { repository: repo, env: prodEnv, rateLimiter: limiter, saltManager, now: fixedNow },
      );
      // Rotating User-Agent & spoofing x-forwarded-for / cf-connecting-ip must still hit the same IP bucket
      const r3 = await handleCollectRequest(
        makeCollectRequest(
          { type: "event", name: "whatsapp_click", path: "/" },
          {
            "user-agent": MOBILE_UA,
            "x-forwarded-for": "198.51.100.200",
            "cf-connecting-ip": "198.51.100.201",
          },
        ),
        { repository: repo, env: prodEnv, rateLimiter: limiter, saltManager, now: fixedNow },
      );
      assert.equal(r1.status, 204);
      assert.equal(r2.status, 204);
      assert.equal(r3.status, 429);
      assert.ok(Number(r3.headers.get("retry-after")) >= 1);

      // Different real platform IP is unaffected until global cap is reached
      const otherVisitor = await handleCollectRequest(
        makeCollectRequest(
          { type: "pageview", path: "/resume" },
          { "x-vercel-forwarded-for": "198.51.100.99" },
        ),
        { repository: repo, env: prodEnv, rateLimiter: limiter, saltManager, now: fixedNow },
      );
      assert.equal(otherVisitor.status, 204);

      // Global safety cap (maxGlobalRequests = 3) now blocks even a brand-new IP
      const overGlobalCap = await handleCollectRequest(
        makeCollectRequest(
          { type: "pageview", path: "/labs" },
          { "x-vercel-forwarded-for": "198.51.100.100" },
        ),
        { repository: repo, env: prodEnv, rateLimiter: limiter, saltManager, now: fixedNow },
      );
      assert.equal(overGlobalCap.status, 429);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("buckets unknown paths to /other while preserving known static routes and known article slugs", async () => {
    const knownSlugs = new Set(["nextjs-v16-sudah-rilis-gan"]);
    assert.equal(bucketTrackedPath("/", knownSlugs), "/");
    assert.equal(bucketTrackedPath("/id", knownSlugs), "/id");
    assert.equal(bucketTrackedPath("/id/resume", knownSlugs), "/id/resume");
    assert.equal(
      bucketTrackedPath("/lab/murajaah-at-taisir", knownSlugs),
      "/lab/murajaah-at-taisir",
    );
    assert.equal(
      bucketTrackedPath("/articles/nextjs-v16-sudah-rilis-gan", knownSlugs),
      "/articles/nextjs-v16-sudah-rilis-gan",
    );
    assert.equal(
      bucketTrackedPath("/id/articles/nextjs-v16-sudah-rilis-gan", knownSlugs),
      "/id/articles/nextjs-v16-sudah-rilis-gan",
    );
    assert.equal(
      bucketTrackedPath("/articles/not-a-real-slug", knownSlugs),
      OTHER_ANALYTICS_PATH,
    );
    assert.equal(
      bucketTrackedPath("/id/articles/not-a-real-slug", knownSlugs),
      OTHER_ANALYTICS_PATH,
    );
    assert.equal(
      bucketTrackedPath("/random-404-flood-98765", knownSlugs),
      OTHER_ANALYTICS_PATH,
    );

    const dir = createTempAnalyticsDir("path-cardinality");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);
      const res = await handleCollectRequest(
        makeCollectRequest({
          type: "pageview",
          path: "/arbitrary-cardinality-flood-xyz",
        }),
        {
          repository: repo,
          env: prodEnv,
          rateLimiter: new HashedClientRateLimiter(),
          knownArticleSlugs: knownSlugs,
          now: () => new Date("2026-12-18T12:00:00.000Z"),
        },
      );
      assert.equal(res.status, 204);
      const rawDisk = fs.readFileSync(path.join(dir, "events.jsonl"), "utf8");
      assert.match(rawDisk, /"path":"\/other"/);
      assert.doesNotMatch(rawDisk, /arbitrary-cardinality-flood-xyz/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("normalizes self-referrers and invalid referrers to Direct", () => {
    const hosts = new Set(["hirahmat.dev", "www.hirahmat.dev"]);
    assert.equal(normalizeReferrer("https://hirahmat.dev/articles", hosts), "Direct");
    assert.equal(normalizeReferrer("https://www.google.co.id/search?q=rahmat", hosts), "Google");
    assert.equal(normalizeReferrer("https://github.com/HiRahmatDev", hosts), "GitHub");
    assert.equal(normalizeReferrer("javascript:alert(1)", hosts), "Direct");
    assert.equal(normalizeReferrer("", hosts), "Direct");
  });

  it("extracts and normalizes utm_source and ref campaign sources and persists them when referrer is empty", async () => {
    assert.equal(extractCampaignSource("?ref=ig"), "ig");
    assert.equal(extractCampaignSource("?utm_source=linkedin&ref=ig"), "linkedin");
    assert.equal(extractCampaignSource("?foo=bar"), undefined);

    assert.equal(normalizeCampaignSource("ig"), "Instagram");
    assert.equal(normalizeCampaignSource("Instagram"), "Instagram");
    assert.equal(normalizeCampaignSource("linkedin"), "LinkedIn");
    assert.equal(normalizeCampaignSource("wa"), "WhatsApp");
    assert.equal(normalizeCampaignSource("tg"), "Telegram");
    assert.equal(normalizeCampaignSource("dc"), "Discord");
    assert.equal(normalizeCampaignSource("cv"), "Resume / CV");
    assert.equal(normalizeCampaignSource("qr-card_2026"), "qr-card_2026");
    assert.equal(normalizeCampaignSource("https://evil.com/x"), null);
    assert.equal(normalizeCampaignSource("bad source!"), null);

    const dir = createTempAnalyticsDir("campaign-source");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);
      const limiter = new HashedClientRateLimiter();
      const fixedNow = () => new Date("2026-12-25T09:30:00.000Z");

      // Empty document.referrer + explicit ?ref=ig -> attributed to Instagram
      const igRes = await handleCollectRequest(
        makeCollectRequest({ type: "pageview", path: "/", source: "ig" }),
        { repository: repo, env: prodEnv, rateLimiter: limiter, now: fixedNow },
      );
      assert.equal(igRes.status, 204);

      // Invalid source falls back cleanly to document.referrer
      const fallbackRes = await handleCollectRequest(
        makeCollectRequest({
          type: "pageview",
          path: "/",
          source: "not valid!!",
          referrer: "https://www.linkedin.com/feed/",
        }),
        { repository: repo, env: prodEnv, rateLimiter: limiter, now: fixedNow },
      );
      assert.equal(fallbackRes.status, 204);

      // Oversized source rejected with 400
      const oversizedRes = await handleCollectRequest(
        makeCollectRequest({
          type: "pageview",
          path: "/",
          source: "a".repeat(80),
        }),
        { repository: repo, env: prodEnv, rateLimiter: limiter, now: fixedNow },
      );
      assert.equal(oversizedRes.status, 400);

      const summary = await repo.getSummary(7, { now: fixedNow() });
      const sources = new Map(summary.referrers.map((r) => [r.source, r.visits]));
      assert.equal(sources.get("Instagram"), 1);
      assert.equal(sources.get("LinkedIn"), 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("First-party analytics: daily rollup, 90-day retention & adapters", () => {
  it("rolls up historical days, prunes raw events older than retentionDays, and preserves aggregates", async () => {
    const dir = createTempAnalyticsDir("rollup");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);

      // Day older than 90 days (will be pruned after rollup)
      await repo.recordEvent({
        id: "old-1",
        occurredAt: Date.parse("2026-09-01T08:00:00.000Z"),
        day: "2026-09-01",
        visitorHash: "v_old_1",
        eventType: "pageview",
        eventName: "pageview",
        path: "/",
        referrer: "Google",
        country: "ID",
        device: "desktop",
      });

      // Day within 90 days but completed (< today): rolled up, kept raw until > 90d
      await repo.recordEvent({
        id: "mid-1",
        occurredAt: Date.parse("2026-12-10T08:00:00.000Z"),
        day: "2026-12-10",
        visitorHash: "v_mid_1",
        eventType: "pageview",
        eventName: "pageview",
        path: "/articles/nextjs-v16-sudah-rilis-gan",
        referrer: "LinkedIn",
        country: "ID",
        device: "mobile",
      });
      await repo.recordEvent({
        id: "mid-2",
        occurredAt: Date.parse("2026-12-10T08:05:00.000Z"),
        day: "2026-12-10",
        visitorHash: "v_mid_1",
        eventType: "event",
        eventName: "article_read",
        path: "/articles/nextjs-v16-sudah-rilis-gan",
        referrer: "LinkedIn",
        country: "ID",
        device: "mobile",
        meta: { slug: "nextjs-v16-sudah-rilis-gan", depth: 82, engagedSec: 45 },
      });

      // Today's event
      await repo.recordEvent({
        id: "today-1",
        occurredAt: Date.parse("2026-12-18T10:00:00.000Z"),
        day: "2026-12-18",
        visitorHash: "v_today_1",
        eventType: "pageview",
        eventName: "pageview",
        path: "/resume",
        referrer: "Direct",
        country: "SG",
        device: "desktop",
      });

      const now = new Date("2026-12-18T12:00:00.000Z");
      const result = await repo.rollupAndPrune({ retentionDays: 90, now });
      assert.equal(result.cutoffDay, "2026-09-19");
      assert.equal(result.rolledUpDays, 2); // 2026-09-01 & 2026-12-10
      assert.equal(result.prunedEvents, 1); // old-1 pruned

      const rawRemaining = fs.readFileSync(path.join(dir, "events.jsonl"), "utf8");
      assert.doesNotMatch(rawRemaining, /old-1/);
      assert.match(rawRemaining, /mid-1/);
      assert.match(rawRemaining, /today-1/);

      // Rollup file persisted long-term summary including 2026-09-01
      const rollups = JSON.parse(
        fs.readFileSync(path.join(dir, "daily-rollups.json"), "utf8"),
      ) as Array<{ day: string; pageviews: number }>;
      assert.equal(rollups.length, 2);
      assert.equal(rollups[0].day, "2026-09-01");
      assert.equal(rollups[0].pageviews, 1);

      // Summary for 30d reflects mid-1, mid-2, and today-1 accurately
      const summary = await repo.getSummary(30, {
        now,
        articleTitles: {
          "nextjs-v16-sudah-rilis-gan": "Next.js v16 Sudah Rilis, Gan!",
        },
      });
      assert.equal(summary.totals.pageviews, 2);
      assert.equal(summary.totals.visitors, 2);
      assert.equal(summary.totals.articleReads, 1);
      assert.equal(summary.topArticles[0]?.title, "Next.js v16 Sudah Rilis, Gan!");
      assert.equal(summary.topArticles[0]?.reads, 1);

      // Even if raw events for 2026-12-10 were pruned manually, rollup still serves the report!
      const shortRetention = await repo.rollupAndPrune({ retentionDays: 5, now });
      assert.equal(shortRetention.prunedEvents, 2);
      const afterShortPrune = await repo.getSummary(30, { now });
      assert.equal(afterShortPrune.totals.pageviews, 2);
      assert.equal(afterShortPrune.totals.visitors, 2);
      assert.equal(afterShortPrune.totals.articleReads, 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("sends parameterized D1 HTTP REST queries with Bearer token", async () => {
    const calls: Array<{ url: string; auth: string | null; sql: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const headers = new Headers(init?.headers);
      const body = JSON.parse(String(init?.body || "{}")) as { sql: string };
      calls.push({
        url,
        auth: headers.get("authorization"),
        sql: body.sql,
      });
      return new Response(
        JSON.stringify({
          success: true,
          result: [{ success: true, results: [], meta: { changes: 1 } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const d1 = new CloudflareD1AnalyticsRepository(
      {
        accountId: "acc_test",
        databaseId: "db_test",
        apiToken: "tok_secret_personal",
      },
      { fetchImpl: mockFetch },
    );

    await d1.recordEvent({
      id: "ev-1",
      occurredAt: Date.parse("2026-12-18T10:00:00.000Z"),
      day: "2026-12-18",
      visitorHash: "hash123",
      eventType: "pageview",
      eventName: "pageview",
      path: "/",
      referrer: "Direct",
      country: "ID",
      device: "desktop",
    });

    assert.equal(calls.length, 1);
    assert.equal(
      calls[0].url,
      "https://api.cloudflare.com/client/v4/accounts/acc_test/d1/database/db_test/query",
    );
    assert.equal(calls[0].auth, "Bearer tok_secret_personal");
    assert.match(calls[0].sql, /INSERT INTO analytics_events/);
  });

  it("enforces D1 fetch timeouts (3s writes / 8s reads) and handles invalid JSON cleanly", async () => {
    assert.equal(D1_WRITE_TIMEOUT_MS, 3_000);
    assert.equal(D1_READ_TIMEOUT_MS, 8_000);

    // 1. Non-JSON response throws a clean error instead of SyntaxError leak
    const htmlFetch: typeof fetch = async (_input, init) => {
      assert.ok(init?.signal instanceof AbortSignal);
      return new Response("<html>502 Bad Gateway</html>", {
        status: 502,
        headers: { "Content-Type": "text/html" },
      });
    };

    const d1Html = new CloudflareD1AnalyticsRepository(
      { accountId: "acc", databaseId: "db", apiToken: "tok" },
      { fetchImpl: htmlFetch },
    );

    await assert.rejects(
      () =>
        d1Html.recordEvent({
          id: "ev-html",
          occurredAt: Date.parse("2026-12-18T10:00:00.000Z"),
          day: "2026-12-18",
          visitorHash: "hash123",
          eventType: "pageview",
          eventName: "pageview",
          path: "/",
          referrer: "Direct",
          country: "ID",
          device: "desktop",
        }),
      /Cloudflare D1 query failed: invalid JSON response \(HTTP 502\)/,
    );

    // 2. Hanging fetch aborts via AbortSignal.timeout
    const hangingFetch: typeof fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error("Missing AbortSignal"));
          return;
        }
        if (signal.aborted) {
          reject(signal.reason);
          return;
        }
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
      });

    const d1Timeout = new CloudflareD1AnalyticsRepository(
      { accountId: "acc", databaseId: "db", apiToken: "tok" },
      { fetchImpl: hangingFetch, writeTimeoutMs: 25, readTimeoutMs: 25 },
    );

    await assert.rejects(
      () =>
        d1Timeout.recordEvent({
          id: "ev-timeout",
          occurredAt: Date.parse("2026-12-18T10:00:00.000Z"),
          day: "2026-12-18",
          visitorHash: "hash123",
          eventType: "pageview",
          eventName: "pageview",
          path: "/",
          referrer: "Direct",
          country: "ID",
          device: "desktop",
        }),
      (err: unknown) =>
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError"),
    );
  });

  it("falls back gracefully to UnconfiguredAnalyticsRepository in production without D1 creds", async () => {
    const repo = getAnalyticsRepository({ NODE_ENV: "production" });
    assert.equal(repo instanceof UnconfiguredAnalyticsRepository, true);
    assert.equal(repo.isConfigured(), false);

    const report = await repo.getSummary(30);
    assert.equal(report.configured, false);
    assert.equal(report.driver, "unconfigured");
    assert.equal(report.series.length, 30);

    const collectRes = await handleCollectRequest(
      makeCollectRequest({ type: "pageview", path: "/" }),
      { repository: repo, env: { NODE_ENV: "production" }, rateLimiter: new HashedClientRateLimiter() },
    );
    assert.equal(collectRes.status, 204);
    assert.equal(collectRes.headers.get("x-analytics-ignored"), "unconfigured");
  });
});

describe("Studio GET /api/studio/analytics auth guard & layout coexistence", () => {
  const SECRET = "b".repeat(64);

  function withStudioEnv<T>(fn: () => Promise<T>): Promise<T> {
    const env = process.env as Record<string, string | undefined>;
    const keys = [
      "NODE_ENV",
      "STUDIO_SESSION_SECRET",
      "STUDIO_ALLOWED_GITHUB_ID",
      "STUDIO_ALLOWED_GITHUB_LOGIN",
      "STUDIO_GITHUB_TOKEN",
    ] as const;
    const prev: Record<string, string | undefined> = {};
    for (const k of keys) prev[k] = env[k];

    env.NODE_ENV = "production";
    env.STUDIO_SESSION_SECRET = SECRET;
    env.STUDIO_ALLOWED_GITHUB_ID = "55150659";
    env.STUDIO_ALLOWED_GITHUB_LOGIN = "HiRahmatDev";
    env.STUDIO_GITHUB_TOKEN = "ghp_test_token";

    return fn().finally(() => {
      for (const k of keys) {
        if (prev[k] === undefined) delete env[k];
        else env[k] = prev[k];
      }
    });
  }

  it("enforces host isolation (404), GitHub OAuth session (401), range validation (400), and serves authenticated reports (200)", async () => {
    const dir = createTempAnalyticsDir("studio-api");
    try {
      const repo = new LocalJsonlAnalyticsRepository(dir);
      await repo.recordEvent({
        id: "s-1",
        occurredAt: Date.parse("2026-12-18T09:00:00.000Z"),
        day: "2026-12-18",
        visitorHash: "v_studio_test",
        eventType: "pageview",
        eventName: "pageview",
        path: "/",
        referrer: "LinkedIn",
        country: "ID",
        device: "desktop",
      });

      await withStudioEnv(async () => {
        // 1. Public host -> 404
        const publicReq = new NextRequest(
          "https://hirahmat.dev/api/studio/analytics?range=7",
          { headers: { host: "hirahmat.dev" } },
        );
        const publicRes = await handleStudioAnalyticsRequest(publicReq, {
          repository: repo,
        });
        assert.equal(publicRes.status, 404);

        // 2. Studio host without cookie -> 401
        const unauthReq = new NextRequest(
          "https://studio.hirahmat.dev/api/studio/analytics?range=7",
          { headers: { host: "studio.hirahmat.dev" } },
        );
        const unauthRes = await handleStudioAnalyticsRequest(unauthReq, {
          repository: repo,
        });
        assert.equal(unauthRes.status, 401);

        // 3. Valid session cookie + invalid range -> 400
        const now = Date.now();
        const token = encryptSessionToken(
          {
            githubId: 55150659,
            login: "HiRahmatDev",
            iat: now,
            exp: now + 60_000,
          },
          SECRET,
        );

        const badRangeReq = new NextRequest(
          "https://studio.hirahmat.dev/api/studio/analytics?range=365",
          {
            headers: {
              host: "studio.hirahmat.dev",
              cookie: `${SESSION_COOKIE_NAME}=${token}`,
            },
          },
        );
        const badRangeRes = await handleStudioAnalyticsRequest(badRangeReq, {
          repository: repo,
        });
        assert.equal(badRangeRes.status, 400);
        assert.equal(parseAnalyticsRange("365"), null);
        assert.equal(parseAnalyticsRange("7"), 7);
        assert.equal(parseAnalyticsRange(null), 30);

        // 4. Valid session cookie + valid range -> 200 with Studio security headers
        const okReq = new NextRequest(
          "https://studio.hirahmat.dev/api/studio/analytics?range=7",
          {
            headers: {
              host: "studio.hirahmat.dev",
              cookie: `${SESSION_COOKIE_NAME}=${token}`,
            },
          },
        );
        const okRes = await handleStudioAnalyticsRequest(okReq, {
          repository: repo,
          now: new Date("2026-12-18T12:00:00.000Z"),
        });
        assert.equal(okRes.status, 200);
        assert.equal(okRes.headers.get("x-robots-tag"), "noindex, nofollow");
        assert.equal(okRes.headers.get("x-frame-options"), "DENY");
        const data = (await okRes.json()) as {
          configured: boolean;
          rangeDays: number;
          totals: { visitors: number; pageviews: number };
        };
        assert.equal(data.configured, true);
        assert.equal(data.rangeDays, 7);
        assert.equal(data.totals.visitors, 1);
        assert.equal(data.totals.pageviews, 1);

        // 4b. Read-only Brain Bearer token auth (studio host only, timing-safe, >=32 chars)
        const brainToken = "brain_analytics_token_0123456789abcdef";
        const brainEnv = { STUDIO_BRAIN_API_TOKEN: brainToken };

        const bearerOkReq = new NextRequest(
          "https://studio.hirahmat.dev/api/studio/analytics?range=7",
          {
            headers: {
              host: "studio.hirahmat.dev",
              authorization: `Bearer ${brainToken}`,
            },
          },
        );
        const bearerOkRes = await handleStudioAnalyticsRequest(bearerOkReq, {
          repository: repo,
          now: new Date("2026-12-18T12:00:00.000Z"),
          env: brainEnv,
        });
        assert.equal(bearerOkRes.status, 200);
        const bearerData = (await bearerOkRes.json()) as {
          rangeDays: number;
          totals: { visitors: number; pageviews: number };
        };
        assert.equal(bearerData.rangeDays, 7);
        assert.equal(bearerData.totals.visitors, 1);

        // Public host with valid bearer token still returns 404
        const bearerPublicReq = new NextRequest(
          "https://hirahmat.dev/api/studio/analytics?range=7",
          {
            headers: {
              host: "hirahmat.dev",
              authorization: `Bearer ${brainToken}`,
            },
          },
        );
        const bearerPublicRes = await handleStudioAnalyticsRequest(bearerPublicReq, {
          repository: repo,
          env: brainEnv,
        });
        assert.equal(bearerPublicRes.status, 404);

        // Wrong or unconfigured/short token -> 401
        const bearerWrongReq = new NextRequest(
          "https://studio.hirahmat.dev/api/studio/analytics?range=7",
          {
            headers: {
              host: "studio.hirahmat.dev",
              authorization: "Bearer wrong_token_0123456789abcdefghijkl",
            },
          },
        );
        assert.equal(
          (
            await handleStudioAnalyticsRequest(bearerWrongReq, {
              repository: repo,
              env: brainEnv,
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await handleStudioAnalyticsRequest(bearerOkReq, {
              repository: repo,
              env: { STUDIO_BRAIN_API_TOKEN: "too-short" },
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await handleStudioAnalyticsRequest(bearerOkReq, {
              repository: repo,
              env: {},
            })
          ).status,
          401,
        );

        // 5. Repository failure returns fixed generic error (never leaks raw D1/internal error text)
        const failingRepo = {
          driver: "d1" as const,
          isConfigured: () => true,
          recordEvent: async () => {},
          getSummary: async () => {
            throw new Error("Cloudflare D1 internal secret SQL error: account_xyz");
          },
          rollupAndPrune: async () => ({
            rolledUpDays: 0,
            prunedEvents: 0,
            cutoffDay: "2026-09-19",
          }),
        };
        const origConsoleError = console.error;
        let loggedError = false;
        console.error = () => {
          loggedError = true;
        };
        try {
          const errRes = await handleStudioAnalyticsRequest(okReq, {
            repository: failingRepo,
          });
          assert.equal(errRes.status, 500);
          const errBody = (await errRes.json()) as { error: string };
          assert.equal(errBody.error, "Failed to load analytics report");
          assert.equal(loggedError, true);
        } finally {
          console.error = origConsoleError;
        }
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps Vercel Analytics & Speed Insights running in parallel on EN, ID & lab layouts and excludes Studio from tracking", () => {
    const mainLayout = fs.readFileSync(
      path.join(process.cwd(), "app/(main)/layout.tsx"),
      "utf8",
    );
    const idLayout = fs.readFileSync(
      path.join(process.cwd(), "app/(id)/layout.tsx"),
      "utf8",
    );
    const mainSiteShell = fs.readFileSync(
      path.join(process.cwd(), "app/(main)/components/MainSiteShell.tsx"),
      "utf8",
    );
    const documentShell = fs.readFileSync(
      path.join(process.cwd(), "app/components/DocumentShell.tsx"),
      "utf8",
    );
    const labLayout = fs.readFileSync(
      path.join(process.cwd(), "app/lab/layout.tsx"),
      "utf8",
    );
    const studioLayout = fs.readFileSync(
      path.join(process.cwd(), "app/studio/layout.tsx"),
      "utf8",
    );
    const publicTelemetry = fs.readFileSync(
      path.join(process.cwd(), "app/components/PublicTelemetry.tsx"),
      "utf8",
    );

    assert.match(mainLayout, /<MainSiteShell\b/);
    assert.match(idLayout, /<MainSiteShell\b/);

    assert.match(mainSiteShell, /<PublicTelemetry\b/);
    assert.match(labLayout, /<PublicTelemetry\b/);

    assert.match(publicTelemetry, /<Analytics\b/);
    assert.match(publicTelemetry, /<SpeedInsights\b/);
    assert.match(publicTelemetry, /<AnalyticsTracker\b/);
    assert.match(publicTelemetry, /isTelemetryHostAllowed/);

    assert.doesNotMatch(documentShell, /AnalyticsTracker|PublicTelemetry/);
    assert.doesNotMatch(studioLayout, /AnalyticsTracker|PublicTelemetry/);
  });

  it("supports localized EN/ID paths and leaves /api/collect & /api/studio/analytics outside locale redirects", () => {
    assert.equal(normalizeTrackedPath("/id"), "/id");
    assert.equal(normalizeTrackedPath("/id/"), "/id");
    assert.equal(
      normalizeTrackedPath("/id/articles/hello-world"),
      "/id/articles/hello-world",
    );
    assert.equal(normalizeTrackedPath("/id/resume"), "/id/resume");

    assert.equal(
      resolveLocaleRedirect({
        pathname: "/api/collect",
        search: "",
        cookieLocale: "id",
      }),
      null,
    );
    assert.equal(
      resolveLocaleRedirect({
        pathname: "/api/studio/analytics",
        search: "?range=30",
        cookieLocale: "id",
      }),
      null,
    );
  });
});
