export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

/**
 * In-memory fixed-window rate limiter keyed strictly by daily salted IP hash
 * (never by raw IP or User-Agent), paired with a lightweight per-instance
 * global safety cap as defense-in-depth against distributed write floods.
 */
export class HashedClientRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly maxRequests: number;
  private readonly maxGlobalRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private globalCount = 0;
  private globalResetAt = 0;

  constructor(options?: {
    maxRequests?: number;
    maxGlobalRequests?: number;
    windowMs?: number;
    maxKeys?: number;
  }) {
    this.maxRequests = options?.maxRequests ?? 60;
    this.maxGlobalRequests = options?.maxGlobalRequests ?? 1_000;
    this.windowMs = options?.windowMs ?? 60_000;
    this.maxKeys = options?.maxKeys ?? 5_000;
  }

  check(hashedClientId: string, nowMs = Date.now()): RateLimitResult {
    // 1. Per-instance global safety circuit breaker
    if (this.globalResetAt <= nowMs) {
      this.globalCount = 0;
      this.globalResetAt = nowMs + this.windowMs;
    }

    if (this.globalCount >= this.maxGlobalRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((this.globalResetAt - nowMs) / 1000),
      );
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    // 2. Per-hashed-IP fixed window
    const existing = this.buckets.get(hashedClientId);
    if (!existing || existing.resetAt <= nowMs) {
      if (this.buckets.size >= this.maxKeys) {
        this.prune(nowMs);
      }
      this.buckets.set(hashedClientId, {
        count: 1,
        resetAt: nowMs + this.windowMs,
      });
      this.globalCount += 1;
      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - 1),
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= this.maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existing.resetAt - nowMs) / 1000),
      );
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    existing.count += 1;
    this.globalCount += 1;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - existing.count),
      retryAfterSeconds: 0,
    };
  }

  private prune(nowMs: number): void {
    for (const [key, entry] of this.buckets.entries()) {
      if (entry.resetAt <= nowMs) {
        this.buckets.delete(key);
      }
    }
    // If still at capacity, evict the oldest entries first (Map preserves insertion order)
    while (this.buckets.size >= this.maxKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (!oldestKey) break;
      this.buckets.delete(oldestKey);
    }
  }
}

let sharedRateLimiter: HashedClientRateLimiter | null = null;

export function getSharedCollectRateLimiter(): HashedClientRateLimiter {
  if (!sharedRateLimiter) {
    sharedRateLimiter = new HashedClientRateLimiter({
      maxRequests: 60,
      maxGlobalRequests: 1_000,
      windowMs: 60_000,
      maxKeys: 5_000,
    });
  }
  return sharedRateLimiter;
}
