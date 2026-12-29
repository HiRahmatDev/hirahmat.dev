import { NextResponse, type NextRequest } from "next/server";

import {
  BRAIN_PUBLIC_ORIGIN,
  buildBrainUpstreamUrl,
  isBrainHostname,
} from "@/app/lib/brain-host";
import { isValidSlug } from "@/app/lib/content/frontmatter";
import {
  LOCALE_COOKIE_NAME,
  resolveLocaleRedirect,
} from "@/app/lib/i18n/config";
import {
  canAccessNgopiListing,
  canAccessNgopiSlug,
  mintCookieForInvitedSlug,
  NGOPI_COOKIE_NAME,
  NGOPI_COOKIE_TTL_SECONDS,
  verifyGateCookieValue,
  verifyHandoffToken,
  verifyInviteToken,
} from "@/app/lib/ngopi-gate";
import {
  buildNgopiRedirectUrl,
  getNgopiSecurityHeaders,
  isLocalOrPreviewHost,
  isNgopiHostname,
  NGOPI_PUBLIC_NOT_FOUND_PATH,
  shouldUseSecureNgopiCookie,
} from "@/app/lib/ngopi-host";
import {
  isValidNgopiMediaFilename,
  NGOPI_MEDIA_URL_PREFIX,
} from "@/app/lib/ngopi-media";
import {
  getPreviewNoIndexHeaders,
  isPreviewHostname,
} from "@/app/lib/preview-host";
import {
  getStudioSecurityHeaders,
  isLocalDevHostname,
  isStudioHostname,
} from "@/app/lib/studio/security";
import { isUnknownSubdomainHost } from "@/app/lib/subdomain-host";

const PASSTHROUGH_PREFIXES = ["/images/", "/content/", "/svgs/"];
const STUDIO_PUBLIC_NOT_FOUND_PATH = "/__studio-not-found__";

function isLegacyNgopiImagesPath(pathname: string): boolean {
  return pathname === "/images/ngopi" || pathname.startsWith("/images/ngopi/");
}

function isNgopiMediaPath(pathname: string): boolean {
  return (
    pathname === "/ngopi/media" || pathname.startsWith(NGOPI_MEDIA_URL_PREFIX)
  );
}

function isValidNgopiMediaRequestPath(pathname: string): boolean {
  if (!pathname.startsWith(NGOPI_MEDIA_URL_PREFIX)) return false;
  return isValidNgopiMediaFilename(
    pathname.slice(NGOPI_MEDIA_URL_PREFIX.length),
  );
}

function getStudioHeadersForPath(
  pathname: string,
  securityHeaders: Record<string, string>,
): Record<string, string> {
  if (pathname === "/api/studio/media/raw") {
    const rest = { ...securityHeaders };
    delete rest["Cache-Control"];
    return rest;
  }
  return securityHeaders;
}

function applyHeaders(
  response: NextResponse,
  headers: Record<string, string>,
): NextResponse {
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

function cloneInternalRewriteUrl(
  request: NextRequest,
  pathname: string,
  clearSearch = false,
) {
  const rewriteUrl = request.nextUrl.clone();
  rewriteUrl.pathname = pathname;
  if (clearSearch) {
    rewriteUrl.search = "";
  }
  if (
    isLocalOrPreviewHost(request.headers.get("host")) &&
    (rewriteUrl.hostname === "localhost" ||
      rewriteUrl.hostname === "127.0.0.1")
  ) {
    rewriteUrl.protocol = "http:";
  }
  return rewriteUrl;
}

function buildNgopiNotFoundResponse(
  request: NextRequest,
  ngopiHeaders: Record<string, string>,
): NextResponse {
  const notFoundUrl = cloneInternalRewriteUrl(
    request,
    NGOPI_PUBLIC_NOT_FOUND_PATH,
    true,
  );
  const response = NextResponse.rewrite(notFoundUrl);
  return applyHeaders(response, ngopiHeaders);
}

function handleNgopiGate(
  request: NextRequest,
  options: {
    host: string | null;
    /** Path relative to the ngopi mount (e.g. "/", "/enter", "/sample-note"). */
    relativePath: string;
    /** "" on ngopi.hirahmat.dev, "/ngopi" on local/LAN/Tailscale hosts. */
    basePath: "" | "/ngopi";
    /** Whether we need to rewrite into /ngopi/* internally. */
    rewriteIntoNgopi: boolean;
  },
): NextResponse {
  const { host, relativePath, basePath, rewriteIntoNgopi } = options;
  const ngopiHeaders = getNgopiSecurityHeaders(host);
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const cookiePath = basePath === "/ngopi" ? "/ngopi" : "/";

  // Handoff endpoint (/enter or /ngopi/enter): fail closed with the EXACT same
  // custom 404 page & headers as unknown *.hirahmat.dev when ?t= is absent/invalid
  // so unauthenticated probes cannot fingerprint /enter.
  if (relativePath === "/enter") {
    const handoffToken = request.nextUrl.searchParams.get("t");
    if (!verifyHandoffToken(handoffToken)) {
      return buildNgopiNotFoundResponse(request, ngopiHeaders);
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-ngopi-base-path", basePath);
    if (rewriteIntoNgopi) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = "/ngopi/enter";
      return applyHeaders(
        NextResponse.rewrite(rewriteUrl, {
          request: { headers: requestHeaders },
        }),
        ngopiHeaders,
      );
    }
    return applyHeaders(
      NextResponse.next({ request: { headers: requestHeaders } }),
      ngopiHeaders,
    );
  }

  const rawCookie = request.cookies.get(NGOPI_COOKIE_NAME)?.value;
  const gateCookie = verifyGateCookieValue(rawCookie);

  // Listing route ("/")
  if (relativePath === "/" || relativePath === "") {
    if (!canAccessNgopiListing(gateCookie)) {
      return buildNgopiNotFoundResponse(request, ngopiHeaders);
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-ngopi-base-path", basePath);
    requestHeaders.set("x-ngopi-access", "all");

    if (rewriteIntoNgopi) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = "/ngopi";
      return applyHeaders(
        NextResponse.rewrite(rewriteUrl, {
          request: { headers: requestHeaders },
        }),
        ngopiHeaders,
      );
    }

    return applyHeaders(
      NextResponse.next({ request: { headers: requestHeaders } }),
      ngopiHeaders,
    );
  }

  // Detail route ("/<slug>")
  const trimmed = relativePath.replace(/^\/+|\/+$/g, "");
  if (!trimmed || trimmed.includes("/") || !isValidSlug(trimmed)) {
    return buildNgopiNotFoundResponse(request, ngopiHeaders);
  }
  const slug = trimmed;

  // Check per-slug invite token (?k=)
  const inviteParam = request.nextUrl.searchParams.get("k");
  if (inviteParam !== null) {
    if (!verifyInviteToken(inviteParam, slug)) {
      return buildNgopiNotFoundResponse(request, ngopiHeaders);
    }

    const nextCookieValue = mintCookieForInvitedSlug(slug, rawCookie);
    if (!nextCookieValue) {
      return buildNgopiNotFoundResponse(request, ngopiHeaders);
    }

    const remainingParams = new URLSearchParams(request.nextUrl.searchParams);
    remainingParams.delete("k");
    const nextSearch = remainingParams.toString();
    const cleanUrl = buildNgopiRedirectUrl(
      host,
      forwardedProto,
      request.nextUrl.origin,
      request.nextUrl.pathname,
      nextSearch ? `?${nextSearch}` : "",
    );
    const response = NextResponse.redirect(cleanUrl, { status: 302 });
    response.cookies.set(NGOPI_COOKIE_NAME, nextCookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureNgopiCookie(host, forwardedProto),
      path: cookiePath,
      maxAge: NGOPI_COOKIE_TTL_SECONDS,
    });
    return applyHeaders(response, ngopiHeaders);
  }

  // Otherwise require valid gate cookie (either full "all" or scoped to this slug)
  if (!canAccessNgopiSlug(gateCookie, slug)) {
    return buildNgopiNotFoundResponse(request, ngopiHeaders);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-ngopi-base-path", basePath);
  requestHeaders.set(
    "x-ngopi-access",
    canAccessNgopiListing(gateCookie) ? "all" : "slug",
  );

  if (rewriteIntoNgopi) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = `/ngopi/${slug}`;
    return applyHeaders(
      NextResponse.rewrite(rewriteUrl, {
        request: { headers: requestHeaders },
      }),
      ngopiHeaders,
    );
  }

  return applyHeaders(
    NextResponse.next({ request: { headers: requestHeaders } }),
    ngopiHeaders,
  );
}

export function proxy(request: NextRequest) {
  // Only the Host header is trusted; x-forwarded-host is client-spoofable.
  const host = request.headers.get("host");
  const { pathname } = request.nextUrl;
  const securityHeaders = getStudioSecurityHeaders();

  // 0. Dedicated MCP brain hostname (brain.hirahmat.dev -> Cloudflare Worker)
  if (isBrainHostname(host)) {
    const upstreamUrl = buildBrainUpstreamUrl(pathname, request.nextUrl.search);
    if (!upstreamUrl) {
      return NextResponse.json(
        { error: "Brain upstream is not configured" },
        {
          status: 503,
          headers: {
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
          },
        },
      );
    }
    const requestHeaders = new Headers(request.headers);
    requestHeaders.delete("host");
    requestHeaders.set("x-brain-public-origin", BRAIN_PUBLIC_ORIGIN);
    return NextResponse.rewrite(upstreamUrl, {
      request: { headers: requestHeaders },
    });
  }

  // 0.5. Dedicated secret notes hostname (ngopi.hirahmat.dev / ngopi.localhost)
  if (isNgopiHostname(host)) {
    const ngopiHeaders = getNgopiSecurityHeaders(host);

    // Legacy public/images/ngopi path is permanently removed and blocked.
    if (isLegacyNgopiImagesPath(pathname)) {
      return buildNgopiNotFoundResponse(request, ngopiHeaders);
    }

    // Cookie-gated private note media (/ngopi/media/<filename>)
    if (isNgopiMediaPath(pathname)) {
      const gateCookie = verifyGateCookieValue(
        request.cookies.get(NGOPI_COOKIE_NAME)?.value,
      );
      if (gateCookie && isValidNgopiMediaRequestPath(pathname)) {
        return applyHeaders(NextResponse.next(), ngopiHeaders);
      }
      return buildNgopiNotFoundResponse(request, ngopiHeaders);
    }

    // Only serve static media passthrough when the visitor holds a valid gate cookie,
    // keeping unauthenticated asset probes indistinguishable from unknown *.hirahmat.dev.
    if (PASSTHROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      const gateCookie = verifyGateCookieValue(
        request.cookies.get(NGOPI_COOKIE_NAME)?.value,
      );
      if (gateCookie) {
        return NextResponse.next();
      }
      return buildNgopiNotFoundResponse(request, ngopiHeaders);
    }

    const relativePath =
      pathname === "/ngopi"
        ? "/"
        : pathname.startsWith("/ngopi/")
          ? pathname.slice("/ngopi".length)
          : pathname;

    return handleNgopiGate(request, {
      host,
      relativePath,
      basePath: "",
      rewriteIntoNgopi: !pathname.startsWith("/ngopi"),
    });
  }

  // 1. Dedicated studio hostname (studio.hirahmat.dev / studio.localhost)
  if (isStudioHostname(host)) {
    if (isLegacyNgopiImagesPath(pathname) || isNgopiMediaPath(pathname)) {
      return buildNgopiNotFoundResponse(request, getNgopiSecurityHeaders(host));
    }

    if (PASSTHROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      return NextResponse.next();
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-studio-base-path", "");

    if (pathname.startsWith("/api/studio")) {
      const response = NextResponse.next({
        request: { headers: requestHeaders },
      });
      return applyHeaders(
        response,
        getStudioHeadersForPath(pathname, securityHeaders),
      );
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

  // 1.25. Unknown wildcard subdomains (*.hirahmat.dev & unknown *.localhost in dev)
  // Respond identically to a locked ngopi.hirahmat.dev (custom 404 + exact same headers)
  // so wildcard *.hirahmat.dev DNS hides ngopi from crt.sh and subdomain fingerprinting.
  if (isUnknownSubdomainHost(host)) {
    return buildNgopiNotFoundResponse(request, getNgopiSecurityHeaders(host));
  }

  // Defense-in-depth: block removed legacy /images/ngopi/* path across all hosts.
  if (isLegacyNgopiImagesPath(pathname)) {
    return buildNgopiNotFoundResponse(request, getNgopiSecurityHeaders(host));
  }

  // 1.5. Public hosts vs local/LAN/Tailscale hosts for /ngopi and /ngopi/*
  const isNgopiPagePath =
    pathname === "/ngopi" || pathname.startsWith("/ngopi/");
  if (isNgopiPagePath) {
    if (!isLocalOrPreviewHost(host)) {
      return buildNgopiNotFoundResponse(request, getNgopiSecurityHeaders(host));
    }

    if (isNgopiMediaPath(pathname)) {
      const ngopiHeaders = getNgopiSecurityHeaders(host);
      const gateCookie = verifyGateCookieValue(
        request.cookies.get(NGOPI_COOKIE_NAME)?.value,
      );
      if (gateCookie && isValidNgopiMediaRequestPath(pathname)) {
        return applyHeaders(NextResponse.next(), ngopiHeaders);
      }
      return buildNgopiNotFoundResponse(request, ngopiHeaders);
    }

    const relativePath =
      pathname === "/ngopi" ? "/" : pathname.slice("/ngopi".length) || "/";

    return handleNgopiGate(request, {
      host,
      relativePath,
      basePath: "/ngopi",
      rewriteIntoNgopi: false,
    });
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
      const notFoundUrl = cloneInternalRewriteUrl(
        request,
        STUDIO_PUBLIC_NOT_FOUND_PATH,
        true,
      );
      const response = NextResponse.rewrite(notFoundUrl);
      return applyHeaders(response, securityHeaders);
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-studio-base-path", "/studio");
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    return applyHeaders(
      response,
      getStudioHeadersForPath(pathname, securityHeaders),
    );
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
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.ico|apple-icon\\.png|opengraph-image\\.png|robots\\.txt).*)",
  ],
};
