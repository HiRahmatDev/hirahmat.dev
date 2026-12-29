import { type NextRequest } from "next/server";

import {
  getNoteRepoPath,
  parseNoteMdx,
  serializeNoteMdx,
  type Note,
  type NoteStatus,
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
  deleteRepoFile,
  readRepoTextFile,
  writeRepoFile,
} from "@/app/lib/studio/github";
import {
  validateArticleSlug,
  validateNoteSaveInput,
} from "@/app/lib/studio/validation";

const NOTES_PREFIX = "content/notes/";
const NOTE_EXISTS_MESSAGE = "A note with this slug already exists.";

function buildNotePayload(slug: string, content: string): Note {
  const { frontmatter, body } = parseNoteMdx(content, slug);
  return {
    ...frontmatter,
    slug: frontmatter.slug || slug,
    plainTitle: stripInlineMarkdown(frontmatter.title),
    plainDesc: stripInlineMarkdown(frontmatter.desc),
    body,
  };
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  const { slug } = await context.params;
  const slugCheck = validateArticleSlug(slug);
  if (!slugCheck.ok) {
    return studioJson({ error: slugCheck.error }, { status: 400 });
  }

  try {
    const file = await readRepoTextFile(getNoteRepoPath(slug), NOTES_PREFIX, {
      target: "ngopi",
    });
    if (!file) {
      return studioJson({ error: "Note not found" }, { status: 404 });
    }

    return studioJson({
      note: buildNotePayload(slug, file.content),
      sha: file.sha,
    });
  } catch (error) {
    return studioErrorResponse(error, "Failed to read note");
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  const { slug } = await context.params;
  const slugCheck = validateArticleSlug(slug);
  if (!slugCheck.ok) {
    return studioJson({ error: slugCheck.error }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return studioJson({ error: "Invalid JSON body" }, { status: 400 });
  }

  const isCreate =
    Boolean(rawBody) &&
    typeof rawBody === "object" &&
    !Array.isArray(rawBody) &&
    (rawBody as Record<string, unknown>).create === true;

  const repoPath = getNoteRepoPath(slug);
  let existing: { status: NoteStatus; publishedOn: string } | undefined;

  if (!isCreate) {
    try {
      const current = await readRepoTextFile(repoPath, NOTES_PREFIX, {
        target: "ngopi",
      });
      if (!current) {
        return studioJson({ error: "Note not found" }, { status: 404 });
      }
      const parsed = parseNoteMdx(current.content, slug).frontmatter;
      existing = { status: parsed.status, publishedOn: parsed.publishedOn };
    } catch (error) {
      return studioErrorResponse(error, "Failed to read note");
    }
  }

  const validated = validateNoteSaveInput(slug, rawBody, existing);
  if (!validated.ok) {
    return studioJson({ error: validated.error }, { status: 400 });
  }

  const { frontmatter, body, action, create, sha } = validated.data;
  const serialized = serializeNoteMdx(frontmatter, body);
  const commitMessage =
    action === "publish"
      ? `content(notes): publish ${slug}`
      : action === "unpublish"
        ? `content(notes): unpublish ${slug}`
        : frontmatter.status === "published"
          ? `content(notes): update ${slug}`
          : `content(notes): save draft ${slug}`;

  try {
    const writeResult = await writeRepoFile({
      repoPath,
      allowedPrefix: NOTES_PREFIX,
      contentBuffer: Buffer.from(serialized, "utf8"),
      message: commitMessage,
      create,
      sha,
      existsMessage: NOTE_EXISTS_MESSAGE,
      target: "ngopi",
    });

    const revalidated = revalidateNgopiCache([getNgopiNoteCacheTag(slug)]);

    return studioJson({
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
    });
  } catch (error) {
    return studioErrorResponse(error, "Failed to save note");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  const { slug } = await context.params;
  const slugCheck = validateArticleSlug(slug);
  if (!slugCheck.ok) {
    return studioJson({ error: slugCheck.error }, { status: 400 });
  }

  let sha: string | undefined;
  try {
    const body = (await request.json().catch(() => null)) as {
      sha?: string;
    } | null;
    sha = typeof body?.sha === "string" ? body.sha : undefined;
  } catch {
    // optional body
  }

  const repoPath = getNoteRepoPath(slug);
  try {
    const existing = await readRepoTextFile(repoPath, NOTES_PREFIX, {
      target: "ngopi",
    });
    if (!existing) {
      return studioJson({ error: "Note not found" }, { status: 404 });
    }

    const res = await deleteRepoFile({
      repoPath,
      allowedPrefix: NOTES_PREFIX,
      message: `content(notes): remove ${slug}`,
      sha: sha || existing.sha,
      target: "ngopi",
    });

    const revalidated = revalidateNgopiCache([getNgopiNoteCacheTag(slug)]);

    return studioJson({
      deleted: true,
      commitUrl: res.commitUrl,
      revalidated,
      deployed: false,
      actionsUrl: "",
    });
  } catch (error) {
    return studioErrorResponse(error, "Failed to delete note");
  }
}
