import { NextResponse, type NextRequest } from "next/server";

import {
  getStudioSecurityHeaders,
  isLocalDevHostname,
  isStudioHostname,
} from "@/app/lib/studio/security";

const PASSTHROUGH_PREFIXES = ["/images/", "/content/", "/svgs/"];

function applyHeaders(
  response: NextResponse,
  headers: Record<string, string>,
): NextResponse {
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

export function proxy(request: NextRequest) {
  // Only the Host header is trusted; x-forwarded-host is client-spoofable.
  const host = request.headers.get("host");
  const { pathname } = request.nextUrl;
  const securityHeaders = getStudioSecurityHeaders();

  // 1. Dedicated studio hostname (studio.hirahmat.dev / studio.localhost)
  if (isStudioHostname(host)) {
    if (PASSTHROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      return NextResponse.next();
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-studio-base-path", "");

    if (pathname.startsWith("/api/studio")) {
      const response = NextResponse.next({
        request: { headers: requestHeaders },
      });
      return applyHeaders(response, securityHeaders);
    }

    if (pathname === "/studio" || pathname.startsWith("/studio/")) {
      const response = NextResponse.next({
        request: { headers: requestHeaders },
      });
      return applyHeaders(response, securityHeaders);
    }

    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = pathname === "/" ? "/studio" : `/studio${pathname}`;
    const response = NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
    return applyHeaders(response, securityHeaders);
  }

  // 2. Public hosts vs local dev for /studio* and /api/studio*
  const isStudioPath =
    pathname === "/studio" ||
    pathname.startsWith("/studio/") ||
    pathname === "/api/studio" ||
    pathname.startsWith("/api/studio/");

  if (isStudioPath) {
    if (!isLocalDevHostname(host)) {
      return new NextResponse("Not Found", {
        status: 404,
        headers: securityHeaders,
      });
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-studio-base-path", "/studio");
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    return applyHeaders(response, securityHeaders);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.ico|apple-icon\\.png|opengraph-image\\.png|sitemap\\.xml|robots\\.txt).*)",
  ],
};
