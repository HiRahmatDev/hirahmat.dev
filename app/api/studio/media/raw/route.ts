import { NextResponse, type NextRequest } from "next/server";

import {
  requireStudioSession,
  studioErrorResponse,
  studioJson,
} from "@/app/lib/studio/api-helpers";
import { readRepoBinaryFile } from "@/app/lib/studio/github";
import { getStudioSecurityHeaders } from "@/app/lib/studio/security";
import {
  detectImageMimeFromMagicBytes,
  validateStudioMediaPath,
} from "@/app/lib/studio/validation";

/**
 * Authenticated image bytes for /content/* assets so Studio previews work for
 * uploads that are committed but not deployed yet.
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
    const bytes = await readRepoBinaryFile(
      auth.session.accessToken,
      pathCheck.repoPath,
      "public/content/",
    );
    if (!bytes) {
      return studioJson({ error: "Media not found" }, { status: 404 });
    }

    const mime = detectImageMimeFromMagicBytes(new Uint8Array(bytes));
    if (!mime) {
      return studioJson({ error: "Unsupported image format" }, { status: 415 });
    }

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        ...getStudioSecurityHeaders(),
        "Content-Type": mime,
        "Content-Length": String(bytes.length),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return studioErrorResponse(error, "Failed to read media");
  }
}
