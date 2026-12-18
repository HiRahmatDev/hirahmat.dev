import { type NextRequest } from "next/server";

import {
  getArticleRepoPath,
  parseArticleMdx,
  serializeArticleMdx,
} from "@/app/lib/content/frontmatter";
import {
  extractTocFromMarkdown,
  stripInlineMarkdown,
} from "@/app/lib/content/markdown";
import type { Article, ArticleLocale } from "@/app/lib/content/types";
import {
  deployAfterCommit,
  requireStudioSession,
  studioErrorResponse,
  studioJson,
} from "@/app/lib/studio/api-helpers";
import {
  ARTICLE_EXISTS_MESSAGE,
  deleteRepoFile,
  readRepoTextFile,
  writeRepoFile,
} from "@/app/lib/studio/github";
import {
  type ExistingArticleState,
  validateArticleSaveInput,
  validateArticleSlug,
  validateLocalizedArticleSaveInput,
} from "@/app/lib/studio/validation";

interface LocalizedArticleEntry {
  article: Article;
  sha: string;
}

function buildArticlePayload(
  slug: string,
  content: string,
  contentLocale: ArticleLocale,
  availableLocales: ArticleLocale[],
): Article {
  const { frontmatter, body } = parseArticleMdx(content, slug);
  return {
    ...frontmatter,
    slug: frontmatter.slug || slug,
    plainTitle: stripInlineMarkdown(frontmatter.title),
    plainDesc: stripInlineMarkdown(frontmatter.desc),
    contentLocale,
    availableLocales,
    body,
    toc: extractTocFromMarkdown(body),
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

  const localeParam = request.nextUrl.searchParams.get("locale");
  const preferredLocale: ArticleLocale = localeParam === "id" ? "id" : "en";

  try {
    const [enFile, idFile] = await Promise.all([
      readRepoTextFile(getArticleRepoPath(slug, "en"), "content/articles/"),
      readRepoTextFile(getArticleRepoPath(slug, "id"), "content/articles/"),
    ]);

    if (!enFile && !idFile) {
      return studioJson({ error: "Article not found" }, { status: 404 });
    }

    const availableLocales: ArticleLocale[] = [];
    if (enFile) availableLocales.push("en");
    if (idFile) availableLocales.push("id");

    const enEntry: LocalizedArticleEntry | null = enFile
      ? {
          article: buildArticlePayload(slug, enFile.content, "en", availableLocales),
          sha: enFile.sha,
        }
      : null;

    const idEntry: LocalizedArticleEntry | null = idFile
      ? {
          article: buildArticlePayload(slug, idFile.content, "id", availableLocales),
          sha: idFile.sha,
        }
      : null;

    const primary =
      preferredLocale === "id" ? (idEntry ?? enEntry)! : (enEntry ?? idEntry)!;

    return studioJson({
      article: primary.article,
      sha: primary.sha,
      locales: {
        en: enEntry,
        id: idEntry,
      },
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

  const isMultiLocale =
    Boolean(rawBody) &&
    typeof rawBody === "object" &&
    !Array.isArray(rawBody) &&
    "locales" in (rawBody as Record<string, unknown>) &&
    Boolean((rawBody as Record<string, unknown>).locales);

  if (isMultiLocale) {
    const slugCheck = validateArticleSlug(slug);
    if (!slugCheck.ok) {
      return studioJson({ error: slugCheck.error }, { status: 400 });
    }

    const isCreate = (rawBody as Record<string, unknown>).create === true;

    let enExistingFile: { content: string; sha: string } | null = null;
    let idExistingFile: { content: string; sha: string } | null = null;
    try {
      [enExistingFile, idExistingFile] = await Promise.all([
        readRepoTextFile(getArticleRepoPath(slug, "en"), "content/articles/"),
        readRepoTextFile(getArticleRepoPath(slug, "id"), "content/articles/"),
      ]);
    } catch (error) {
      return studioErrorResponse(error, "Failed to read article");
    }

    if (isCreate && (enExistingFile || idExistingFile)) {
      return studioJson({ error: ARTICLE_EXISTS_MESSAGE }, { status: 409 });
    }
    if (!isCreate && !enExistingFile && !idExistingFile) {
      return studioJson({ error: "Article not found" }, { status: 404 });
    }

    const existingByLocale: Partial<
      Record<ArticleLocale, ExistingArticleState & { sha?: string }>
    > = {};
    if (enExistingFile) {
      const fm = parseArticleMdx(enExistingFile.content, slug).frontmatter;
      existingByLocale.en = {
        status: fm.status,
        publishedOn: fm.publishedOn,
        sha: enExistingFile.sha,
      };
    }
    if (idExistingFile) {
      const fm = parseArticleMdx(idExistingFile.content, slug).frontmatter;
      existingByLocale.id = {
        status: fm.status,
        publishedOn: fm.publishedOn,
        sha: idExistingFile.sha,
      };
    }

    const validated = validateLocalizedArticleSaveInput(
      slug,
      rawBody,
      existingByLocale,
    );
    if (!validated.ok) {
      return studioJson({ error: validated.error }, { status: 400 });
    }

    const { locales: toWrite, action } = validated.data;
    const savedEntries: Partial<Record<ArticleLocale, LocalizedArticleEntry>> =
      {};
    let lastCommitSha = "";
    let lastCommitUrl = "";

    const availableLocales: ArticleLocale[] = [];
    if (toWrite.some((item) => item.locale === "en") || enExistingFile) {
      availableLocales.push("en");
    }
    if (toWrite.some((item) => item.locale === "id") || idExistingFile) {
      availableLocales.push("id");
    }

    try {
      for (const item of toWrite) {
        const serialized = serializeArticleMdx(item.frontmatter, item.body);
        const langSuffix = item.locale === "en" ? " (en)" : " (id)";
        const commitMessage =
          action === "publish"
            ? `content(articles): publish ${slug}${langSuffix}`
            : action === "unpublish"
              ? `content(articles): unpublish ${slug}${langSuffix}`
              : item.frontmatter.status === "published"
                ? `content(articles): update ${slug}${langSuffix}`
                : `content(articles): save draft ${slug}${langSuffix}`;

        const writeResult = await writeRepoFile({
          repoPath: getArticleRepoPath(slug, item.locale),
          allowedPrefix: "content/articles/",
          contentBuffer: Buffer.from(serialized, "utf8"),
          message: commitMessage,
          create: item.create,
          sha: item.sha,
          existsMessage: ARTICLE_EXISTS_MESSAGE,
        });

        lastCommitSha = writeResult.commitSha;
        lastCommitUrl = writeResult.commitUrl;
        savedEntries[item.locale] = {
          article: {
            ...item.frontmatter,
            plainTitle: stripInlineMarkdown(item.frontmatter.title),
            plainDesc: stripInlineMarkdown(item.frontmatter.desc),
            contentLocale: item.locale,
            availableLocales,
            body: item.body,
            toc: extractTocFromMarkdown(item.body),
          },
          sha: writeResult.sha,
        };
      }

      if (!savedEntries.en && enExistingFile) {
        savedEntries.en = {
          article: buildArticlePayload(
            slug,
            enExistingFile.content,
            "en",
            availableLocales,
          ),
          sha: enExistingFile.sha,
        };
      }
      if (!savedEntries.id && idExistingFile) {
        savedEntries.id = {
          article: buildArticlePayload(
            slug,
            idExistingFile.content,
            "id",
            availableLocales,
          ),
          sha: idExistingFile.sha,
        };
      }

      const deploy =
        action === "publish" || action === "unpublish"
          ? await deployAfterCommit()
          : { deployed: false, actionsUrl: "" };

      const primary = (savedEntries.en ?? savedEntries.id)!;

      return studioJson({
        article: primary.article,
        sha: primary.sha,
        locales: {
          en: savedEntries.en ?? null,
          id: savedEntries.id ?? null,
        },
        commitSha: lastCommitSha,
        commitUrl: lastCommitUrl,
        ...deploy,
      });
    } catch (error) {
      return studioErrorResponse(error, "Failed to save article");
    }
  }

  // Legacy single-locale PUT path (backward compatible)
  const targetLocale: ArticleLocale =
    Boolean(rawBody) &&
    typeof rawBody === "object" &&
    (rawBody as Record<string, unknown>).locale === "en"
      ? "en"
      : "id";
  const repoPath = getArticleRepoPath(slug, targetLocale);

  const isCreate =
    Boolean(rawBody) &&
    typeof rawBody === "object" &&
    (rawBody as Record<string, unknown>).create === true;
  let existing: ExistingArticleState | undefined;
  if (!isCreate && validateArticleSlug(slug).ok) {
    try {
      const current = await readRepoTextFile(repoPath, "content/articles/");
      if (!current) {
        return studioJson({ error: "Article not found" }, { status: 404 });
      }
      const parsed = parseArticleMdx(current.content, slug).frontmatter;
      existing = { status: parsed.status, publishedOn: parsed.publishedOn };
    } catch (error) {
      return studioErrorResponse(error, "Failed to read article");
    }
  }

  const validated = validateArticleSaveInput(slug, rawBody, existing);
  if (!validated.ok) {
    return studioJson({ error: validated.error }, { status: 400 });
  }

  const { frontmatter, body, action, create, sha } = validated.data;
  const serialized = serializeArticleMdx(frontmatter, body);
  const commitMessage =
    action === "publish"
      ? `content(articles): publish ${slug}`
      : action === "unpublish"
        ? `content(articles): unpublish ${slug}`
        : frontmatter.status === "published"
          ? `content(articles): update ${slug}`
          : `content(articles): save draft ${slug}`;

  try {
    const writeResult = await writeRepoFile({
      repoPath,
      allowedPrefix: "content/articles/",
      contentBuffer: Buffer.from(serialized, "utf8"),
      message: commitMessage,
      create,
      sha,
      existsMessage: ARTICLE_EXISTS_MESSAGE,
    });

    const deploy =
      action === "publish" || action === "unpublish"
        ? await deployAfterCommit()
        : { deployed: false, actionsUrl: "" };

    return studioJson({
      article: {
        ...frontmatter,
        plainTitle: stripInlineMarkdown(frontmatter.title),
        plainDesc: stripInlineMarkdown(frontmatter.desc),
        contentLocale: targetLocale,
        availableLocales: [targetLocale],
        body,
        toc: extractTocFromMarkdown(body),
      },
      sha: writeResult.sha,
      commitSha: writeResult.commitSha,
      commitUrl: writeResult.commitUrl,
      ...deploy,
    });
  } catch (error) {
    return studioErrorResponse(error, "Failed to save article");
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
  let shas: Partial<Record<ArticleLocale, string>> | undefined;
  let deploy = false;
  try {
    const body = (await request.json().catch(() => null)) as {
      sha?: string;
      shas?: Partial<Record<ArticleLocale, string>>;
      deploy?: boolean;
    } | null;
    sha = typeof body?.sha === "string" ? body.sha : undefined;
    shas = body?.shas;
    deploy = body?.deploy === true;
  } catch {
    // optional body
  }

  try {
    const [enFile, idFile] = await Promise.all([
      readRepoTextFile(getArticleRepoPath(slug, "en"), "content/articles/"),
      readRepoTextFile(getArticleRepoPath(slug, "id"), "content/articles/"),
    ]);

    if (!enFile && !idFile) {
      return studioJson({ error: "Article not found" }, { status: 404 });
    }

    let lastCommitUrl = "";
    if (enFile) {
      const res = await deleteRepoFile({
        repoPath: getArticleRepoPath(slug, "en"),
        allowedPrefix: "content/articles/",
        message: `content(articles): remove ${slug} (en)`,
        sha: shas?.en || enFile.sha,
      });
      lastCommitUrl = res.commitUrl;
    }
    if (idFile) {
      const res = await deleteRepoFile({
        repoPath: getArticleRepoPath(slug, "id"),
        allowedPrefix: "content/articles/",
        message: `content(articles): remove ${slug}`,
        sha: shas?.id || sha || idFile.sha,
      });
      lastCommitUrl = res.commitUrl;
    }

    const outcome = deploy
      ? await deployAfterCommit()
      : { deployed: false, actionsUrl: "" };

    return studioJson({
      deleted: true,
      commitUrl: lastCommitUrl,
      ...outcome,
    });
  } catch (error) {
    return studioErrorResponse(error, "Failed to delete article");
  }
}
