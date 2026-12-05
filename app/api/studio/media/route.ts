import crypto from "node:crypto";
import { type NextRequest } from "next/server";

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

  try {
    const [contentImages, legacyImages] = await Promise.all([
      listRepoDirectory(
        auth.session.accessToken,
        "public/content",
        "public/content",
      ),
      listRepoDirectory(
        auth.session.accessToken,
        "public/images",
        "public/images",
      ),
    ]);

    const items = [
      ...contentImages
        .filter((e) => e.type === "file" && ALLOWED_EXTENSIONS.test(e.name))
        .map((e) => ({
          name: e.name,
          url: `/content/${e.name}`,
          folder: "content" as const,
        })),
      ...legacyImages
        .filter((e) => e.type === "file" && ALLOWED_EXTENSIONS.test(e.name))
        .map((e) => ({
          name: e.name,
          url: `/images/${e.name}`,
          folder: "images" as const,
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

  const suffix = crypto.randomBytes(4).toString("hex");
  const filename = sanitizeImageFilename(file.name, validation.mime, suffix);
  const repoPath = `public/content/${filename}`;

  try {
    const writeResult = await writeRepoFile(auth.session.accessToken, {
      repoPath,
      allowedPrefix: "public/content/",
      contentBuffer: Buffer.from(bytes),
      message: `content(media): upload ${filename}`,
      create: true,
    });

    return studioJson(
      {
        url: `/content/${filename}`,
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
