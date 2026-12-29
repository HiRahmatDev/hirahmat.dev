import crypto from "node:crypto";
import { type NextRequest } from "next/server";

import {
  getNgopiMediaCacheTag,
  revalidateNgopiCache,
} from "@/app/lib/ngopi-cache";
import {
  requireStudioSession,
  studioErrorResponse,
  studioJson,
} from "@/app/lib/studio/api-helpers";
import { listRepoDirectory, writeRepoFile } from "@/app/lib/studio/github";
import {
  isUploadTooLarge,
  sanitizeImageFilename,
  validateImageUpload,
} from "@/app/lib/studio/validation";

const ALLOWED_EXTENSIONS = /\.(png|jpe?g|webp|gif)$/i;

export async function GET(request: NextRequest) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  const scope = request.nextUrl.searchParams.get("scope");

  try {
    if (scope === "ngopi") {
      const noteImages = await listRepoDirectory(
        "content/notes-media",
        "content/notes-media",
        { target: "ngopi" },
      );
      const items = noteImages
        .filter((e) => e.type === "file" && ALLOWED_EXTENSIONS.test(e.name))
        .map((e) => ({
          name: e.name,
          url: `/ngopi/media/${e.name}`,
          folder: "notes-media" as const,
          sha: e.sha,
        }));
      return studioJson({ items });
    }

    const [contentImages, legacyImages] = await Promise.all([
      listRepoDirectory("public/content", "public/content"),
      listRepoDirectory("public/images", "public/images"),
    ]);

    const items = [
      ...contentImages
        .filter((e) => e.type === "file" && ALLOWED_EXTENSIONS.test(e.name))
        .map((e) => ({
          name: e.name,
          url: `/content/${e.name}`,
          folder: "content" as const,
          sha: e.sha,
        })),
      ...legacyImages
        .filter((e) => e.type === "file" && ALLOWED_EXTENSIONS.test(e.name))
        .map((e) => ({
          name: e.name,
          url: `/images/${e.name}`,
          folder: "images" as const,
          sha: e.sha,
        })),
    ];

    return studioJson({ items });
  } catch (error) {
    return studioJson(
      {
        error:
          error instanceof Error ? error.message : "Failed to list media files",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  if (isUploadTooLarge(request.headers.get("content-length"))) {
    return studioJson({ error: "Upload exceeds 4 MB limit" }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return studioJson({ error: "Expected multipart/form-data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return studioJson({ error: "Missing image file" }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const validation = validateImageUpload(bytes, file.type);

  if (!validation.ok) {
    return studioJson({ error: validation.error }, { status: 400 });
  }

  const scopeParam =
    request.nextUrl.searchParams.get("scope") ??
    (typeof formData.get("scope") === "string"
      ? String(formData.get("scope"))
      : null);
  const isNgopiScope = scopeParam === "ngopi";

  const suffix = crypto.randomBytes(4).toString("hex");
  const filename = sanitizeImageFilename(file.name, validation.mime, suffix);
  const repoPath = isNgopiScope
    ? `content/notes-media/${filename}`
    : `public/content/${filename}`;
  const allowedPrefix = isNgopiScope
    ? "content/notes-media/"
    : "public/content/";
  const publicPath = isNgopiScope
    ? `/ngopi/media/${filename}`
    : `/content/${filename}`;

  try {
    const writeResult = await writeRepoFile({
      repoPath,
      allowedPrefix,
      contentBuffer: Buffer.from(bytes),
      message: isNgopiScope
        ? `content(ngopi-media): upload ${filename}`
        : `content(media): upload ${filename}`,
      create: true,
      target: isNgopiScope ? "ngopi" : "studio",
    });

    if (isNgopiScope) {
      revalidateNgopiCache([getNgopiMediaCacheTag(filename)]);
    }

    return studioJson(
      {
        url: publicPath,
        publicPath,
        filename,
        mime: validation.mime,
        commitUrl: writeResult.commitUrl,
      },
      { status: 201 },
    );
  } catch (error) {
    return studioErrorResponse(error, "Failed to upload image");
  }
}
