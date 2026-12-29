import { type NextRequest } from "next/server";

import {
  getNoteRepoPath,
  parseNoteFilename,
  parseNoteMdx,
  serializeNoteMdx,
  type NoteSummary,
} from "@/app/lib/content/notes";
import { stripInlineMarkdown } from "@/app/lib/content/markdown";
import {
  getNgopiNoteCacheTag,
  revalidateNgopiCache,
} from "@/app/lib/ngopi-cache";
import {
  requireStudioSession,
  studioErrorResponse,
  studioJson,
} from "@/app/lib/studio/api-helpers";
import {
  listRepoDirectory,
  readRepoTextFile,
  writeRepoFile,
} from "@/app/lib/studio/github";
import { validateNoteSaveInput } from "@/app/lib/studio/validation";

const NOTES_PREFIX = "content/notes/";
const NOTE_EXISTS_MESSAGE = "A note with this slug already exists.";

function toTimestamp(dateStr: string): number {
  if (!dateStr) return 0;
  const parsed = Date.parse(dateStr);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export async function GET(request: NextRequest) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  try {
    const entries = await listRepoDirectory("content/notes", "content/notes", {
      target: "ngopi",
    });

    const items = await Promise.all(
      entries.map(
        async (entry): Promise<(NoteSummary & { sha: string }) | null> => {
          if (entry.type !== "file") return null;
          const parsed = parseNoteFilename(entry.name);
          if (!parsed) return null;

          const file = await readRepoTextFile(
            getNoteRepoPath(parsed.slug),
            NOTES_PREFIX,
            { target: "ngopi" },
          );
          if (!file) return null;

          const { frontmatter } = parseNoteMdx(file.content, parsed.slug);
          return {
            ...frontmatter,
            slug: frontmatter.slug || parsed.slug,
            plainTitle: stripInlineMarkdown(frontmatter.title),
            plainDesc: stripInlineMarkdown(frontmatter.desc),
            sha: file.sha,
          };
        },
      ),
    );

    const notes = items
      .filter((item): item is NoteSummary & { sha: string } => item !== null)
      .sort((a, b) => {
        const diff =
          toTimestamp(b.publishedOn || b.updatedOn) -
          toTimestamp(a.publishedOn || a.updatedOn);
        if (diff !== 0) return diff;
        return a.slug.localeCompare(b.slug);
      });

    return studioJson({ notes });
  } catch (error) {
    return studioErrorResponse(error, "Failed to load notes");
  }
}

export async function POST(request: NextRequest) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return studioJson({ error: "Invalid JSON body" }, { status: 400 });
  }

  const slug =
    rawBody &&
    typeof rawBody === "object" &&
    !Array.isArray(rawBody) &&
    typeof (rawBody as Record<string, unknown>).slug === "string"
      ? String((rawBody as Record<string, unknown>).slug).trim()
      : "";

  const validated = validateNoteSaveInput(slug, {
    ...(rawBody && typeof rawBody === "object" ? rawBody : {}),
    create: true,
  });
  if (!validated.ok) {
    return studioJson({ error: validated.error }, { status: 400 });
  }

  const { frontmatter, body, action } = validated.data;
  const serialized = serializeNoteMdx(frontmatter, body);
  const commitMessage =
    action === "publish"
      ? `content(notes): publish ${slug}`
      : `content(notes): save draft ${slug}`;

  try {
    const writeResult = await writeRepoFile({
      repoPath: getNoteRepoPath(slug),
      allowedPrefix: NOTES_PREFIX,
      contentBuffer: Buffer.from(serialized, "utf8"),
      message: commitMessage,
      create: true,
      existsMessage: NOTE_EXISTS_MESSAGE,
      target: "ngopi",
    });

    const revalidated = revalidateNgopiCache([getNgopiNoteCacheTag(slug)]);

    return studioJson(
      {
        note: {
          ...frontmatter,
          plainTitle: stripInlineMarkdown(frontmatter.title),
          plainDesc: stripInlineMarkdown(frontmatter.desc),
          body,
        },
        sha: writeResult.sha,
        commitSha: writeResult.commitSha,
        commitUrl: writeResult.commitUrl,
        revalidated,
        deployed: false,
        actionsUrl: "",
      },
      { status: 201 },
    );
  } catch (error) {
    return studioErrorResponse(error, "Failed to create note");
  }
}
