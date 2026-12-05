import { NextResponse, type NextRequest } from "next/server";

import { isStudioBackendConfigured } from "@/app/lib/studio/config";
import {
  encryptSessionToken,
  getStudioAuthConfig,
  isAllowlistedGithubUser,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  shouldUseSecureCookie,
  verifyOAuthState,
} from "@/app/lib/studio/auth";
import {
  getStudioSecurityHeaders,
  isStudioAccessAllowedHost,
  isStudioHostname,
  resolveStudioOriginFromHeaders,
} from "@/app/lib/studio/security";

function redirectWithClearedState(url: URL, headers: Record<string, string>) {
  const response = NextResponse.redirect(url, { headers });
  response.cookies.set({
    name: OAUTH_STATE_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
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
  const loginUrl = (errorCode: string) =>
    new URL(`${basePath}/login?error=${errorCode}`, origin);

  const authConfig = getStudioAuthConfig();
  const clientId = process.env.STUDIO_GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.STUDIO_GITHUB_CLIENT_SECRET?.trim();

  if (!authConfig || !clientId || !clientSecret || !isStudioBackendConfigured()) {
    return redirectWithClearedState(loginUrl("config"), securityHeaders);
  }

  const code = request.nextUrl.searchParams.get("code")?.trim() || "";
  const stateParam = request.nextUrl.searchParams.get("state")?.trim() || "";
  const stateCookie = request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value || "";

  if (!code || !verifyOAuthState(stateCookie, stateParam)) {
    return redirectWithClearedState(loginUrl("state"), securityHeaders);
  }

  const redirectUri = `${origin}/api/studio/auth/callback`;

  try {
    const tokenRes = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "User-Agent": "hirahmat-dev-studio",
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
        cache: "no-store",
      },
    );

    if (!tokenRes.ok) {
      return redirectWithClearedState(loginUrl("oauth"), securityHeaders);
    }

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      error?: string;
    };

    if (!tokenJson.access_token || tokenJson.error) {
      return redirectWithClearedState(loginUrl("oauth"), securityHeaders);
    }

    // The OAuth token is transient: used once for identity, never stored.
    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "hirahmat-dev-studio",
      },
      cache: "no-store",
    });

    if (!userRes.ok) {
      return redirectWithClearedState(loginUrl("oauth"), securityHeaders);
    }

    const userJson = (await userRes.json()) as {
      id?: number;
      login?: string;
      name?: string;
      avatar_url?: string;
    };

    if (
      typeof userJson.id !== "number" ||
      typeof userJson.login !== "string" ||
      !isAllowlistedGithubUser(
        { id: userJson.id, login: userJson.login },
        authConfig,
      )
    ) {
      return redirectWithClearedState(loginUrl("forbidden"), securityHeaders);
    }

    const now = Date.now();
    const sessionToken = encryptSessionToken(
      {
        githubId: userJson.id,
        login: userJson.login,
        name: userJson.name || undefined,
        avatarUrl: userJson.avatar_url || undefined,
        iat: now,
        exp: now + SESSION_TTL_SECONDS * 1000,
      },
      authConfig.sessionSecret,
    );

    const dashboardUrl = new URL(basePath || "/", origin);
    const response = redirectWithClearedState(dashboardUrl, securityHeaders);

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: sessionToken,
      httpOnly: true,
      secure: shouldUseSecureCookie(),
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return response;
  } catch {
    return redirectWithClearedState(loginUrl("oauth"), securityHeaders);
  }
}
