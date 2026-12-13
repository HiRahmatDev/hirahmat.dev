import { NextResponse, type NextRequest } from "next/server";

import { isStudioBackendConfigured, STUDIO_OAUTH_SCOPE } from "@/app/lib/studio/config";
import {
  generateOAuthState,
  getStudioAuthConfig,
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_SECONDS,
  shouldUseSecureCookie,
} from "@/app/lib/studio/auth";
import {
  getStudioSecurityHeaders,
  isStudioAccessAllowedHost,
  isStudioHostname,
  resolveStudioOriginFromHeaders,
} from "@/app/lib/studio/security";

export function GET(request: NextRequest) {
  const host = request.headers.get("host");
  const securityHeaders = getStudioSecurityHeaders();

  if (!isStudioAccessAllowedHost(host)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: securityHeaders,
    });
  }

  const origin = resolveStudioOriginFromHeaders(
    request.headers,
    request.nextUrl.host,
  );
  const basePath = isStudioHostname(host) ? "" : "/studio";
  const clientId = process.env.STUDIO_GITHUB_CLIENT_ID?.trim();
  const authConfig = getStudioAuthConfig();

  if (!clientId || !authConfig || !isStudioBackendConfigured()) {
    const errorUrl = new URL(`${basePath}/login?error=config`, origin);
    return NextResponse.redirect(errorUrl, { headers: securityHeaders });
  }

  const state = generateOAuthState();
  const redirectUri = `${origin}/api/studio/auth/callback`;

  const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("scope", STUDIO_OAUTH_SCOPE);
  authorizeUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authorizeUrl, {
    headers: securityHeaders,
  });

  response.cookies.set({
    name: OAUTH_STATE_COOKIE_NAME,
    value: state,
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: OAUTH_STATE_TTL_SECONDS,
  });

  return response;
}
