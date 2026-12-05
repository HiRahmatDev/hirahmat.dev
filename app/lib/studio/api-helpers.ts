import { NextResponse, type NextRequest } from "next/server";

import {
  decryptSessionToken,
  getStudioAuthConfig,
  SESSION_COOKIE_NAME,
  type StudioSessionPayload,
} from "./auth";
import { isStudioBackendConfigured } from "./config";
import { StudioHttpError, triggerProductionDeploy } from "./github";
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
  const host = request.headers.get("host");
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

  if (!isStudioBackendConfigured()) {
    return {
      ok: false,
      response: studioJson(
        { error: "Studio content backend is not configured" },
        { status: 503 },
      ),
    };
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

/** Maps a thrown error to a studio JSON response (StudioHttpError keeps its status). */
export function studioErrorResponse(
  error: unknown,
  fallbackMessage: string,
): NextResponse {
  if (error instanceof StudioHttpError) {
    return studioJson({ error: error.message }, { status: error.status });
  }
  return studioJson(
    { error: error instanceof Error ? error.message : fallbackMessage },
    { status: 500 },
  );
}

export interface DeployOutcome {
  deployed: boolean;
  actionsUrl: string;
  deployError?: string;
}

/**
 * Triggers the production deploy AFTER a successful commit. A dispatch failure
 * never throws: the commit already landed, so the caller still returns 200
 * with `deployed: false` and a `deployError`.
 */
export async function deployAfterCommit(): Promise<DeployOutcome> {
  try {
    const result = await triggerProductionDeploy();
    return { deployed: result.dispatched, actionsUrl: result.actionsUrl };
  } catch (error) {
    return {
      deployed: false,
      actionsUrl: "",
      deployError:
        error instanceof Error ? error.message : "Deploy could not be triggered",
    };
  }
}
