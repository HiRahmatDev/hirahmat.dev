import { NextResponse, type NextRequest } from "next/server";

import {
  decryptSessionToken,
  getStudioAuthConfig,
  SESSION_COOKIE_NAME,
  type StudioSessionPayload,
} from "./auth";
import {
  getStudioSecurityHeaders,
  isStudioAccessAllowedHost,
  verifyStudioOrigin,
} from "./security";

export function studioJson(
  data: unknown,
  init?: { status?: number; headers?: Record<string, string> },
): NextResponse {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: {
      ...getStudioSecurityHeaders(),
      ...(init?.headers ?? {}),
    },
  });
}

export function requireStudioSession(
  request: NextRequest,
  options?: { requireCsrf?: boolean },
):
  | { ok: true; session: StudioSessionPayload }
  | { ok: false; response: NextResponse } {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!isStudioAccessAllowedHost(host)) {
    return {
      ok: false,
      response: studioJson({ error: "Not found" }, { status: 404 }),
    };
  }

  if (options?.requireCsrf) {
    const csrf = verifyStudioOrigin(request.headers);
    if (!csrf.ok) {
      return {
        ok: false,
        response: studioJson(
          { error: csrf.reason || "Invalid request origin" },
          { status: 403 },
        ),
      };
    }
  }

  const config = getStudioAuthConfig();
  if (!config) {
    return {
      ok: false,
      response: studioJson(
        { error: "Studio authentication is not configured" },
        { status: 503 },
      ),
    };
  }

  const rawCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!rawCookie) {
    return {
      ok: false,
      response: studioJson({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const session = decryptSessionToken(rawCookie, config);
  if (!session) {
    return {
      ok: false,
      response: studioJson(
        { error: "Invalid or expired studio session" },
        { status: 401 },
      ),
    };
  }

  return { ok: true, session };
}
