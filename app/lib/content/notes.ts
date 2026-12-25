import { promises as fs } from "node:fs";
import path from "node:path";

import { isValidSlug } from "./frontmatter";
import { stripInlineMarkdown } from "./markdown";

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

export class LocalMdxNoteRepository implements NoteRepository {
  private readonly contentRoot: string;

  constructor(contentRoot = path.join(process.cwd(), "content")) {
    this.contentRoot = contentRoot;
  }

  private get notesDir(): string {
    return path.join(this.contentRoot, "notes");
  }

  async listNotes(options?: ListNotesOptions): Promise<NoteSummary[]> {
    const includeDrafts = options?.includeDrafts ?? false;

    let files: string[] = [];
    try {
      files = await fs.readdir(this.notesDir);
    } catch {
      return [];
    }

    const loaded = await Promise.all(
      files.map(async (file): Promise<NoteSummary | null> => {
        const parsed = parseNoteFilename(file);
        if (!parsed) return null;
        const raw = await fs.readFile(path.join(this.notesDir, file), "utf8");
        const { frontmatter } = parseNoteMdx(raw, parsed.slug);
        return {
          ...frontmatter,
          slug: frontmatter.slug || parsed.slug,
          plainTitle: stripInlineMarkdown(frontmatter.title),
          plainDesc: stripInlineMarkdown(frontmatter.desc),
        };
      }),
    );

    const filtered = loaded
      .filter((item): item is NoteSummary => item !== null)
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

  async getNoteBySlug(
    slug: string,
    options?: { includeDrafts?: boolean },
  ): Promise<Note | null> {
    if (!isValidSlug(slug)) return null;

    let raw: string;
    try {
      raw = await fs.readFile(
        path.join(this.notesDir, getNoteFilename(slug)),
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

export const noteRepo: NoteRepository = new LocalMdxNoteRepository();
