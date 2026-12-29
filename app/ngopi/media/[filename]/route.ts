import { NextResponse, type NextRequest } from "next/server";

import { readNgopiMediaBytes } from "@/app/lib/content/notes";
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

  let bytes: Uint8Array | null;
  try {
    bytes = await readNgopiMediaBytes(filename);
  } catch {
    return new NextResponse("Bad Gateway", {
      status: 502,
      headers: {
        ...securityHeaders,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  if (!bytes) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  const contentType = detectImageMimeFromMagicBytes(bytes);
  if (!contentType) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      ...securityHeaders,
      "Content-Type": contentType,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
