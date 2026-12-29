import { promises as fs } from "node:fs";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";

import {
  getNgopiMediaCacheTag,
  getNgopiNoteCacheTag,
  NGOPI_CACHE_TAG,
} from "@/app/lib/ngopi-cache";
import {
  getNgopiGithubToken,
  getNgopiLocalDir,
  getNgopiRepoTarget,
  isLocalFsMode,
  type NgopiRepoTarget,
  type StudioEnv,
} from "@/app/lib/studio/config";
import { isValidSlug } from "./frontmatter";
import { stripInlineMarkdown } from "./markdown";

const GITHUB_API_BASE = "https://api.github.com";
const NGOPI_MEDIA_FILENAME_RE = /^[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i;

export type NoteStatus = "published" | "draft";

export interface NoteFrontmatter {
  slug: string;
  title: string;
  desc: string;
  publishedOn: string;
  updatedOn: string;
  status: NoteStatus;
}

export interface NoteSummary extends NoteFrontmatter {
  plainTitle: string;
  plainDesc: string;
}

export interface Note extends NoteSummary {
  body: string;
}

export interface ListNotesOptions {
  includeDrafts?: boolean;
  limit?: number;
}

export interface NoteRepository {
  listNotes(options?: ListNotesOptions): Promise<NoteSummary[]>;
  getNoteBySlug(
    slug: string,
    options?: { includeDrafts?: boolean },
  ): Promise<Note | null>;
}

export function parseNoteFilename(filename: string): { slug: string } | null {
  if (!filename.endsWith(".mdx")) return null;
  const slug = filename.slice(0, -4);
  return isValidSlug(slug) ? { slug } : null;
}

export function getNoteFilename(slug: string): string {
  return `${slug}.mdx`;
}

export function getNoteRepoPath(slug: string): string {
  return `content/notes/${getNoteFilename(slug)}`;
}

function parseYamlScalar(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "string") return parsed;
    } catch {
      return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
  }

  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }

  return trimmed;
}

function normalizeNoteStatus(value: string): NoteStatus {
  return value.toLowerCase() === "draft" ? "draft" : "published";
}

export interface ParsedNoteMdx {
  frontmatter: NoteFrontmatter;
  body: string;
}

export function parseNoteMdx(raw: string, fallbackSlug = ""): ParsedNoteMdx {
  const normalized = raw.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);

  const fields: Record<string, string> = {};
  let body = normalized;

  if (match) {
    const [, fmBlock, rest] = match;
    body = rest;
    for (const line of fmBlock.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const colonIdx = trimmed.indexOf(":");
      if (colonIdx === -1) continue;
      const key = trimmed.slice(0, colonIdx).trim();
      const val = trimmed.slice(colonIdx + 1);
      fields[key] = parseYamlScalar(val);
    }
  }

  const frontmatter: NoteFrontmatter = {
    slug: fields.slug || fallbackSlug,
    title: fields.title || "",
    desc: fields.desc || "",
    publishedOn: fields.publishedOn || "",
    updatedOn: fields.updatedOn || "",
    status: normalizeNoteStatus(fields.status || "published"),
  };

  return {
    frontmatter,
    body: body.replace(/^\n+/, ""),
  };
}

export function serializeNoteMdx(
  frontmatter: NoteFrontmatter,
  body: string,
): string {
  const cleanBody = body.replace(/\r\n/g, "\n").trim();
  const lines = [
    "---",
    `slug: ${JSON.stringify(frontmatter.slug)}`,
    `title: ${JSON.stringify(frontmatter.title)}`,
    `desc: ${JSON.stringify(frontmatter.desc)}`,
    `publishedOn: ${JSON.stringify(frontmatter.publishedOn)}`,
    `updatedOn: ${JSON.stringify(frontmatter.updatedOn)}`,
    `status: ${JSON.stringify(frontmatter.status)}`,
    "---",
  ];

  return cleanBody ? `${lines.join("\n")}\n${cleanBody}\n` : `${lines.join("\n")}\n`;
}

function toTimestamp(dateStr: string): number {
  if (!dateStr) return 0;
  const time = Date.parse(dateStr);
  return Number.isNaN(time) ? 0 : time;
}

function sortAndLimitNotes(
  items: NoteSummary[],
  options?: ListNotesOptions,
): NoteSummary[] {
  const includeDrafts = options?.includeDrafts ?? false;
  const filtered = items
    .filter((item) => (includeDrafts ? true : item.status === "published"))
    .sort((a, b) => {
      const diff = toTimestamp(b.publishedOn) - toTimestamp(a.publishedOn);
      if (diff !== 0) return diff;
      return a.slug.localeCompare(b.slug);
    });

  if (typeof options?.limit === "number" && options.limit >= 0) {
    return filtered.slice(0, options.limit);
  }

  return filtered;
}

function buildGithubHeaders(token: string, raw = false): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: raw
      ? "application/vnd.github.raw+json"
      : "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "hirahmat-dev-ngopi",
  };
}

function buildGithubContentsUrl(
  target: NgopiRepoTarget,
  repoPath: string,
): string {
  const encodedPath = repoPath.split("/").map(encodeURIComponent).join("/");
  return `${GITHUB_API_BASE}/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/contents/${encodedPath}?ref=${encodeURIComponent(target.branch)}`;
}

function isSafeMediaFilename(filename: string): boolean {
  return (
    typeof filename === "string" &&
    filename.length > 0 &&
    !filename.includes("..") &&
    NGOPI_MEDIA_FILENAME_RE.test(filename)
  );
}

export class LocalMdxNoteRepository implements NoteRepository {
  private readonly contentRoot: string;

  constructor(
    contentRoot = path.join(/*turbopackIgnore: true*/ process.cwd(), "content"),
  ) {
    this.contentRoot = contentRoot;
  }

  private get notesDir(): string {
    return path.join(this.contentRoot, "notes");
  }

  async listNotes(options?: ListNotesOptions): Promise<NoteSummary[]> {
    let files: string[] = [];
    try {
      files = await fs.readdir(/*turbopackIgnore: true*/ this.notesDir);
    } catch {
      return [];
    }

    const loaded = await Promise.all(
      files.map(async (file): Promise<NoteSummary | null> => {
        const parsed = parseNoteFilename(file);
        if (!parsed) return null;
        const raw = await fs.readFile(
          /*turbopackIgnore: true*/ path.join(this.notesDir, file),
          "utf8",
        );
        const { frontmatter } = parseNoteMdx(raw, parsed.slug);
        return {
          ...frontmatter,
          slug: frontmatter.slug || parsed.slug,
          plainTitle: stripInlineMarkdown(frontmatter.title),
          plainDesc: stripInlineMarkdown(frontmatter.desc),
        };
      }),
    );

    const summaries = loaded.filter(
      (item): item is NoteSummary => item !== null,
    );
    return sortAndLimitNotes(summaries, options);
  }

  async getNoteBySlug(
    slug: string,
    options?: { includeDrafts?: boolean },
  ): Promise<Note | null> {
    if (!isValidSlug(slug)) return null;

    let raw: string;
    try {
      raw = await fs.readFile(
        /*turbopackIgnore: true*/ path.join(
          this.notesDir,
          getNoteFilename(slug),
        ),
        "utf8",
      );
    } catch {
      return null;
    }

    const { frontmatter, body } = parseNoteMdx(raw, slug);
    const includeDrafts = options?.includeDrafts ?? false;
    if (!includeDrafts && frontmatter.status !== "published") {
      return null;
    }

    return {
      ...frontmatter,
      slug: frontmatter.slug || slug,
      plainTitle: stripInlineMarkdown(frontmatter.title),
      plainDesc: stripInlineMarkdown(frontmatter.desc),
      body,
    };
  }
}

export interface GithubNoteRepositoryOptions {
  target: NgopiRepoTarget;
  token: string;
  fetchImpl?: typeof fetch;
}

export class GithubNoteRepository implements NoteRepository {
  private readonly target: NgopiRepoTarget;
  private readonly token: string;
  private readonly fetchFn: typeof fetch;

  constructor(options: GithubNoteRepositoryOptions) {
    this.target = options.target;
    this.token = options.token;
    this.fetchFn = options.fetchImpl ?? fetch;
  }

  async listNotes(options?: ListNotesOptions): Promise<NoteSummary[]> {
    const dirUrl = buildGithubContentsUrl(this.target, "content/notes");
    const res = await this.fetchFn(dirUrl, {
      headers: buildGithubHeaders(this.token, false),
    });

    if (res.status === 404) return [];
    if (!res.ok) {
      throw new Error(`GitHub notes list failed (${res.status})`);
    }

    const entries = (await res.json()) as unknown;
    if (!Array.isArray(entries)) return [];

    const loaded = await Promise.all(
      entries.map(async (entry): Promise<NoteSummary | null> => {
        if (
          !entry ||
          typeof entry !== "object" ||
          (entry as { type?: string }).type !== "file"
        ) {
          return null;
        }
        const name = String((entry as { name?: unknown }).name ?? "");
        const parsed = parseNoteFilename(name);
        if (!parsed) return null;

        const fileUrl = buildGithubContentsUrl(
          this.target,
          getNoteRepoPath(parsed.slug),
        );
        const fileRes = await this.fetchFn(fileUrl, {
          headers: buildGithubHeaders(this.token, true),
        });
        if (fileRes.status === 404) return null;
        if (!fileRes.ok) {
          throw new Error(
            `GitHub note read failed for ${parsed.slug} (${fileRes.status})`,
          );
        }

        const raw = await fileRes.text();
        const { frontmatter } = parseNoteMdx(raw, parsed.slug);
        return {
          ...frontmatter,
          slug: frontmatter.slug || parsed.slug,
          plainTitle: stripInlineMarkdown(frontmatter.title),
          plainDesc: stripInlineMarkdown(frontmatter.desc),
        };
      }),
    );

    const summaries = loaded.filter(
      (item): item is NoteSummary => item !== null,
    );
    return sortAndLimitNotes(summaries, options);
  }

  async getNoteBySlug(
    slug: string,
    options?: { includeDrafts?: boolean },
  ): Promise<Note | null> {
    if (!isValidSlug(slug)) return null;

    const fileUrl = buildGithubContentsUrl(this.target, getNoteRepoPath(slug));
    const res = await this.fetchFn(fileUrl, {
      headers: buildGithubHeaders(this.token, true),
    });

    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`GitHub note read failed (${res.status})`);
    }

    const raw = await res.text();
    const { frontmatter, body } = parseNoteMdx(raw, slug);
    const includeDrafts = options?.includeDrafts ?? false;
    if (!includeDrafts && frontmatter.status !== "published") {
      return null;
    }

    return {
      ...frontmatter,
      slug: frontmatter.slug || slug,
      plainTitle: stripInlineMarkdown(frontmatter.title),
      plainDesc: stripInlineMarkdown(frontmatter.desc),
      body,
    };
  }
}

export async function readNgopiMediaBytesFromGithub(options: {
  target: NgopiRepoTarget;
  token: string;
  filename: string;
  fetchImpl?: typeof fetch;
}): Promise<Uint8Array | null> {
  if (!isSafeMediaFilename(options.filename)) return null;

  const fetchFn = options.fetchImpl ?? fetch;
  const url = buildGithubContentsUrl(
    options.target,
    `content/notes-media/${options.filename}`,
  );
  const res = await fetchFn(url, {
    headers: buildGithubHeaders(options.token, true),
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`GitHub media read failed (${res.status})`);
  }

  return new Uint8Array(await res.arrayBuffer());
}

export async function readNgopiMediaBytesFromLocal(
  rootDir: string,
  filename: string,
): Promise<Uint8Array | null> {
  if (!isSafeMediaFilename(filename)) return null;

  const mediaDir = path.resolve(
    /*turbopackIgnore: true*/ rootDir,
    "content",
    "notes-media",
  );
  const filePath = path.resolve(mediaDir, filename);
  if (!filePath.startsWith(`${mediaDir}${path.sep}`)) {
    return null;
  }

  try {
    const buffer = await fs.readFile(/*turbopackIgnore: true*/ filePath);
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function fetchCachedNotesFromGithub(
  owner: string,
  repo: string,
  branch: string,
  includeDrafts: boolean,
): Promise<NoteSummary[]> {
  "use cache: remote";
  cacheTag(NGOPI_CACHE_TAG);

  const token =
    process.env.NGOPI_GITHUB_TOKEN?.trim() ||
    process.env.STUDIO_GITHUB_TOKEN?.trim();
  if (!token) {
    cacheLife("minutes");
    return [];
  }

  cacheLife("hours");
  const repository = new GithubNoteRepository({
    target: { owner, repo, branch },
    token,
  });
  return repository.listNotes({ includeDrafts });
}

async function fetchCachedNoteBySlugFromGithub(
  owner: string,
  repo: string,
  branch: string,
  slug: string,
  includeDrafts: boolean,
): Promise<Note | null> {
  "use cache: remote";
  cacheTag(NGOPI_CACHE_TAG, getNgopiNoteCacheTag(slug));

  const token =
    process.env.NGOPI_GITHUB_TOKEN?.trim() ||
    process.env.STUDIO_GITHUB_TOKEN?.trim();
  if (!token) {
    cacheLife("minutes");
    return null;
  }

  const repository = new GithubNoteRepository({
    target: { owner, repo, branch },
    token,
  });
  const note = await repository.getNoteBySlug(slug, { includeDrafts });
  if (note) {
    cacheLife("hours");
  } else {
    cacheLife("minutes");
  }
  return note;
}

async function fetchCachedNgopiMediaFromGithub(
  owner: string,
  repo: string,
  branch: string,
  filename: string,
): Promise<Uint8Array | null> {
  "use cache: remote";
  cacheTag(NGOPI_CACHE_TAG, getNgopiMediaCacheTag(filename));

  const token =
    process.env.NGOPI_GITHUB_TOKEN?.trim() ||
    process.env.STUDIO_GITHUB_TOKEN?.trim();
  if (!token) {
    cacheLife("minutes");
    return null;
  }

  const bytes = await readNgopiMediaBytesFromGithub({
    target: { owner, repo, branch },
    token,
    filename,
  });
  if (bytes) {
    cacheLife("hours");
  } else {
    cacheLife("minutes");
  }
  return bytes;
}

export async function readNgopiMediaBytes(
  filename: string,
  env: StudioEnv = process.env,
): Promise<Uint8Array | null> {
  if (!isSafeMediaFilename(filename)) return null;

  const localDir = getNgopiLocalDir(env);
  if (localDir) {
    return readNgopiMediaBytesFromLocal(localDir, filename);
  }
  if (isLocalFsMode(env)) {
    return readNgopiMediaBytesFromLocal(
      /*turbopackIgnore: true*/ process.cwd(),
      filename,
    );
  }

  const target = getNgopiRepoTarget(env);
  const token = getNgopiGithubToken(env);
  if (!target || !token) {
    return null;
  }

  return fetchCachedNgopiMediaFromGithub(
    target.owner,
    target.repo,
    target.branch,
    filename,
  );
}

/**
 * Runtime note repository that automatically selects:
 * 1. `NGOPI_LOCAL_DIR` (non-prod local dev & unit tests)
 * 2. `STUDIO_LOCAL_FS=true` (non-prod local Studio dev)
 * 3. Private GitHub repo (`NGOPI_GITHUB_REPO` + `NGOPI_GITHUB_TOKEN || STUDIO_GITHUB_TOKEN`)
 *    cached via Next.js `"use cache: remote"` + `cacheTag("ngopi")`
 * 4. Graceful empty fallback (`[]` / `null`) when unconfigured (e.g. during `next build`).
 */
export class RuntimeNoteRepository implements NoteRepository {
  async listNotes(options?: ListNotesOptions): Promise<NoteSummary[]> {
    const localDir = getNgopiLocalDir();
    if (localDir) {
      return new LocalMdxNoteRepository(
        path.join(localDir, "content"),
      ).listNotes(options);
    }
    if (isLocalFsMode()) {
      return new LocalMdxNoteRepository().listNotes(options);
    }

    const target = getNgopiRepoTarget();
    const token = getNgopiGithubToken();
    if (!target || !token) {
      return [];
    }

    const notes = await fetchCachedNotesFromGithub(
      target.owner,
      target.repo,
      target.branch,
      options?.includeDrafts ?? false,
    );
    if (typeof options?.limit === "number" && options.limit >= 0) {
      return notes.slice(0, options.limit);
    }
    return notes;
  }

  async getNoteBySlug(
    slug: string,
    options?: { includeDrafts?: boolean },
  ): Promise<Note | null> {
    if (!isValidSlug(slug)) return null;

    const localDir = getNgopiLocalDir();
    if (localDir) {
      return new LocalMdxNoteRepository(
        path.join(localDir, "content"),
      ).getNoteBySlug(slug, options);
    }
    if (isLocalFsMode()) {
      return new LocalMdxNoteRepository().getNoteBySlug(slug, options);
    }

    const target = getNgopiRepoTarget();
    const token = getNgopiGithubToken();
    if (!target || !token) {
      return null;
    }

    return fetchCachedNoteBySlugFromGithub(
      target.owner,
      target.repo,
      target.branch,
      slug,
      options?.includeDrafts ?? false,
    );
  }
}

export const noteRepo: NoteRepository = new RuntimeNoteRepository();
