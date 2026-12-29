import { revalidateTag } from "next/cache";

export const NGOPI_CACHE_TAG = "ngopi";

export function getNgopiNoteCacheTag(slug: string): string {
  return `ngopi-note:${slug}`;
}

export function getNgopiMediaCacheTag(filename: string): string {
  return `ngopi-media:${filename}`;
}

/**
 * Immediately invalidates server-side cached Ngopi notes and media tagged with
 * `"ngopi"` (and optional specific note/media tags).
 *
 * Uses `revalidateTag(tag, { expire: 0 })` because `updateTag` is restricted to
 * Server Actions whereas Studio mutations execute in Route Handlers.
 * Safely no-ops when called outside a Next.js request context (e.g. unit tests).
 */
export function revalidateNgopiCache(extraTags: string[] = []): boolean {
  const uniqueTags = Array.from(new Set([NGOPI_CACHE_TAG, ...extraTags]));
  let revalidated = false;

  for (const tag of uniqueTags) {
    try {
      revalidateTag(tag, { expire: 0 });
      revalidated = true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (
        msg.includes("static generation store missing") ||
        msg.includes("incrementalCache missing") ||
        msg.includes("Invariant:")
      ) {
        return false;
      }
      throw error;
    }
  }

  return revalidated;
}
