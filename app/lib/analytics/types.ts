export const ANALYTICS_RETENTION_DAYS = 90;

export const ANALYTICS_RANGE_DAYS = [7, 30, 90] as const;
export type AnalyticsRangeDays = (typeof ANALYTICS_RANGE_DAYS)[number];

export const ANALYTICS_EVENT_NAMES = [
  "whatsapp_click",
  "contact_open",
  "resume_view",
  "resume_print",
  "linkedin_click",
  "outbound_click",
  "article_read",
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENT_NAMES)[number];

export const ANALYTICS_DEVICE_TYPES = ["desktop", "mobile", "tablet"] as const;
export type AnalyticsDeviceType = (typeof ANALYTICS_DEVICE_TYPES)[number];

export type AnalyticsEventType = "pageview" | "event";

export type AnalyticsDriver = "d1" | "local-jsonl" | "unconfigured";

export interface AnalyticsEventMeta {
  target?: string;
  location?: string;
  slug?: string;
  lang?: "id" | "en";
  depth?: number;
  engagedSec?: number;
}

export interface CollectPayload {
  type: AnalyticsEventType;
  path: string;
  name?: AnalyticsEventName;
  referrer?: string;
  source?: string;
  meta?: AnalyticsEventMeta;
}

export interface ValidatedCollectPayload {
  type: AnalyticsEventType;
  name: "pageview" | AnalyticsEventName;
  path: string;
  referrer: string;
  meta?: AnalyticsEventMeta;
}

/**
 * Stored raw event row. Contains zero PII:
 * - No raw IP address
 * - No raw User-Agent string
 * - No cookies or persistent cross-day visitor identifiers
 */
export interface AnalyticsStoredEvent {
  id: string;
  occurredAt: number;
  day: string; // UTC YYYY-MM-DD
  visitorHash: string;
  eventType: AnalyticsEventType;
  eventName: "pageview" | AnalyticsEventName;
  path: string;
  referrer: string;
  country: string;
  device: AnalyticsDeviceType;
  meta?: AnalyticsEventMeta;
}

export interface AnalyticsDailyRollupRecord {
  day: string;
  pageviews: number;
  uniqueVisitors: number;
  eventsCount: number;
  paths: Array<{ path: string; pageviews: number; uniqueVisitors: number }>;
  referrers: Array<{ referrer: string; visits: number; uniqueVisitors: number }>;
  countries: Array<{ country: string; visits: number; uniqueVisitors: number }>;
  devices: Array<{
    device: AnalyticsDeviceType;
    visits: number;
    uniqueVisitors: number;
  }>;
  events: Array<{
    eventName: AnalyticsEventName;
    count: number;
    uniqueVisitors: number;
  }>;
  updatedAt: number;
}

export interface AnalyticsRollupResult {
  rolledUpDays: number;
  prunedEvents: number;
  cutoffDay: string;
}

export interface AnalyticsDayPoint {
  day: string;
  visitors: number;
  pageviews: number;
}

export interface AnalyticsPageStat {
  path: string;
  pageviews: number;
  visitors: number;
}

export interface AnalyticsArticleStat {
  slug: string;
  path: string;
  title: string;
  pageviews: number;
  visitors: number;
  reads: number;
}

export interface AnalyticsSourceStat {
  source: string;
  visits: number;
  visitors: number;
}

export interface AnalyticsCountryStat {
  code: string;
  visits: number;
  visitors: number;
}

export interface AnalyticsDeviceStat {
  device: AnalyticsDeviceType;
  visits: number;
  visitors: number;
}

export interface AnalyticsConversionStat {
  name: AnalyticsEventName;
  count: number;
  visitors: number;
}

export interface AnalyticsDashboardReport {
  configured: boolean;
  driver: AnalyticsDriver;
  rangeDays: AnalyticsRangeDays;
  generatedAt: string;
  retentionDays: number;
  totals: {
    visitors: number;
    pageviews: number;
    events: number;
    articleReads: number;
    viewsPerVisitor: number;
  };
  series: AnalyticsDayPoint[];
  topPages: AnalyticsPageStat[];
  topArticles: AnalyticsArticleStat[];
  referrers: AnalyticsSourceStat[];
  countries: AnalyticsCountryStat[];
  devices: AnalyticsDeviceStat[];
  conversions: AnalyticsConversionStat[];
}
