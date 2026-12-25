import { NextResponse, type NextRequest } from "next/server";

import {
  createGateCookieValue,
  NGOPI_COOKIE_NAME,
  NGOPI_COOKIE_TTL_SECONDS,
  verifyHandoffToken,
} from "@/app/lib/ngopi-gate";
import {
  buildNgopiRedirectUrl,
  getNgopiSecurityHeaders,
  isLocalOrPreviewHost,
  isNgopiHostname,
  shouldUseSecureNgopiCookie,
} from "@/app/lib/ngopi-host";

export async function GET(request: NextRequest) {
  const host = request.headers.get("host");
  const headers = getNgopiSecurityHeaders(host);

  const isDedicatedHost = isNgopiHostname(host);
  const isLocalHost = isLocalOrPreviewHost(host);

  if (!isDedicatedHost && !isLocalHost) {
    return new NextResponse("Not Found", { status: 404, headers });
  }

  const handoffToken = request.nextUrl.searchParams.get("t");
  if (!verifyHandoffToken(handoffToken)) {
    return new NextResponse("Not Found", { status: 404, headers });
  }

  const cookieValue = createGateCookieValue({ scope: "all" });
  if (!cookieValue) {
    return new NextResponse("Not Found", { status: 404, headers });
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const targetUrl = buildNgopiRedirectUrl(
    host,
    forwardedProto,
    request.nextUrl.origin,
    isDedicatedHost ? "/" : "/ngopi",
  );
  const response = NextResponse.redirect(targetUrl, { status: 302 });
  response.cookies.set(NGOPI_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureNgopiCookie(host, forwardedProto),
    path: isDedicatedHost ? "/" : "/ngopi",
    maxAge: NGOPI_COOKIE_TTL_SECONDS,
  });

  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }

  return response;
}
