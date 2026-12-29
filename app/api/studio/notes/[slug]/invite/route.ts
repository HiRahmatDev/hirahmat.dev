import { type NextRequest } from "next/server";

import { getNoteRepoPath, parseNoteMdx } from "@/app/lib/content/notes";
import { createInviteToken } from "@/app/lib/ngopi-gate";
import {
  isLocalOrPreviewHost,
  NGOPI_PRODUCTION_ORIGIN,
} from "@/app/lib/ngopi-host";
import {
  requireStudioSession,
  studioErrorResponse,
  studioJson,
} from "@/app/lib/studio/api-helpers";
import { readRepoTextFile } from "@/app/lib/studio/github";
import { validateArticleSlug } from "@/app/lib/studio/validation";

const NOTES_PREFIX = "content/notes/";

export async function POST(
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

  try {
    const file = await readRepoTextFile(getNoteRepoPath(slug), NOTES_PREFIX, {
      target: "ngopi",
    });
    if (!file) {
      return studioJson({ error: "Note not found" }, { status: 404 });
    }

    const { frontmatter } = parseNoteMdx(file.content, slug);
    if (frontmatter.status !== "published") {
      return studioJson(
        { error: "Publish this note first before creating an invite link." },
        { status: 400 },
      );
    }

    const token = createInviteToken(slug);
    if (!token) {
      return studioJson(
        { error: "Invite signing key is not configured" },
        { status: 503 },
      );
    }

    const encoded = encodeURIComponent(token);
    const inviteUrl = `${NGOPI_PRODUCTION_ORIGIN}/${slug}?k=${encoded}`;

    const host = request.headers.get("host");
    let localInviteUrl: string | undefined;
    if (isLocalOrPreviewHost(host) && host) {
      const proto =
        request.headers.get("x-forwarded-proto") === "https" ? "https" : "http";
      localInviteUrl = `${proto}://${host}/ngopi/${slug}?k=${encoded}`;
    }

    return studioJson({
      slug,
      inviteUrl,
      ...(localInviteUrl ? { localInviteUrl } : {}),
    });
  } catch (error) {
    return studioErrorResponse(error, "Failed to generate invite link");
  }
}
