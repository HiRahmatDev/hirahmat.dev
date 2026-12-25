import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";

import {
  NGOPI_COOKIE_NAME,
  verifyGateCookieValue,
} from "@/app/lib/ngopi-gate";
import {
  getNgopiSecurityHeaders,
  isLocalOrPreviewHost,
  isNgopiHostname,
} from "@/app/lib/ngopi-host";
import {
  getNgopiMediaContentTypeFromExtension,
  isNgopiMediaAllowedForSlugs,
  isValidNgopiMediaFilename,
} from "@/app/lib/ngopi-media";
import { detectImageMimeFromMagicBytes } from "@/app/lib/studio/validation";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ filename: string }> },
) {
  const host = request.headers.get("host");
  const securityHeaders = getNgopiSecurityHeaders(host);

  if (!isNgopiHostname(host) && !isLocalOrPreviewHost(host)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  const { filename } = await context.params;
  if (!isValidNgopiMediaFilename(filename)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  const gateCookie = verifyGateCookieValue(
    request.cookies.get(NGOPI_COOKIE_NAME)?.value,
  );
  if (!gateCookie) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  if (gateCookie.scope === "slugs") {
    const allowed = await isNgopiMediaAllowedForSlugs(
      filename,
      gateCookie.slugs,
    );
    if (!allowed) {
      return new NextResponse("Not Found", {
        status: 404,
        headers: securityHeaders,
      });
    }
  }

  const mediaDir = path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    "content",
    "notes-media",
  );
  const filePath = path.resolve(mediaDir, filename);
  if (!filePath.startsWith(`${mediaDir}${path.sep}`)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  let bytes: Buffer;
  try {
    bytes = await fs.readFile(/*turbopackIgnore: true*/ filePath);
  } catch {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  const contentType =
    detectImageMimeFromMagicBytes(new Uint8Array(bytes)) ??
    getNgopiMediaContentTypeFromExtension(path.extname(filename));
  if (!contentType) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...securityHeaders,
      "Content-Type": contentType,
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
