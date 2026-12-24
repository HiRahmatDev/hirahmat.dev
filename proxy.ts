import { NextResponse, type NextRequest } from "next/server";

import {
  BRAIN_PUBLIC_ORIGIN,
  buildBrainUpstreamUrl,
  isBrainHostname,
} from "@/app/lib/brain-host";
import {
  LOCALE_COOKIE_NAME,
  resolveLocaleRedirect,
} from "@/app/lib/i18n/config";
import {
  getPreviewNoIndexHeaders,
  isPreviewHostname,
} from "@/app/lib/preview-host";
import {
  getStudioSecurityHeaders,
  isLocalDevHostname,
  isStudioHostname,
} from "@/app/lib/studio/security";

const PASSTHROUGH_PREFIXES = ["/images/", "/content/", "/svgs/"];
const STUDIO_PUBLIC_NOT_FOUND_PATH = "/__studio-not-found__";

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

  // 0. Dedicated MCP brain hostname (brain.hirahmat.dev -> Cloudflare Worker)
  if (isBrainHostname(host)) {
    const upstreamUrl = buildBrainUpstreamUrl(pathname, request.nextUrl.search);
    const requestHeaders = new Headers(request.headers);
    requestHeaders.delete("host");
    requestHeaders.set("x-brain-public-origin", BRAIN_PUBLIC_ORIGIN);
    return NextResponse.rewrite(upstreamUrl, {
      request: { headers: requestHeaders },
    });
  }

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
  const isStudioPagePath =
    pathname === "/studio" || pathname.startsWith("/studio/");
  const isStudioApiPath =
    pathname === "/api/studio" || pathname.startsWith("/api/studio/");

  if (isStudioPagePath || isStudioApiPath) {
    if (!isLocalDevHostname(host)) {
      if (isStudioApiPath) {
        return NextResponse.json(
          { error: "Not Found" },
          {
            status: 404,
            headers: securityHeaders,
          },
        );
      }

      // Rewrite to a guaranteed non-existent route so Next.js renders app/not-found.tsx
      // with HTTP 404 while preserving Studio security headers.
      const notFoundUrl = request.nextUrl.clone();
      notFoundUrl.pathname = STUDIO_PUBLIC_NOT_FOUND_PATH;
      const response = NextResponse.rewrite(notFoundUrl);
      return applyHeaders(response, securityHeaders);
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-studio-base-path", "/studio");
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    return applyHeaders(response, securityHeaders);
  }

  // 3. Public locale routing (EN default at /, ID at /id/...)
  const previewHeaders = isPreviewHostname(host)
    ? getPreviewNoIndexHeaders()
    : null;

  const redirectDecision = resolveLocaleRedirect({
    pathname,
    search: request.nextUrl.search,
    cookieLocale: request.cookies.get(LOCALE_COOKIE_NAME)?.value,
  });

  if (redirectDecision) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = redirectDecision.pathname;
    targetUrl.search = redirectDecision.search;

    const response = NextResponse.redirect(targetUrl, {
      status: redirectDecision.status,
    });
    if (redirectDecision.varyCookie) {
      response.headers.set("Vary", "Cookie");
      response.headers.set("Cache-Control", "private, no-store");
    }
    return previewHeaders ? applyHeaders(response, previewHeaders) : response;
  }

  const response = NextResponse.next();
  return previewHeaders ? applyHeaders(response, previewHeaders) : response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.ico|apple-icon\\.png|opengraph-image\\.png|sitemap\\.xml|robots\\.txt).*)",
  ],
};
