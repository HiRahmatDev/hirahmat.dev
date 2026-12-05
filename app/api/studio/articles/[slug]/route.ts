import { type NextRequest } from "next/server";

import {
  parseArticleMdx,
  serializeArticleMdx,
} from "@/app/lib/content/frontmatter";
import {
  extractTocFromMarkdown,
  stripInlineMarkdown,
} from "@/app/lib/content/markdown";
import { requireStudioSession, studioJson } from "@/app/lib/studio/api-helpers";
import {
  deleteRepoFile,
  readRepoTextFile,
  triggerProductionDeploy,
  writeRepoFile,
} from "@/app/lib/studio/github";
import {
  validateArticleSaveInput,
  validateArticleSlug,
} from "@/app/lib/studio/validation";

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
    const file = await readRepoTextFile(
      auth.session.accessToken,
      `content/articles/${slug}.mdx`,
      "content/articles/",
    );

    if (!file) {
      return studioJson({ error: "Article not found" }, { status: 404 });
    }

    const { frontmatter, body } = parseArticleMdx(file.content, slug);
    return studioJson({
      article: {
        ...frontmatter,
        slug: frontmatter.slug || slug,
        plainTitle: stripInlineMarkdown(frontmatter.title),
        plainDesc: stripInlineMarkdown(frontmatter.desc),
        body,
        toc: extractTocFromMarkdown(body),
      },
      sha: file.sha,
    });
  } catch (error) {
    return studioJson(
      {
        error:
          error instanceof Error ? error.message : "Failed to read article",
      },
      { status: 500 },
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  const { slug } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return studioJson({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validated = validateArticleSaveInput(slug, rawBody);
  if (!validated.ok) {
    return studioJson({ error: validated.error }, { status: 400 });
  }

  const { frontmatter, body, action, sha } = validated.data;
  const serialized = serializeArticleMdx(frontmatter, body);
  const commitMessage =
    action === "publish"
      ? `content(articles): publish ${slug}`
      : `content(articles): save draft ${slug}`;

  try {
    const writeResult = await writeRepoFile(auth.session.accessToken, {
      repoPath: `content/articles/${slug}.mdx`,
      allowedPrefix: "content/articles/",
      contentBuffer: Buffer.from(serialized, "utf8"),
      message: commitMessage,
      sha,
    });

    let actionsUrl = "";
    let deployed = false;

    if (action === "publish") {
      const deployResult = await triggerProductionDeploy(
        auth.session.accessToken,
      );
      actionsUrl = deployResult.actionsUrl;
      deployed = deployResult.dispatched;
    }

    return studioJson({
      article: {
        ...frontmatter,
        plainTitle: stripInlineMarkdown(frontmatter.title),
        plainDesc: stripInlineMarkdown(frontmatter.desc),
        body,
        toc: extractTocFromMarkdown(body),
      },
      sha: writeResult.sha,
      commitSha: writeResult.commitSha,
      commitUrl: writeResult.commitUrl,
      deployed,
      actionsUrl,
    });
  } catch (error) {
    return studioJson(
      {
        error:
          error instanceof Error ? error.message : "Failed to save article",
      },
      { status: 500 },
    );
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
  let deploy = false;
  try {
    const body = (await request.json().catch(() => null)) as {
      sha?: string;
      deploy?: boolean;
    } | null;
    sha = typeof body?.sha === "string" ? body.sha : undefined;
    deploy = body?.deploy === true;
  } catch {
    // optional body
  }

  try {
    const result = await deleteRepoFile(auth.session.accessToken, {
      repoPath: `content/articles/${slug}.mdx`,
      allowedPrefix: "content/articles/",
      message: `content(articles): remove ${slug}`,
      sha,
    });

    let actionsUrl = "";
    let deployed = false;
    if (deploy) {
      const deployResult = await triggerProductionDeploy(
        auth.session.accessToken,
      );
      actionsUrl = deployResult.actionsUrl;
      deployed = deployResult.dispatched;
    }

    return studioJson({
      deleted: true,
      commitUrl: result.commitUrl,
      deployed,
      actionsUrl,
    });
  } catch (error) {
    return studioJson(
      {
        error:
          error instanceof Error ? error.message : "Failed to delete article",
      },
      { status: 500 },
    );
  }
}
