import path from "node:path";

import { isValidSlug } from "@/app/lib/content/frontmatter";
import { isSafeHref } from "@/app/lib/content/markdown";
import { isSafeArticleCover } from "@/app/lib/studio/preview";
import type { NoteFrontmatter, NoteStatus } from "@/app/lib/content/notes";
import type {
  ArticleCategory,
  ArticleFrontmatter,
  ArticleLocale,
  ArticleStatus,
  Project,
  ResumeData,
} from "@/app/lib/content/types";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_ARTICLE_BODY_CHARS = 500_000;

export const MAX_UPLOAD_REQUEST_BYTES = MAX_IMAGE_BYTES + 64 * 1024; // multipart overhead

/** True when a Content-Length header declares a body above the upload limit. */
export function isUploadTooLarge(contentLength: string | null): boolean {
  if (!contentLength) return false;
  const n = Number(contentLength);
  return Number.isFinite(n) && n > MAX_UPLOAD_REQUEST_BYTES;
}

const STUDIO_IMAGE_FILENAME_RE = /^[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i;
const STUDIO_PUBLIC_MEDIA_FILENAME_RE =
  /^[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif|mp4|webm)$/i;

/**
 * Validates a studio media path:
 * - `/content/<file>` → `public/content/<file>` (images + mp4/webm)
 * - `/images/<file>` → `public/images/<file>` (images + mp4/webm)
 * - `/ngopi/media/<file>` → `content/notes-media/<file>` (images only)
 */
export function validateStudioMediaPath(
  mediaPath: string | null | undefined,
):
  | {
      ok: true;
      repoPath: string;
      allowedPrefix: "public/content/" | "public/images/" | "content/notes-media/";
    }
  | { ok: false; error: string } {
  if (typeof mediaPath !== "string" || mediaPath.includes("..")) {
    return { ok: false, error: "Invalid media path" };
  }

  let filename: string;
  let repoPath: string;
  let allowedPrefix: "public/content/" | "public/images/" | "content/notes-media/";
  let filenamePattern: RegExp;

  if (mediaPath.startsWith("/ngopi/media/")) {
    filename = mediaPath.slice("/ngopi/media/".length);
    allowedPrefix = "content/notes-media/";
    repoPath = `content/notes-media/${filename}`;
    filenamePattern = STUDIO_IMAGE_FILENAME_RE;
  } else if (mediaPath.startsWith("/content/")) {
    filename = mediaPath.slice("/content/".length);
    allowedPrefix = "public/content/";
    repoPath = `public/content/${filename}`;
    filenamePattern = STUDIO_PUBLIC_MEDIA_FILENAME_RE;
  } else if (mediaPath.startsWith("/images/")) {
    filename = mediaPath.slice("/images/".length);
    allowedPrefix = "public/images/";
    repoPath = `public/images/${filename}`;
    filenamePattern = STUDIO_PUBLIC_MEDIA_FILENAME_RE;
  } else {
    return { ok: false, error: "Invalid media path" };
  }

  if (!filenamePattern.test(filename)) {
    return { ok: false, error: "Invalid media path" };
  }

  const check = validateSafeRepoPath(repoPath, allowedPrefix);
  if (!check.ok || !check.normalized) {
    return { ok: false, error: "Invalid media path" };
  }
  return { ok: true, repoPath: check.normalized, allowedPrefix };
}

export type AllowedImageMime =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "image/gif";

export type AllowedMediaMime = AllowedImageMime | "video/mp4" | "video/webm";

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

export function detectMediaMimeFromMagicBytes(
  buffer: Uint8Array,
): AllowedMediaMime | null {
  const imageMime = detectImageMimeFromMagicBytes(buffer);
  if (imageMime) return imageMime;

  // MP4 / ISO BMFF: bytes 4..7 equal ASCII "ftyp" with valid 32-bit BE box size
  if (
    buffer.length >= 12 &&
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70
  ) {
    const boxSize =
      ((buffer[0] << 24) |
        (buffer[1] << 16) |
        (buffer[2] << 8) |
        buffer[3]) >>>
      0;
    if (boxSize >= 16 && boxSize <= 4096 && boxSize % 4 === 0) {
      return "video/mp4";
    }
  }

  // WebM / EBML header: 1A 45 DF A3
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return "video/webm";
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

export type ArticleSaveAction = "save" | "publish" | "unpublish";

export interface ExistingArticleState {
  status: ArticleStatus;
  publishedOn: string;
}

export interface ValidatedArticleSaveInput {
  frontmatter: ArticleFrontmatter;
  body: string;
  action: ArticleSaveAction;
  create: boolean;
  sha?: string;
}

/**
 * "save" never changes live status: an already published article stays
 * published (and keeps its publishedOn). Only "unpublish" moves it to draft.
 */
export function resolveArticleStatus(
  action: ArticleSaveAction,
  existing: ExistingArticleState | undefined,
  publishedOnRaw: string,
  todayDate: string,
): { status: ArticleStatus; publishedOn: string } {
  if (action === "publish") {
    return {
      status: "published",
      publishedOn: publishedOnRaw || existing?.publishedOn || todayDate,
    };
  }
  if (action === "unpublish") {
    return {
      status: "draft",
      publishedOn: publishedOnRaw || existing?.publishedOn || "",
    };
  }
  if (existing?.status === "published") {
    return {
      status: "published",
      publishedOn: existing.publishedOn || publishedOnRaw || todayDate,
    };
  }
  return { status: "draft", publishedOn: publishedOnRaw };
}

export function validateArticleSaveInput(
  slug: string,
  raw: unknown,
  existing?: ExistingArticleState,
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
  const action: ArticleSaveAction =
    obj.action === "publish"
      ? "publish"
      : obj.action === "unpublish"
        ? "unpublish"
        : "save";
  const create = obj.create === true;
  const sha = typeof obj.sha === "string" && obj.sha.trim() ? obj.sha.trim() : undefined;

  if (!title || title.length > 240) {
    return { ok: false, error: "Title is required (max 240 characters)" };
  }
  if (desc.length > 600) {
    return { ok: false, error: "Description exceeds 600 characters" };
  }
  if (!isSafeArticleCover(cover)) {
    return {
      ok: false,
      error: "Cover must be a local path under /images/ or /content/",
    };
  }
  if (action === "unpublish" && create) {
    return { ok: false, error: "A new article cannot be unpublished" };
  }
  if (categoryRaw !== "Blog" && categoryRaw !== "Jurnal Proyek") {
    return { ok: false, error: 'Category must be "Blog" or "Jurnal Proyek"' };
  }
  if (body.length > MAX_ARTICLE_BODY_CHARS) {
    return { ok: false, error: "Article body exceeds size limit" };
  }

  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);
  const { status, publishedOn } = resolveArticleStatus(
    action,
    existing,
    publishedOnRaw,
    todayDate,
  );

  const frontmatter: ArticleFrontmatter = {
    slug,
    title,
    desc,
    cover,
    coverAlt,
    category: categoryRaw as ArticleCategory,
    status,
    publishedOn,
    updatedOn: nowIso,
  };

  return {
    ok: true,
    data: {
      frontmatter,
      body,
      action,
      create,
      sha,
    },
  };
}

export interface ValidatedLocaleArticleSave {
  locale: ArticleLocale;
  frontmatter: ArticleFrontmatter;
  body: string;
  create: boolean;
  sha?: string;
}

export interface ValidatedLocalizedArticleSaveInput {
  locales: ValidatedLocaleArticleSave[];
  action: ArticleSaveAction;
}

export function validateLocalizedArticleSaveInput(
  slug: string,
  raw: unknown,
  existingByLocale: Partial<Record<ArticleLocale, ExistingArticleState & { sha?: string }>>,
):
  | { ok: true; data: ValidatedLocalizedArticleSaveInput }
  | { ok: false; error: string } {
  const slugCheck = validateArticleSlug(slug);
  if (!slugCheck.ok) {
    return { ok: false, error: slugCheck.error || "Invalid slug" };
  }

  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid request body" };
  }

  const obj = raw as Record<string, unknown>;
  const localesRaw = obj.locales;
  if (!localesRaw || typeof localesRaw !== "object" || Array.isArray(localesRaw)) {
    return { ok: false, error: "Missing locales payload" };
  }

  const cover = typeof obj.cover === "string" ? obj.cover.trim() : "";
  const categoryRaw = typeof obj.category === "string" ? obj.category.trim() : "Blog";
  const publishedOnRaw =
    typeof obj.publishedOn === "string" ? obj.publishedOn.trim() : "";
  const action: ArticleSaveAction =
    obj.action === "publish"
      ? "publish"
      : obj.action === "unpublish"
        ? "unpublish"
        : "save";
  const create = obj.create === true;

  if (!isSafeArticleCover(cover)) {
    return {
      ok: false,
      error: "Cover must be a local path under /images/ or /content/",
    };
  }
  if (action === "unpublish" && create) {
    return { ok: false, error: "A new article cannot be unpublished" };
  }
  if (categoryRaw !== "Blog" && categoryRaw !== "Jurnal Proyek") {
    return { ok: false, error: 'Category must be "Blog" or "Jurnal Proyek"' };
  }

  const existingShared = existingByLocale.en ?? existingByLocale.id;
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);
  const { status, publishedOn } = resolveArticleStatus(
    action,
    existingShared,
    publishedOnRaw,
    todayDate,
  );

  const localesObj = localesRaw as Record<string, unknown>;
  const validatedLocales: ValidatedLocaleArticleSave[] = [];

  for (const locale of ["en", "id"] as const) {
    const entry = localesObj[locale];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;

    const locObj = entry as Record<string, unknown>;
    const title = typeof locObj.title === "string" ? locObj.title.trim() : "";
    const desc = typeof locObj.desc === "string" ? locObj.desc.trim() : "";
    const coverAlt = typeof locObj.coverAlt === "string" ? locObj.coverAlt.trim() : "";
    const body = typeof locObj.body === "string" ? locObj.body : "";
    const sha =
      typeof locObj.sha === "string" && locObj.sha.trim()
        ? locObj.sha.trim()
        : undefined;
    const existsOnDisk = Boolean(existingByLocale[locale]);

    const hasAnyContent = Boolean(title || desc || coverAlt || body.trim());
    if (!existsOnDisk && !hasAnyContent) {
      continue;
    }

    if (!title || title.length > 240) {
      return {
        ok: false,
        error: `Title (${locale.toUpperCase()}) is required (max 240 characters)`,
      };
    }
    if (desc.length > 600) {
      return {
        ok: false,
        error: `Description (${locale.toUpperCase()}) exceeds 600 characters`,
      };
    }
    if (body.length > MAX_ARTICLE_BODY_CHARS) {
      return {
        ok: false,
        error: `Article body (${locale.toUpperCase()}) exceeds size limit`,
      };
    }

    validatedLocales.push({
      locale,
      frontmatter: {
        slug,
        title,
        desc,
        cover,
        coverAlt,
        category: categoryRaw as ArticleCategory,
        status,
        publishedOn,
        updatedOn: nowIso,
      },
      body,
      create: !existsOnDisk,
      sha: existsOnDisk ? sha : undefined,
    });
  }

  if (validatedLocales.length === 0) {
    return {
      ok: false,
      error: "Title is required in at least one language (EN or ID)",
    };
  }

  return {
    ok: true,
    data: {
      locales: validatedLocales,
      action,
    },
  };
}

export interface ValidatedNoteSaveInput {
  frontmatter: NoteFrontmatter;
  body: string;
  action: ArticleSaveAction;
  create: boolean;
  sha?: string;
}

export function validateNoteSaveInput(
  slug: string,
  raw: unknown,
  existing?: { status: NoteStatus; publishedOn: string },
): { ok: true; data: ValidatedNoteSaveInput } | { ok: false; error: string } {
  const slugCheck = validateArticleSlug(slug);
  if (!slugCheck.ok) {
    return { ok: false, error: slugCheck.error || "Invalid slug" };
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Invalid request body" };
  }

  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === "string" ? obj.title.trim() : "";
  const desc = typeof obj.desc === "string" ? obj.desc.trim() : "";
  const body = typeof obj.body === "string" ? obj.body : "";
  const publishedOnRaw =
    typeof obj.publishedOn === "string" ? obj.publishedOn.trim() : "";
  const action: ArticleSaveAction =
    obj.action === "publish"
      ? "publish"
      : obj.action === "unpublish"
        ? "unpublish"
        : "save";
  const create = obj.create === true;
  const sha =
    typeof obj.sha === "string" && obj.sha.trim() ? obj.sha.trim() : undefined;

  if (!title || title.length > 240) {
    return { ok: false, error: "Title is required (max 240 characters)" };
  }
  if (desc.length > 600) {
    return { ok: false, error: "Description exceeds 600 characters" };
  }
  if (action === "unpublish" && create) {
    return { ok: false, error: "A new note cannot be unpublished" };
  }
  if (body.length > MAX_ARTICLE_BODY_CHARS) {
    return { ok: false, error: "Note body exceeds size limit" };
  }

  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);
  const { status, publishedOn } = resolveArticleStatus(
    action,
    existing,
    publishedOnRaw,
    todayDate,
  );

  const frontmatter: NoteFrontmatter = {
    slug,
    title,
    desc,
    publishedOn,
    updatedOn: nowIso,
    status,
  };

  return {
    ok: true,
    data: {
      frontmatter,
      body,
      action,
      create,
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
      item.status !== "maintenance" &&
      item.status !== "archived"
    ) {
      return { ok: false, error: `Project[${i}].status is invalid` };
    }
    if (typeof item.featured !== "boolean") {
      return { ok: false, error: `Project[${i}].featured must be a boolean` };
    }
    if (typeof item.year !== "string") {
      return { ok: false, error: `Project[${i}].year must be a string` };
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
    if (
      item.cover !== undefined &&
      (typeof item.cover !== "string" || !isSafeArticleCover(item.cover))
    ) {
      return {
        ok: false,
        error: `Project[${i}].cover must be a local path under /images/ or /content/`,
      };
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

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((v) => typeof v === "string");
}

function validateResumeNested(obj: Record<string, unknown>): string | null {
  for (const key of [
    "experience",
    "education",
    "capabilities",
    "selectedSystems",
  ] as const) {
    if ((obj[key] as unknown[]).length > 50) return `Resume ${key} has too many entries`;
  }

  for (const [i, item] of (obj.experience as unknown[]).entries()) {
    if (
      !isRecord(item) ||
      typeof item.company !== "string" ||
      !isLocalizedText(item.role) ||
      !isLocalizedText(item.period) ||
      !isLocalizedText(item.location) ||
      !isRecord(item.highlights) ||
      !isStringArray(item.highlights.en) ||
      !isStringArray(item.highlights.id)
    ) {
      return `Resume experience[${i}] is malformed`;
    }
  }
  for (const [i, item] of (obj.education as unknown[]).entries()) {
    if (
      !isRecord(item) ||
      typeof item.institution !== "string" ||
      !isLocalizedText(item.program) ||
      !isLocalizedText(item.notes)
    ) {
      return `Resume education[${i}] is malformed`;
    }
  }
  for (const [i, item] of (obj.capabilities as unknown[]).entries()) {
    if (
      !isRecord(item) ||
      !isLocalizedText(item.group) ||
      !isStringArray(item.items)
    ) {
      return `Resume capabilities[${i}] is malformed`;
    }
  }
  for (const [i, item] of (obj.selectedSystems as unknown[]).entries()) {
    if (
      !isRecord(item) ||
      typeof item.name !== "string" ||
      !isLocalizedText(item.scope)
    ) {
      return `Resume selectedSystems[${i}] is malformed`;
    }
  }
  return null;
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

  const nested = validateResumeNested(obj);
  if (nested) return { ok: false, error: nested };

  return { ok: true, data: raw as ResumeData };
}
