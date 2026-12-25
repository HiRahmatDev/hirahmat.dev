/* Client-safe helpers (no Node imports). */

const GIT_SHA1_RE = /^[0-9a-f]{40}$/;

/**
 * Studio previews resolve /content/*, /images/*, and /ngopi/media/* through
 * the authenticated raw route so freshly committed (not yet deployed) and
 * private note images render immediately inside Studio.
 *
 * When a 40-char hex Git blob `version` SHA is supplied, appends `&v=<sha>`
 * so `/api/studio/media/raw` can serve private immutable browser cache headers.
 */
export function toStudioPreviewSrc(
  src: string,
  version?: string | null,
): string {
  if (
    !src.includes("..") &&
    (/^\/(content|images)\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif|mp4|webm)$/i.test(
      src,
    ) ||
      /^\/ngopi\/media\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i.test(src))
  ) {
    const versionParam =
      typeof version === "string" && GIT_SHA1_RE.test(version)
        ? `&v=${version}`
        : "";
    return `/api/studio/media/raw?path=${encodeURIComponent(src)}${versionParam}`;
  }
  return src;
}

/** Article covers must be empty or a local /images/ or /content/ path (next/image safe). */
export function isSafeArticleCover(cover: string): boolean {
  if (cover === "") return true;
  if (cover.includes("\\") || cover.includes("..") || /[\s?#]/.test(cover)) {
    return false;
  }
  return /^\/(images|content)\/[A-Za-z0-9._\-\/]+$/.test(cover);
}
