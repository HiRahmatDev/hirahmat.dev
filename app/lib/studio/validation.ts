import path from "node:path";

import { isValidSlug } from "@/app/lib/content/frontmatter";
import { isSafeHref, isSafeImageSrc } from "@/app/lib/content/markdown";
import type {
  ArticleCategory,
  ArticleFrontmatter,
  Project,
  ResumeData,
} from "@/app/lib/content/types";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_ARTICLE_BODY_CHARS = 500_000;

export type AllowedImageMime =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "image/gif";

const MIME_TO_EXT: Record<AllowedImageMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function validateArticleSlug(slug: string): {
  ok: boolean;
  error?: string;
} {
  if (typeof slug !== "string") {
    return { ok: false, error: "Slug must be a string" };
  }
  if (
    slug.includes("..") ||
    slug.includes("/") ||
    slug.includes("\\") ||
    slug.includes("\0")
  ) {
    return { ok: false, error: "Invalid path characters in slug" };
  }
  if (!isValidSlug(slug)) {
    return {
      ok: false,
      error: "Slug must be lowercase alphanumeric words separated by hyphens",
    };
  }
  return { ok: true };
}

export function validateSafeRepoPath(
  relativePath: string,
  allowedPrefix: string,
): { ok: boolean; normalized?: string; error?: string } {
  if (typeof relativePath !== "string" || !relativePath.trim()) {
    return { ok: false, error: "Path is required" };
  }
  if (
    relativePath.includes("\0") ||
    relativePath.includes("\\") ||
    relativePath.startsWith("/") ||
    relativePath.includes("..")
  ) {
    return { ok: false, error: "Path traversal rejected" };
  }

  const normalized = path.posix.normalize(relativePath);
  if (
    normalized.startsWith("..") ||
    normalized.startsWith("/") ||
    !normalized.startsWith(allowedPrefix)
  ) {
    return { ok: false, error: "Path outside allowed content directory" };
  }

  return { ok: true, normalized };
}

export function detectImageMimeFromMagicBytes(
  buffer: Uint8Array,
): AllowedImageMime | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif";
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function sanitizeImageFilename(
  originalName: string,
  mime: AllowedImageMime,
  suffix: string,
): string {
  const baseName = path.posix
    .basename(originalName || "image")
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  const safeBase = baseName || "image";
  const ext = MIME_TO_EXT[mime];
  return `${safeBase}-${suffix}.${ext}`;
}

export function validateImageUpload(
  bytes: Uint8Array,
  declaredMime: string | undefined | null,
): { ok: true; mime: AllowedImageMime; ext: string } | { ok: false; error: string } {
  if (!bytes || bytes.length === 0) {
    return { ok: false, error: "Uploaded file is empty" };
  }
  if (bytes.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: "Image exceeds 4 MB limit" };
  }

  const detectedMime = detectImageMimeFromMagicBytes(bytes);
  if (!detectedMime) {
    return {
      ok: false,
      error: "Unsupported image format (PNG, JPEG, WebP, GIF only)",
    };
  }

  const normalizedDeclared = (declaredMime || "").toLowerCase().trim();
  const canonicalDeclared =
    normalizedDeclared === "image/jpg" ? "image/jpeg" : normalizedDeclared;
  if (canonicalDeclared && canonicalDeclared !== detectedMime) {
    return {
      ok: false,
      error: "Declared MIME type does not match file signature",
    };
  }

  return {
    ok: true,
    mime: detectedMime,
    ext: MIME_TO_EXT[detectedMime],
  };
}

export interface ValidatedArticleSaveInput {
  frontmatter: ArticleFrontmatter;
  body: string;
  action: "draft" | "publish";
  sha?: string;
}

export function validateArticleSaveInput(
  slug: string,
  raw: unknown,
):
  | { ok: true; data: ValidatedArticleSaveInput }
  | { ok: false; error: string } {
  const slugCheck = validateArticleSlug(slug);
  if (!slugCheck.ok) {
    return { ok: false, error: slugCheck.error || "Invalid slug" };
  }

  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid request body" };
  }

  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === "string" ? obj.title.trim() : "";
  const desc = typeof obj.desc === "string" ? obj.desc.trim() : "";
  const cover = typeof obj.cover === "string" ? obj.cover.trim() : "";
  const coverAlt = typeof obj.coverAlt === "string" ? obj.coverAlt.trim() : "";
  const categoryRaw = typeof obj.category === "string" ? obj.category.trim() : "Blog";
  const body = typeof obj.body === "string" ? obj.body : "";
  const publishedOnRaw =
    typeof obj.publishedOn === "string" ? obj.publishedOn.trim() : "";
  const action = obj.action === "publish" ? "publish" : "draft";
  const sha = typeof obj.sha === "string" && obj.sha.trim() ? obj.sha.trim() : undefined;

  if (!title || title.length > 240) {
    return { ok: false, error: "Title is required (max 240 characters)" };
  }
  if (desc.length > 600) {
    return { ok: false, error: "Description exceeds 600 characters" };
  }
  if (cover && !isSafeImageSrc(cover)) {
    return { ok: false, error: "Cover URL must be a safe local path or https URL" };
  }
  if (categoryRaw !== "Blog" && categoryRaw !== "Jurnal Proyek") {
    return { ok: false, error: 'Category must be "Blog" or "Jurnal Proyek"' };
  }
  if (body.length > MAX_ARTICLE_BODY_CHARS) {
    return { ok: false, error: "Article body exceeds size limit" };
  }

  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);
  const publishedOn =
    publishedOnRaw || (action === "publish" ? todayDate : "");

  const frontmatter: ArticleFrontmatter = {
    slug,
    title,
    desc,
    cover,
    coverAlt,
    category: categoryRaw as ArticleCategory,
    status: action === "publish" ? "published" : "draft",
    publishedOn,
    updatedOn: nowIso,
  };

  return {
    ok: true,
    data: {
      frontmatter,
      body,
      action,
      sha,
    },
  };
}

function isLocalizedText(val: unknown): val is { en: string; id: string } {
  return (
    Boolean(val) &&
    typeof val === "object" &&
    typeof (val as Record<string, unknown>).en === "string" &&
    typeof (val as Record<string, unknown>).id === "string"
  );
}

export function validateProjectsPayload(
  raw: unknown,
): { ok: true; data: Project[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: "Projects payload must be an array" };
  }
  if (raw.length > 100) {
    return { ok: false, error: "Too many project entries" };
  }

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Record<string, unknown>;
    if (!item || typeof item !== "object") {
      return { ok: false, error: `Project[${i}] must be an object` };
    }
    if (typeof item.id !== "string" || !isValidSlug(item.id)) {
      return { ok: false, error: `Project[${i}].id must be a valid slug` };
    }
    if (item.kind !== "personal" && item.kind !== "work") {
      return { ok: false, error: `Project[${i}].kind must be personal or work` };
    }
    if (
      item.status !== "live" &&
      item.status !== "active" &&
      item.status !== "archived"
    ) {
      return { ok: false, error: `Project[${i}].status is invalid` };
    }
    if (
      !isLocalizedText(item.title) ||
      !isLocalizedText(item.role) ||
      !isLocalizedText(item.summary) ||
      !isLocalizedText(item.outcome)
    ) {
      return {
        ok: false,
        error: `Project[${i}] requires localized en/id title, role, summary, outcome`,
      };
    }
    if (!Array.isArray(item.stack) || item.stack.some((s) => typeof s !== "string")) {
      return { ok: false, error: `Project[${i}].stack must be string[]` };
    }
    if (item.cover && (typeof item.cover !== "string" || !isSafeImageSrc(item.cover))) {
      return { ok: false, error: `Project[${i}].cover must be a safe URL/path` };
    }
    if (item.liveUrl && (typeof item.liveUrl !== "string" || !isSafeHref(item.liveUrl))) {
      return { ok: false, error: `Project[${i}].liveUrl must be a safe URL/path` };
    }
    if (
      item.articleSlug &&
      (typeof item.articleSlug !== "string" || !isValidSlug(item.articleSlug))
    ) {
      return { ok: false, error: `Project[${i}].articleSlug must be a valid slug` };
    }
  }

  return { ok: true, data: raw as Project[] };
}

export function validateResumePayload(
  raw: unknown,
): { ok: true; data: ResumeData } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Resume payload must be an object" };
  }

  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== "string" || !obj.name.trim()) {
    return { ok: false, error: "Resume name is required" };
  }
  if (typeof obj.handle !== "string" || !obj.handle.trim()) {
    return { ok: false, error: "Resume handle is required" };
  }
  if (
    !isLocalizedText(obj.headline) ||
    !isLocalizedText(obj.location) ||
    !isLocalizedText(obj.summary)
  ) {
    return {
      ok: false,
      error: "Resume requires localized en/id headline, location, and summary",
    };
  }
  if (!Array.isArray(obj.links)) {
    return { ok: false, error: "Resume links must be an array" };
  }
  for (const link of obj.links) {
    if (
      !link ||
      typeof link !== "object" ||
      typeof (link as Record<string, unknown>).label !== "string" ||
      typeof (link as Record<string, unknown>).url !== "string" ||
      !isSafeHref((link as Record<string, string>).url)
    ) {
      return { ok: false, error: "Invalid resume link URL" };
    }
  }
  if (
    !Array.isArray(obj.experience) ||
    !Array.isArray(obj.education) ||
    !Array.isArray(obj.capabilities) ||
    !Array.isArray(obj.selectedSystems)
  ) {
    return {
      ok: false,
      error: "Resume must include experience, education, capabilities, and selectedSystems arrays",
    };
  }

  return { ok: true, data: raw as ResumeData };
}
