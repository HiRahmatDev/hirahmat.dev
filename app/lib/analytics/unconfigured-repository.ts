import {
  buildEmptyDashboardReport,
  type AnalyticsRepository,
  type AnalyticsRollupOptions,
  type AnalyticsSummaryOptions,
} from "./repository";
import { shiftUtcDay, toUtcDay } from "./privacy";
import {
  ANALYTICS_RETENTION_DAYS,
  type AnalyticsDashboardReport,
  type AnalyticsRangeDays,
  type AnalyticsRollupResult,
  type AnalyticsStoredEvent,
} from "./types";

/**
 * Safe fallback used in production when Cloudflare D1 env vars are not set yet.
 * Never crashes Studio or public pages; renders a graceful unconfigured state.
 */
export class UnconfiguredAnalyticsRepository implements AnalyticsRepository {
  readonly driver = "unconfigured" as const;

  isConfigured(): boolean {
    return false;
  }

  async recordEvent(_event: AnalyticsStoredEvent): Promise<void> {
    // Intentional no-op until D1 credentials are configured in production.
  }

  async getSummary(
    rangeDays: AnalyticsRangeDays,
    options?: AnalyticsSummaryOptions,
  ): Promise<AnalyticsDashboardReport> {
    return buildEmptyDashboardReport({
      configured: false,
      driver: this.driver,
      rangeDays,
      now: options?.now,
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
    return {
      rolledUpDays: 0,
      prunedEvents: 0,
      cutoffDay: shiftUtcDay(toUtcDay(now), -retentionDays),
    };
  }
}
