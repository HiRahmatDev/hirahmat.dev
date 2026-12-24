import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

import { contentRepo } from "@/app/lib/content";
import { requireStudioSession, studioJson } from "@/app/lib/studio/api-helpers";
import { isStudioAccessAllowedHost } from "@/app/lib/studio/security";

import { getAnalyticsRepository } from "./index";
import type { AnalyticsRepository } from "./repository";
import type { AnalyticsRangeDays } from "./types";

const VALID_RANGES = new Set<number>([7, 30, 90]);
const MIN_BRAIN_TOKEN_LENGTH = 32;

function timingSafeTokenEqual(provided: string, expected: string): boolean {
  const providedHash = crypto.createHash("sha256").update(provided, "utf8").digest();
  const expectedHash = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

export function verifyBrainAnalyticsBearer(
  authorizationHeader: string | null,
  env: Record<string, string | undefined> = process.env,
): "none" | "valid" | "invalid" {
  if (!authorizationHeader) return "none";

  const expected = env.STUDIO_BRAIN_API_TOKEN?.trim() || "";
  if (expected.length < MIN_BRAIN_TOKEN_LENGTH) {
    return "invalid";
  }

  const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader.trim());
  if (!match) return "invalid";

  return timingSafeTokenEqual(match[1], expected) ? "valid" : "invalid";
}

export function parseAnalyticsRange(
  rawRange: string | null | undefined,
): AnalyticsRangeDays | null {
  if (rawRange === null || rawRange === undefined || rawRange === "") {
    return 30;
  }
  if (!/^\d+$/.test(rawRange.trim())) {
    return null;
  }
  const num = Number(rawRange.trim());
  if (!VALID_RANGES.has(num)) {
    return null;
  }
  return num as AnalyticsRangeDays;
}

export interface StudioAnalyticsHandlerDeps {
  repository?: AnalyticsRepository;
  articleTitles?: Record<string, string>;
  now?: Date;
  env?: Record<string, string | undefined>;
}

export async function handleStudioAnalyticsRequest(
  request: NextRequest,
  deps: StudioAnalyticsHandlerDeps = {},
): Promise<NextResponse> {
  const host = request.headers.get("host");
  if (!isStudioAccessAllowedHost(host)) {
    return studioJson({ error: "Not found" }, { status: 404 });
  }

  const bearerCheck = verifyBrainAnalyticsBearer(
    request.headers.get("authorization"),
    deps.env ?? process.env,
  );
  if (bearerCheck === "invalid") {
    return studioJson({ error: "Unauthorized" }, { status: 401 });
  }
  if (bearerCheck === "none") {
    const auth = requireStudioSession(request);
    if (!auth.ok) return auth.response;
  }

  const rawRange = request.nextUrl.searchParams.get("range");
  const rangeDays = parseAnalyticsRange(rawRange);
  if (rangeDays === null) {
    return studioJson(
      { error: "Range must be 7, 30, or 90 days" },
      { status: 400 },
    );
  }

  let articleTitles = deps.articleTitles;
  if (!articleTitles) {
    articleTitles = {};
    try {
      const articles = await contentRepo.listArticles({ includeDrafts: true });
      for (const art of articles) {
        articleTitles[art.slug] = art.plainTitle || art.slug;
      }
    } catch {
      // Fall back to slug labels if article titles cannot be loaded
    }
  }

  const repository = deps.repository ?? getAnalyticsRepository();

  try {
    const report = await repository.getSummary(rangeDays, {
      now: deps.now,
      articleTitles,
    });
    return studioJson(report);
  } catch (error) {
    console.error("[studio/analytics] Failed to load analytics report:", error);
    return studioJson(
      { error: "Failed to load analytics report" },
      { status: 500 },
    );
  }
}
