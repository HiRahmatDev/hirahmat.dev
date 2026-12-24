/* Client-safe helpers (no Node imports). */

/**
 * Studio previews resolve /content/* and /images/* through the authenticated
 * raw route so freshly committed (not yet deployed) images render immediately.
 */
export function toStudioPreviewSrc(src: string): string {
  if (/^\/(content|images)\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i.test(src)) {
    return `/api/studio/media/raw?path=${encodeURIComponent(src)}`;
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
