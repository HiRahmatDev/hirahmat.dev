import { shiftUtcDay, toUtcDay } from "./privacy";
import {
  ANALYTICS_DEVICE_TYPES,
  ANALYTICS_EVENT_NAMES,
  ANALYTICS_RETENTION_DAYS,
  type AnalyticsArticleStat,
  type AnalyticsConversionStat,
  type AnalyticsCountryStat,
  type AnalyticsDailyRollupRecord,
  type AnalyticsDashboardReport,
  type AnalyticsDeviceStat,
  type AnalyticsDeviceType,
  type AnalyticsDriver,
  type AnalyticsEventName,
  type AnalyticsPageStat,
  type AnalyticsRangeDays,
  type AnalyticsRollupResult,
  type AnalyticsSourceStat,
  type AnalyticsStoredEvent,
} from "./types";

export interface AnalyticsSummaryOptions {
  now?: Date;
  articleTitles?: Record<string, string>;
}

export interface AnalyticsRollupOptions {
  retentionDays?: number;
  now?: Date;
}

/**
 * Storage-agnostic analytics repository boundary (mirrors ContentRepository).
 *
 * - Production: CloudflareD1AnalyticsRepository (Cloudflare D1 HTTP REST API)
 * - Local dev / tests / verification: LocalJsonlAnalyticsRepository
 * - Production without D1 creds yet: UnconfiguredAnalyticsRepository (graceful empty state)
 */
export interface AnalyticsRepository {
  readonly driver: AnalyticsDriver;
  isConfigured(): boolean;
  recordEvent(event: AnalyticsStoredEvent): Promise<void>;
  getSummary(
    rangeDays: AnalyticsRangeDays,
    options?: AnalyticsSummaryOptions,
  ): Promise<AnalyticsDashboardReport>;
  rollupAndPrune(options?: AnalyticsRollupOptions): Promise<AnalyticsRollupResult>;
}

export function buildDayWindow(rangeDays: AnalyticsRangeDays, now = new Date()): string[] {
  const endDay = toUtcDay(now);
  const days: string[] = [];
  for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
    days.push(shiftUtcDay(endDay, -offset));
  }
  return days;
}

export function buildEmptyDashboardReport(input: {
  configured: boolean;
  driver: AnalyticsDriver;
  rangeDays: AnalyticsRangeDays;
  now?: Date;
}): AnalyticsDashboardReport {
  const now = input.now ?? new Date();
  const days = buildDayWindow(input.rangeDays, now);
  return {
    configured: input.configured,
    driver: input.driver,
    rangeDays: input.rangeDays,
    generatedAt: now.toISOString(),
    retentionDays: ANALYTICS_RETENTION_DAYS,
    totals: {
      visitors: 0,
      pageviews: 0,
      events: 0,
      articleReads: 0,
      viewsPerVisitor: 0,
    },
    series: days.map((day) => ({ day, visitors: 0, pageviews: 0 })),
    topPages: [],
    topArticles: [],
    referrers: [],
    countries: [],
    devices: ANALYTICS_DEVICE_TYPES.map((device) => ({
      device,
      visits: 0,
      visitors: 0,
    })),
    conversions: ANALYTICS_EVENT_NAMES.map((name) => ({
      name,
      count: 0,
      visitors: 0,
    })),
  };
}

/** Aggregates one UTC day's raw events into a long-term daily rollup record. */
export function buildDailyRollupForDay(
  day: string,
  events: AnalyticsStoredEvent[],
  updatedAt = Date.now(),
): AnalyticsDailyRollupRecord {
  const allVisitors = new Set<string>();
  let pageviews = 0;
  let eventsCount = 0;

  const pathMap = new Map<string, { count: number; visitors: Set<string> }>();
  const refMap = new Map<string, { count: number; visitors: Set<string> }>();
  const countryMap = new Map<string, { count: number; visitors: Set<string> }>();
  const deviceMap = new Map<
    AnalyticsDeviceType,
    { count: number; visitors: Set<string> }
  >();
  const eventMap = new Map<
    AnalyticsEventName,
    { count: number; visitors: Set<string> }
  >();

  for (const ev of events) {
    allVisitors.add(ev.visitorHash);

    if (ev.eventType === "pageview") {
      pageviews += 1;

      const p = pathMap.get(ev.path) ?? { count: 0, visitors: new Set() };
      p.count += 1;
      p.visitors.add(ev.visitorHash);
      pathMap.set(ev.path, p);

      const r = refMap.get(ev.referrer) ?? { count: 0, visitors: new Set() };
      r.count += 1;
      r.visitors.add(ev.visitorHash);
      refMap.set(ev.referrer, r);

      const c = countryMap.get(ev.country) ?? { count: 0, visitors: new Set() };
      c.count += 1;
      c.visitors.add(ev.visitorHash);
      countryMap.set(ev.country, c);

      const d = deviceMap.get(ev.device) ?? { count: 0, visitors: new Set() };
      d.count += 1;
      d.visitors.add(ev.visitorHash);
      deviceMap.set(ev.device, d);
    } else {
      eventsCount += 1;
      const evName = ev.eventName as AnalyticsEventName;
      const e = eventMap.get(evName) ?? { count: 0, visitors: new Set() };
      e.count += 1;
      e.visitors.add(ev.visitorHash);
      eventMap.set(evName, e);
    }
  }

  return {
    day,
    pageviews,
    uniqueVisitors: allVisitors.size,
    eventsCount,
    paths: Array.from(pathMap.entries()).map(([path, v]) => ({
      path,
      pageviews: v.count,
      uniqueVisitors: v.visitors.size,
    })),
    referrers: Array.from(refMap.entries()).map(([referrer, v]) => ({
      referrer,
      visits: v.count,
      uniqueVisitors: v.visitors.size,
    })),
    countries: Array.from(countryMap.entries()).map(([country, v]) => ({
      country,
      visits: v.count,
      uniqueVisitors: v.visitors.size,
    })),
    devices: Array.from(deviceMap.entries()).map(([device, v]) => ({
      device,
      visits: v.count,
      uniqueVisitors: v.visitors.size,
    })),
    events: Array.from(eventMap.entries()).map(([eventName, v]) => ({
      eventName,
      count: v.count,
      uniqueVisitors: v.visitors.size,
    })),
    updatedAt,
  };
}

function extractArticleSlugFromPath(pagePath: string): string | null {
  if (!pagePath.startsWith("/articles/")) return null;
  const rest = pagePath.slice("/articles/".length);
  if (!rest || rest.includes("/")) return null;
  return rest;
}

/**
 * Builds the Studio dashboard report from raw events in the window plus any
 * historical rolled-up days (used when older days were pruned from raw events).
 */
export function buildReportFromEventsAndRollups(input: {
  driver: AnalyticsDriver;
  rangeDays: AnalyticsRangeDays;
  events: AnalyticsStoredEvent[];
  rollups: AnalyticsDailyRollupRecord[];
  now?: Date;
  articleTitles?: Record<string, string>;
}): AnalyticsDashboardReport {
  const now = input.now ?? new Date();
  const days = buildDayWindow(input.rangeDays, now);
  const daySet = new Set(days);
  const articleTitles = input.articleTitles ?? {};

  const rawByDay = new Map<string, AnalyticsStoredEvent[]>();
  for (const ev of input.events) {
    if (!daySet.has(ev.day)) continue;
    const bucket = rawByDay.get(ev.day);
    if (bucket) bucket.push(ev);
    else rawByDay.set(ev.day, [ev]);
  }

  const rollupByDay = new Map<string, AnalyticsDailyRollupRecord>();
  for (const r of input.rollups) {
    if (daySet.has(r.day)) {
      rollupByDay.set(r.day, r);
    }
  }

  const series = days.map((day) => ({ day, visitors: 0, pageviews: 0 }));
  const seriesByDay = new Map(series.map((point) => [point.day, point]));

  let totalVisitors = 0;
  let totalPageviews = 0;
  let totalEvents = 0;
  let totalArticleReads = 0;

  const pageCounts = new Map<string, { pageviews: number; visitors: number }>();
  const articleReadCounts = new Map<string, number>();
  const refCounts = new Map<string, { visits: number; visitors: number }>();
  const countryCounts = new Map<string, { visits: number; visitors: number }>();
  const deviceCounts = new Map<
    AnalyticsDeviceType,
    { visits: number; visitors: number }
  >(ANALYTICS_DEVICE_TYPES.map((d) => [d, { visits: 0, visitors: 0 }]));
  const conversionCounts = new Map<
    AnalyticsEventName,
    { count: number; visitors: number }
  >(ANALYTICS_EVENT_NAMES.map((n) => [n, { count: 0, visitors: 0 }]));

  const addPair = <K,>(
    map: Map<K, { count?: number; pageviews?: number; visits?: number; visitors: number }>,
    key: K,
    primaryField: "count" | "pageviews" | "visits",
    primaryDelta: number,
    visitorsDelta: number,
  ) => {
    const existing = map.get(key);
    if (existing) {
      existing[primaryField] = (existing[primaryField] ?? 0) + primaryDelta;
      existing.visitors += visitorsDelta;
    } else {
      map.set(key, {
        [primaryField]: primaryDelta,
        visitors: visitorsDelta,
      });
    }
  };

  for (const day of days) {
    const rawEvents = rawByDay.get(day);
    if (rawEvents && rawEvents.length > 0) {
      const rollup = buildDailyRollupForDay(day, rawEvents, now.getTime());
      const point = seriesByDay.get(day)!;
      point.visitors = rollup.uniqueVisitors;
      point.pageviews = rollup.pageviews;

      totalVisitors += rollup.uniqueVisitors;
      totalPageviews += rollup.pageviews;
      totalEvents += rollup.eventsCount;

      for (const p of rollup.paths) {
        addPair(pageCounts, p.path, "pageviews", p.pageviews, p.uniqueVisitors);
      }
      for (const r of rollup.referrers) {
        addPair(refCounts, r.referrer, "visits", r.visits, r.uniqueVisitors);
      }
      for (const c of rollup.countries) {
        addPair(countryCounts, c.country, "visits", c.visits, c.uniqueVisitors);
      }
      for (const d of rollup.devices) {
        const cur = deviceCounts.get(d.device)!;
        cur.visits += d.visits;
        cur.visitors += d.uniqueVisitors;
      }
      for (const e of rollup.events) {
        const cur = conversionCounts.get(e.eventName);
        if (cur) {
          cur.count += e.count;
          cur.visitors += e.uniqueVisitors;
        }
        if (e.eventName === "article_read") {
          totalArticleReads += e.count;
        }
      }
      for (const ev of rawEvents) {
        if (ev.eventType === "event" && ev.eventName === "article_read") {
          const slug =
            ev.meta?.slug || extractArticleSlugFromPath(ev.path);
          if (slug) {
            articleReadCounts.set(slug, (articleReadCounts.get(slug) ?? 0) + 1);
          }
        }
      }
      continue;
    }

    const rollup = rollupByDay.get(day);
    if (!rollup) continue;

    const point = seriesByDay.get(day)!;
    point.visitors = rollup.uniqueVisitors;
    point.pageviews = rollup.pageviews;

    totalVisitors += rollup.uniqueVisitors;
    totalPageviews += rollup.pageviews;
    totalEvents += rollup.eventsCount;

    for (const p of rollup.paths) {
      addPair(pageCounts, p.path, "pageviews", p.pageviews, p.uniqueVisitors);
    }
    for (const r of rollup.referrers) {
      addPair(refCounts, r.referrer, "visits", r.visits, r.uniqueVisitors);
    }
    for (const c of rollup.countries) {
      addPair(countryCounts, c.country, "visits", c.visits, c.uniqueVisitors);
    }
    for (const d of rollup.devices) {
      const cur = deviceCounts.get(d.device);
      if (cur) {
        cur.visits += d.visits;
        cur.visitors += d.uniqueVisitors;
      }
    }
    for (const e of rollup.events) {
      const cur = conversionCounts.get(e.eventName);
      if (cur) {
        cur.count += e.count;
        cur.visitors += e.uniqueVisitors;
      }
      if (e.eventName === "article_read") {
        totalArticleReads += e.count;
      }
    }
  }

  const topPages: AnalyticsPageStat[] = Array.from(pageCounts.entries())
    .map(([path, stats]) => ({
      path,
      pageviews: stats.pageviews,
      visitors: stats.visitors,
    }))
    .sort((a, b) => b.pageviews - a.pageviews || b.visitors - a.visitors || a.path.localeCompare(b.path))
    .slice(0, 12);

  const articleSlugSet = new Set<string>();
  for (const path of pageCounts.keys()) {
    const slug = extractArticleSlugFromPath(path);
    if (slug) articleSlugSet.add(slug);
  }
  for (const slug of articleReadCounts.keys()) {
    articleSlugSet.add(slug);
  }

  const topArticles: AnalyticsArticleStat[] = Array.from(articleSlugSet)
    .map((slug) => {
      const articlePath = `/articles/${slug}`;
      const stats = pageCounts.get(articlePath) ?? { pageviews: 0, visitors: 0 };
      return {
        slug,
        path: articlePath,
        title: articleTitles[slug] || slug,
        pageviews: stats.pageviews,
        visitors: stats.visitors,
        reads: articleReadCounts.get(slug) ?? 0,
      };
    })
    .sort((a, b) => b.pageviews - a.pageviews || b.reads - a.reads || a.slug.localeCompare(b.slug))
    .slice(0, 10);

  const referrers: AnalyticsSourceStat[] = Array.from(refCounts.entries())
    .map(([source, stats]) => ({
      source,
      visits: stats.visits,
      visitors: stats.visitors,
    }))
    .sort((a, b) => b.visits - a.visits || b.visitors - a.visitors || a.source.localeCompare(b.source))
    .slice(0, 10);

  const countries: AnalyticsCountryStat[] = Array.from(countryCounts.entries())
    .map(([code, stats]) => ({
      code,
      visits: stats.visits,
      visitors: stats.visitors,
    }))
    .sort((a, b) => b.visits - a.visits || b.visitors - a.visitors || a.code.localeCompare(b.code))
    .slice(0, 10);

  const devices: AnalyticsDeviceStat[] = Array.from(deviceCounts.entries())
    .map(([device, stats]) => ({
      device,
      visits: stats.visits,
      visitors: stats.visitors,
    }))
    .sort((a, b) => b.visits - a.visits);

  const conversions: AnalyticsConversionStat[] = ANALYTICS_EVENT_NAMES.map(
    (name) => {
      const stats = conversionCounts.get(name) ?? { count: 0, visitors: 0 };
      return {
        name,
        count: stats.count,
        visitors: stats.visitors,
      };
    },
  );

  return {
    configured: true,
    driver: input.driver,
    rangeDays: input.rangeDays,
    generatedAt: now.toISOString(),
    retentionDays: ANALYTICS_RETENTION_DAYS,
    totals: {
      visitors: totalVisitors,
      pageviews: totalPageviews,
      events: totalEvents,
      articleReads: totalArticleReads,
      viewsPerVisitor:
        totalVisitors > 0
          ? Number((totalPageviews / totalVisitors).toFixed(2))
          : 0,
    },
    series,
    topPages,
    topArticles,
    referrers,
    countries,
    devices,
    conversions,
  };
}
