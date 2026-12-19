import { shiftUtcDay, toUtcDay } from "./privacy";
import {
  buildDayWindow,
  buildReportFromEventsAndRollups,
  type AnalyticsRepository,
  type AnalyticsRollupOptions,
  type AnalyticsSummaryOptions,
} from "./repository";
import {
  ANALYTICS_RETENTION_DAYS,
  type AnalyticsDailyRollupRecord,
  type AnalyticsDashboardReport,
  type AnalyticsDeviceType,
  type AnalyticsEventMeta,
  type AnalyticsEventName,
  type AnalyticsRangeDays,
  type AnalyticsRollupResult,
  type AnalyticsStoredEvent,
} from "./types";

export const D1_WRITE_TIMEOUT_MS = 3_000;
export const D1_READ_TIMEOUT_MS = 8_000;

export interface CloudflareD1Config {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

export function getCloudflareD1Config(
  env: Record<string, string | undefined> = process.env,
): CloudflareD1Config | null {
  const accountId = env.ANALYTICS_D1_ACCOUNT_ID?.trim() || "";
  const databaseId = env.ANALYTICS_D1_DATABASE_ID?.trim() || "";
  const apiToken = env.ANALYTICS_D1_API_TOKEN?.trim() || "";

  if (!accountId || !databaseId || !apiToken) {
    return null;
  }

  return { accountId, databaseId, apiToken };
}

interface D1QueryResult<T> {
  success: boolean;
  results?: T[];
  meta?: {
    changes?: number;
  };
}

interface D1ApiResponse<T> {
  success: boolean;
  errors?: Array<{ code?: number; message?: string }>;
  result?: Array<D1QueryResult<T>>;
}

interface RawEventRow {
  id: string;
  occurred_at: number;
  day: string;
  visitor_hash: string;
  event_type: "pageview" | "event";
  event_name: "pageview" | AnalyticsEventName;
  path: string;
  referrer: string;
  country: string;
  device: AnalyticsDeviceType;
  meta_json: string | null;
}

interface DailySummaryRow {
  day: string;
  pageviews: number;
  unique_visitors: number;
  events_count: number;
  updated_at: number;
}

interface DailyPathRow {
  day: string;
  path: string;
  pageviews: number;
  unique_visitors: number;
}

interface DailyReferrerRow {
  day: string;
  referrer: string;
  visits: number;
  unique_visitors: number;
}

interface DailyCountryRow {
  day: string;
  country: string;
  visits: number;
  unique_visitors: number;
}

interface DailyDeviceRow {
  day: string;
  device: AnalyticsDeviceType;
  visits: number;
  unique_visitors: number;
}

interface DailyEventRow {
  day: string;
  event_name: AnalyticsEventName;
  count: number;
  unique_visitors: number;
}

/**
 * Cloudflare D1 HTTP REST adapter for first-party analytics.
 * Uses strictly server-side credentials under Rahmat's personal Cloudflare account:
 * - ANALYTICS_D1_ACCOUNT_ID
 * - ANALYTICS_D1_DATABASE_ID
 * - ANALYTICS_D1_API_TOKEN
 */
export class CloudflareD1AnalyticsRepository implements AnalyticsRepository {
  readonly driver = "d1" as const;
  private readonly config: CloudflareD1Config;
  private readonly fetchImpl: typeof fetch;
  private readonly writeTimeoutMs: number;
  private readonly readTimeoutMs: number;

  constructor(
    config: CloudflareD1Config,
    options?: {
      fetchImpl?: typeof fetch;
      writeTimeoutMs?: number;
      readTimeoutMs?: number;
    },
  ) {
    this.config = config;
    this.fetchImpl = options?.fetchImpl ?? globalThis.fetch;
    this.writeTimeoutMs = options?.writeTimeoutMs ?? D1_WRITE_TIMEOUT_MS;
    this.readTimeoutMs = options?.readTimeoutMs ?? D1_READ_TIMEOUT_MS;
  }

  isConfigured(): boolean {
    return true;
  }

  private get endpoint(): string {
    return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
      this.config.accountId,
    )}/d1/database/${encodeURIComponent(this.config.databaseId)}/query`;
  }

  private async query<T = Record<string, unknown>>(
    sql: string,
    params: Array<string | number | null> = [],
    timeoutMs: number = this.readTimeoutMs,
  ): Promise<{ results: T[]; changes: number }> {
    const response = await this.fetchImpl(this.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    let json: D1ApiResponse<T>;
    try {
      json = (await response.json()) as D1ApiResponse<T>;
    } catch {
      throw new Error(
        `Cloudflare D1 query failed: invalid JSON response (HTTP ${response.status})`,
      );
    }

    if (!json || typeof json !== "object") {
      throw new Error(
        `Cloudflare D1 query failed: malformed response (HTTP ${response.status})`,
      );
    }

    if (!response.ok || !json.success) {
      const detail =
        json.errors?.map((e) => e.message).filter(Boolean).join("; ") ||
        `HTTP ${response.status}`;
      throw new Error(`Cloudflare D1 query failed: ${detail}`);
    }

    const first = json.result?.[0];
    return {
      results: first?.results ?? [],
      changes: first?.meta?.changes ?? 0,
    };
  }

  async recordEvent(event: AnalyticsStoredEvent): Promise<void> {
    await this.query(
      `INSERT INTO analytics_events (
        id, occurred_at, day, visitor_hash, event_type, event_name,
        path, referrer, country, device, meta_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        event.id,
        event.occurredAt,
        event.day,
        event.visitorHash,
        event.eventType,
        event.eventName,
        event.path,
        event.referrer,
        event.country,
        event.device,
        event.meta ? JSON.stringify(event.meta) : null,
      ],
      this.writeTimeoutMs,
    );
  }

  async getSummary(
    rangeDays: AnalyticsRangeDays,
    options?: AnalyticsSummaryOptions,
  ): Promise<AnalyticsDashboardReport> {
    const now = options?.now ?? new Date();
    const days = buildDayWindow(rangeDays, now);
    const startDay = days[0];
    const endDay = days[days.length - 1];

    const [
      rawResult,
      summaryResult,
      pathsResult,
      refsResult,
      countriesResult,
      devicesResult,
      eventsResult,
    ] = await Promise.all([
      this.query<RawEventRow>(
        `SELECT id, occurred_at, day, visitor_hash, event_type, event_name,
                path, referrer, country, device, meta_json
         FROM analytics_events
         WHERE day >= ? AND day <= ?
         ORDER BY occurred_at ASC`,
        [startDay, endDay],
      ),
      this.query<DailySummaryRow>(
        `SELECT day, pageviews, unique_visitors, events_count, updated_at
         FROM analytics_daily_summary
         WHERE day >= ? AND day <= ?`,
        [startDay, endDay],
      ),
      this.query<DailyPathRow>(
        `SELECT day, path, pageviews, unique_visitors
         FROM analytics_daily_paths
         WHERE day >= ? AND day <= ?`,
        [startDay, endDay],
      ),
      this.query<DailyReferrerRow>(
        `SELECT day, referrer, visits, unique_visitors
         FROM analytics_daily_referrers
         WHERE day >= ? AND day <= ?`,
        [startDay, endDay],
      ),
      this.query<DailyCountryRow>(
        `SELECT day, country, visits, unique_visitors
         FROM analytics_daily_countries
         WHERE day >= ? AND day <= ?`,
        [startDay, endDay],
      ),
      this.query<DailyDeviceRow>(
        `SELECT day, device, visits, unique_visitors
         FROM analytics_daily_devices
         WHERE day >= ? AND day <= ?`,
        [startDay, endDay],
      ),
      this.query<DailyEventRow>(
        `SELECT day, event_name, count, unique_visitors
         FROM analytics_daily_events
         WHERE day >= ? AND day <= ?`,
        [startDay, endDay],
      ),
    ]);

    const events: AnalyticsStoredEvent[] = rawResult.results.map((row) => {
      let meta: AnalyticsEventMeta | undefined;
      if (row.meta_json) {
        try {
          meta = JSON.parse(row.meta_json) as AnalyticsEventMeta;
        } catch {
          meta = undefined;
        }
      }
      return {
        id: row.id,
        occurredAt: Number(row.occurred_at),
        day: row.day,
        visitorHash: row.visitor_hash,
        eventType: row.event_type,
        eventName: row.event_name,
        path: row.path,
        referrer: row.referrer,
        country: row.country,
        device: row.device,
        ...(meta ? { meta } : {}),
      };
    });

    const rollupMap = new Map<string, AnalyticsDailyRollupRecord>();
    for (const row of summaryResult.results) {
      rollupMap.set(row.day, {
        day: row.day,
        pageviews: Number(row.pageviews),
        uniqueVisitors: Number(row.unique_visitors),
        eventsCount: Number(row.events_count),
        paths: [],
        referrers: [],
        countries: [],
        devices: [],
        events: [],
        updatedAt: Number(row.updated_at),
      });
    }

    for (const row of pathsResult.results) {
      rollupMap.get(row.day)?.paths.push({
        path: row.path,
        pageviews: Number(row.pageviews),
        uniqueVisitors: Number(row.unique_visitors),
      });
    }
    for (const row of refsResult.results) {
      rollupMap.get(row.day)?.referrers.push({
        referrer: row.referrer,
        visits: Number(row.visits),
        uniqueVisitors: Number(row.unique_visitors),
      });
    }
    for (const row of countriesResult.results) {
      rollupMap.get(row.day)?.countries.push({
        country: row.country,
        visits: Number(row.visits),
        uniqueVisitors: Number(row.unique_visitors),
      });
    }
    for (const row of devicesResult.results) {
      rollupMap.get(row.day)?.devices.push({
        device: row.device,
        visits: Number(row.visits),
        uniqueVisitors: Number(row.unique_visitors),
      });
    }
    for (const row of eventsResult.results) {
      rollupMap.get(row.day)?.events.push({
        eventName: row.event_name,
        count: Number(row.count),
        uniqueVisitors: Number(row.unique_visitors),
      });
    }

    return buildReportFromEventsAndRollups({
      driver: this.driver,
      rangeDays,
      events,
      rollups: Array.from(rollupMap.values()),
      now,
      articleTitles: options?.articleTitles,
    });
  }

  async rollupAndPrune(
    options?: AnalyticsRollupOptions,
  ): Promise<AnalyticsRollupResult> {
    const now = options?.now ?? new Date();
    const retentionDays = Math.max(
      1,
      options?.retentionDays ?? ANALYTICS_RETENTION_DAYS,
    );
    const today = toUtcDay(now);
    const cutoffDay = shiftUtcDay(today, -retentionDays);
    const nowMs = now.getTime();

    const daysResult = await this.query<{ day: string }>(
      `SELECT DISTINCT day FROM analytics_events WHERE day < ? ORDER BY day ASC`,
      [today],
    );

    const daysToRollup = daysResult.results.map((r) => r.day);

    for (const day of daysToRollup) {
      await this.query(
        `INSERT OR REPLACE INTO analytics_daily_summary (day, pageviews, unique_visitors, events_count, updated_at)
         SELECT
           day,
           SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
           COUNT(DISTINCT visitor_hash) AS unique_visitors,
           SUM(CASE WHEN event_type = 'event' THEN 1 ELSE 0 END) AS events_count,
           ? AS updated_at
         FROM analytics_events
         WHERE day = ?
         GROUP BY day`,
        [nowMs, day],
        this.writeTimeoutMs,
      );

      await this.query(
        `INSERT OR REPLACE INTO analytics_daily_paths (day, path, pageviews, unique_visitors)
         SELECT day, path, COUNT(*) AS pageviews, COUNT(DISTINCT visitor_hash) AS unique_visitors
         FROM analytics_events
         WHERE day = ? AND event_type = 'pageview'
         GROUP BY day, path`,
        [day],
        this.writeTimeoutMs,
      );

      await this.query(
        `INSERT OR REPLACE INTO analytics_daily_referrers (day, referrer, visits, unique_visitors)
         SELECT day, referrer, COUNT(*) AS visits, COUNT(DISTINCT visitor_hash) AS unique_visitors
         FROM analytics_events
         WHERE day = ? AND event_type = 'pageview'
         GROUP BY day, referrer`,
        [day],
        this.writeTimeoutMs,
      );

      await this.query(
        `INSERT OR REPLACE INTO analytics_daily_countries (day, country, visits, unique_visitors)
         SELECT day, country, COUNT(*) AS visits, COUNT(DISTINCT visitor_hash) AS unique_visitors
         FROM analytics_events
         WHERE day = ? AND event_type = 'pageview'
         GROUP BY day, country`,
        [day],
        this.writeTimeoutMs,
      );

      await this.query(
        `INSERT OR REPLACE INTO analytics_daily_devices (day, device, visits, unique_visitors)
         SELECT day, device, COUNT(*) AS visits, COUNT(DISTINCT visitor_hash) AS unique_visitors
         FROM analytics_events
         WHERE day = ? AND event_type = 'pageview'
         GROUP BY day, device`,
        [day],
        this.writeTimeoutMs,
      );

      await this.query(
        `INSERT OR REPLACE INTO analytics_daily_events (day, event_name, count, unique_visitors)
         SELECT day, event_name, COUNT(*) AS count, COUNT(DISTINCT visitor_hash) AS unique_visitors
         FROM analytics_events
         WHERE day = ? AND event_type = 'event'
         GROUP BY day, event_name`,
        [day],
        this.writeTimeoutMs,
      );
    }

    const pruned = await this.query(
      `DELETE FROM analytics_events WHERE day < ?`,
      [cutoffDay],
      this.writeTimeoutMs,
    );

    return {
      rolledUpDays: daysToRollup.length,
      prunedEvents: pruned.changes,
      cutoffDay,
    };
  }
}
