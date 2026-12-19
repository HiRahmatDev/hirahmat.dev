-- First-party privacy-first analytics schema for hirahmat.dev (Cloudflare D1 / SQLite)
-- Raw events keep 90-day rolling retention; daily aggregate tables persist long-term.
-- Privacy invariant: NEVER store raw IP addresses, raw User-Agent strings, cookies, or raw daily salts.

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  occurred_at INTEGER NOT NULL,
  day TEXT NOT NULL,              -- UTC YYYY-MM-DD
  visitor_hash TEXT NOT NULL,     -- Daily-rotating salted SHA-256(IP + UA + site)
  event_type TEXT NOT NULL,       -- 'pageview' | 'event'
  event_name TEXT NOT NULL,       -- 'pageview' or allowlisted custom event
  path TEXT NOT NULL,             -- Normalized pathname without query/hash
  referrer TEXT NOT NULL,         -- Normalized referrer host or 'Direct'
  country TEXT NOT NULL,          -- ISO-3166-1 alpha-2 or 'Unknown'
  device TEXT NOT NULL,           -- 'desktop' | 'mobile' | 'tablet'
  meta_json TEXT                  -- Optional compact sanitized JSON metadata
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_day_type
  ON analytics_events (day, event_type);

CREATE INDEX IF NOT EXISTS idx_analytics_events_day_visitor
  ON analytics_events (day, visitor_hash);

CREATE INDEX IF NOT EXISTS idx_analytics_events_day_path
  ON analytics_events (day, path);

CREATE INDEX IF NOT EXISTS idx_analytics_events_day_name
  ON analytics_events (day, event_name);

CREATE INDEX IF NOT EXISTS idx_analytics_events_occurred_at
  ON analytics_events (occurred_at);

-- Long-term daily aggregates (retained beyond 90-day raw event purge)

CREATE TABLE IF NOT EXISTS analytics_daily_summary (
  day TEXT PRIMARY KEY,
  pageviews INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  events_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS analytics_daily_paths (
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  pageviews INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
);

CREATE TABLE IF NOT EXISTS analytics_daily_referrers (
  day TEXT NOT NULL,
  referrer TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, referrer)
);

CREATE TABLE IF NOT EXISTS analytics_daily_countries (
  day TEXT NOT NULL,
  country TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, country)
);

CREATE TABLE IF NOT EXISTS analytics_daily_devices (
  day TEXT NOT NULL,
  device TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, device)
);

CREATE TABLE IF NOT EXISTS analytics_daily_events (
  day TEXT NOT NULL,
  event_name TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event_name)
);
