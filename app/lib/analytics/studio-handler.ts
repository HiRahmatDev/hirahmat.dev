import type { NextRequest, NextResponse } from "next/server";

import { contentRepo } from "@/app/lib/content";
import { requireStudioSession, studioJson } from "@/app/lib/studio/api-helpers";

import { getAnalyticsRepository } from "./index";
import type { AnalyticsRepository } from "./repository";
import type { AnalyticsRangeDays } from "./types";

const VALID_RANGES = new Set<number>([7, 30, 90]);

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
}

export async function handleStudioAnalyticsRequest(
  request: NextRequest,
  deps: StudioAnalyticsHandlerDeps = {},
): Promise<NextResponse> {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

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
