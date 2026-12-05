import { type NextRequest } from "next/server";

import { studioJson } from "@/app/lib/studio/api-helpers";
import { SESSION_COOKIE_NAME, shouldUseSecureCookie } from "@/app/lib/studio/auth";
import {
  isStudioAccessAllowedHost,
  verifyStudioOrigin,
} from "@/app/lib/studio/security";

export function POST(request: NextRequest) {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!isStudioAccessAllowedHost(host)) {
    return studioJson({ error: "Not found" }, { status: 404 });
  }

  const csrf = verifyStudioOrigin(request.headers);
  if (!csrf.ok) {
    return studioJson(
      { error: csrf.reason || "Invalid request origin" },
      { status: 403 },
    );
  }

  const response = studioJson({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return response;
}
