import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import {
  requireStudioSession,
  studioErrorResponse,
  studioJson,
} from "@/app/lib/studio/api-helpers";
import { readRepoBinaryFile } from "@/app/lib/studio/github";
import { parseSingleByteRange } from "@/app/lib/studio/http-range";
import { getStudioSecurityHeaders } from "@/app/lib/studio/security";
import {
  detectImageMimeFromMagicBytes,
  detectMediaMimeFromMagicBytes,
  validateStudioMediaPath,
} from "@/app/lib/studio/validation";

const GIT_SHA1_RE = /^[0-9a-f]{40}$/;

function computeGitBlobSha1(bytes: Uint8Array): string {
  return crypto
    .createHash("sha1")
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest("hex");
}

function matchesIfNoneMatch(headerValue: string | null, etag: string): boolean {
  if (!headerValue) return false;
  return headerValue
    .split(",")
    .some((token) => token.trim() === etag);
}

/**
 * Authenticated media bytes for /content/*, /images/* (images + mp4/webm),
 * and private /ngopi/media/* (images only) assets so Studio previews work for
 * files committed to main or stored outside public/. Supports RFC 7233 single
 * byte-range requests (206 Partial Content) for smooth Safari/Chrome video
 * playback, ETag/304 validation, and private immutable caching when `?v=<sha>`
 * matches the Git blob SHA-1 of the bytes.
 */
export async function GET(request: NextRequest) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  const pathCheck = validateStudioMediaPath(
    request.nextUrl.searchParams.get("path"),
  );
  if (!pathCheck.ok) {
    return studioJson({ error: pathCheck.error }, { status: 400 });
  }

  try {
    const isNgopiMedia = pathCheck.allowedPrefix === "content/notes-media/";
    const bytes = await readRepoBinaryFile(
      pathCheck.repoPath,
      pathCheck.allowedPrefix,
      isNgopiMedia ? { target: "ngopi" } : undefined,
    );
    if (!bytes) {
      return studioJson({ error: "Media not found" }, { status: 404 });
    }

    const view = new Uint8Array(bytes);
    const mime =
      pathCheck.allowedPrefix === "content/notes-media/"
        ? detectImageMimeFromMagicBytes(view)
        : detectMediaMimeFromMagicBytes(view);
    if (!mime) {
      return studioJson({ error: "Unsupported media format" }, { status: 415 });
    }

    const blobSha = computeGitBlobSha1(view);
    const etag = `"${blobSha}"`;
    const versionParam = request.nextUrl.searchParams.get("v");
    const isImmutableVersionMatch =
      typeof versionParam === "string" &&
      GIT_SHA1_RE.test(versionParam) &&
      versionParam === blobSha;
    const cacheControl = isImmutableVersionMatch
      ? "private, max-age=31536000, immutable"
      : "private, no-store";

    const rangeHeader = request.headers.get("range");
    if (rangeHeader) {
      const parsedRange = parseSingleByteRange(rangeHeader, view.length);
      if (!parsedRange.ok) {
        return new NextResponse(null, {
          status: 416,
          headers: {
            ...getStudioSecurityHeaders(),
            "Content-Range": `bytes */${view.length}`,
            "Accept-Ranges": "bytes",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
          },
        });
      }

      const slice = view.slice(parsedRange.start, parsedRange.end + 1);
      return new NextResponse(slice, {
        status: 206,
        headers: {
          ...getStudioSecurityHeaders(),
          "Content-Type": mime,
          "Content-Length": String(parsedRange.length),
          "Content-Range": `bytes ${parsedRange.start}-${parsedRange.end}/${view.length}`,
          "Accept-Ranges": "bytes",
          ETag: etag,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": cacheControl,
        },
      });
    }

    if (matchesIfNoneMatch(request.headers.get("if-none-match"), etag)) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ...getStudioSecurityHeaders(),
          ETag: etag,
          "Accept-Ranges": "bytes",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": cacheControl,
        },
      });
    }

    return new NextResponse(view, {
      status: 200,
      headers: {
        ...getStudioSecurityHeaders(),
        "Content-Type": mime,
        "Content-Length": String(view.length),
        "Accept-Ranges": "bytes",
        ETag: etag,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": cacheControl,
      },
    });
  } catch (error) {
    return studioErrorResponse(error, "Failed to read media");
  }
}
