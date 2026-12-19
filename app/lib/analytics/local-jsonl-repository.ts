import fs from "node:fs/promises";
import path from "node:path";

import { shiftUtcDay, toUtcDay } from "./privacy";
import {
  buildDailyRollupForDay,
  buildReportFromEventsAndRollups,
  type AnalyticsRepository,
  type AnalyticsRollupOptions,
  type AnalyticsSummaryOptions,
} from "./repository";
import {
  ANALYTICS_RETENTION_DAYS,
  type AnalyticsDailyRollupRecord,
  type AnalyticsDashboardReport,
  type AnalyticsRangeDays,
  type AnalyticsRollupResult,
  type AnalyticsStoredEvent,
} from "./types";

const EVENTS_FILENAME = "events.jsonl";
const ROLLUPS_FILENAME = "daily-rollups.json";

/**
 * Local JSONL + daily rollups analytics repository for development,
 * automated tests, and local production verification without cloud credentials.
 */
export class LocalJsonlAnalyticsRepository implements AnalyticsRepository {
  readonly driver = "local-jsonl" as const;
  private readonly dataDir: string;

  constructor(dataDir?: string) {
    this.dataDir =
      dataDir ||
      process.env.ANALYTICS_LOCAL_DIR?.trim() ||
      path.join(process.cwd(), ".analytics-local");
  }

  isConfigured(): boolean {
    return true;
  }

  private get eventsPath(): string {
    return path.join(this.dataDir, EVENTS_FILENAME);
  }

  private get rollupsPath(): string {
    return path.join(this.dataDir, ROLLUPS_FILENAME);
  }

  async recordEvent(event: AnalyticsStoredEvent): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const line = `${JSON.stringify(event)}\n`;
    await fs.appendFile(this.eventsPath, line, "utf8");
  }

  private async readEvents(): Promise<AnalyticsStoredEvent[]> {
    try {
      const content = await fs.readFile(this.eventsPath, "utf8");
      const events: AnalyticsStoredEvent[] = [];
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed) as AnalyticsStoredEvent;
          if (parsed && typeof parsed.day === "string" && typeof parsed.visitorHash === "string") {
            events.push(parsed);
          }
        } catch {
          // Ignore malformed line so a partial write never breaks reads
        }
      }
      return events;
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return [];
      }
      throw error;
    }
  }

  private async readRollups(): Promise<AnalyticsDailyRollupRecord[]> {
    try {
      const content = await fs.readFile(this.rollupsPath, "utf8");
      const parsed = JSON.parse(content) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed as AnalyticsDailyRollupRecord[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return [];
      }
      throw error;
    }
  }

  async getSummary(
    rangeDays: AnalyticsRangeDays,
    options?: AnalyticsSummaryOptions,
  ): Promise<AnalyticsDashboardReport> {
    const [events, rollups] = await Promise.all([
      this.readEvents(),
      this.readRollups(),
    ]);

    return buildReportFromEventsAndRollups({
      driver: this.driver,
      rangeDays,
      events,
      rollups,
      now: options?.now,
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

    const [events, existingRollups] = await Promise.all([
      this.readEvents(),
      this.readRollups(),
    ]);

    const byDay = new Map<string, AnalyticsStoredEvent[]>();
    const keptEvents: AnalyticsStoredEvent[] = [];
    let prunedEvents = 0;

    for (const ev of events) {
      const dayBucket = byDay.get(ev.day);
      if (dayBucket) dayBucket.push(ev);
      else byDay.set(ev.day, [ev]);

      if (ev.day < cutoffDay) {
        prunedEvents += 1;
      } else {
        keptEvents.push(ev);
      }
    }

    const rollupMap = new Map<string, AnalyticsDailyRollupRecord>(
      existingRollups.map((r) => [r.day, r]),
    );

    let rolledUpDays = 0;
    for (const [day, dayEvents] of byDay.entries()) {
      // Roll up completed days (< today) into persistent daily aggregate store
      if (day < today) {
        rollupMap.set(day, buildDailyRollupForDay(day, dayEvents, now.getTime()));
        rolledUpDays += 1;
      }
    }

    await fs.mkdir(this.dataDir, { recursive: true });
    const sortedRollups = Array.from(rollupMap.values()).sort((a, b) =>
      a.day.localeCompare(b.day),
    );
    await fs.writeFile(
      this.rollupsPath,
      `${JSON.stringify(sortedRollups, null, 2)}\n`,
      "utf8",
    );

    if (prunedEvents > 0) {
      const nextJsonl = keptEvents.map((ev) => JSON.stringify(ev)).join("\n");
      await fs.writeFile(
        this.eventsPath,
        nextJsonl ? `${nextJsonl}\n` : "",
        "utf8",
      );
    }

    return {
      rolledUpDays,
      prunedEvents,
      cutoffDay,
    };
  }
}
