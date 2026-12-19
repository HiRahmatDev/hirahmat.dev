import {
  CloudflareD1AnalyticsRepository,
  getCloudflareD1Config,
} from "./d1-repository";
import { LocalJsonlAnalyticsRepository } from "./local-jsonl-repository";
import type { AnalyticsRepository } from "./repository";
import { UnconfiguredAnalyticsRepository } from "./unconfigured-repository";

/**
 * Resolves the active AnalyticsRepository implementation from server env:
 * 1. Cloudflare D1 HTTP REST adapter when ANALYTICS_D1_* vars are present.
 * 2. Local JSONL adapter in non-production OR when ANALYTICS_LOCAL_DIR /
 *    ANALYTICS_LOCAL_STORE=true is explicitly set (e.g. local production verify).
 * 3. Graceful UnconfiguredAnalyticsRepository in production without D1 creds.
 */
export function getAnalyticsRepository(
  env: Record<string, string | undefined> = process.env,
): AnalyticsRepository {
  const d1Config = getCloudflareD1Config(env);
  if (d1Config) {
    return new CloudflareD1AnalyticsRepository(d1Config);
  }

  const explicitLocalDir = env.ANALYTICS_LOCAL_DIR?.trim();
  const explicitLocalFlag = env.ANALYTICS_LOCAL_STORE === "true";
  if (env.NODE_ENV !== "production" || explicitLocalDir || explicitLocalFlag) {
    return new LocalJsonlAnalyticsRepository(explicitLocalDir || undefined);
  }

  return new UnconfiguredAnalyticsRepository();
}

export * from "./types";
export * from "./privacy";
export * from "./validation";
export * from "./rate-limit";
export * from "./repository";
export {
  CloudflareD1AnalyticsRepository,
  D1_READ_TIMEOUT_MS,
  D1_WRITE_TIMEOUT_MS,
  getCloudflareD1Config,
} from "./d1-repository";
export { LocalJsonlAnalyticsRepository } from "./local-jsonl-repository";
export { UnconfiguredAnalyticsRepository } from "./unconfigured-repository";
