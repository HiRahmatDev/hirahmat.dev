import type { NextRequest } from "next/server";

import {
  getStudioSecurityHeaders,
  isStudioAccessAllowedHost,
} from "@/app/lib/studio/security";
import {
  STUDIO_PWA_ICONS_BASE64,
  type StudioPwaIconVariant,
} from "../icons-data";

function isValidVariant(value: string): value is StudioPwaIconVariant {
  return Object.prototype.hasOwnProperty.call(STUDIO_PWA_ICONS_BASE64, value);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ variant: string }> },
) {
  const securityHeaders = getStudioSecurityHeaders();
  const host = request.headers.get("host");

  if (!isStudioAccessAllowedHost(host)) {
    return Response.json(
      { error: "Not Found" },
      { status: 404, headers: securityHeaders },
    );
  }

  const { variant } = await context.params;
  if (!isValidVariant(variant)) {
    return Response.json(
      { error: "Not Found" },
      { status: 404, headers: securityHeaders },
    );
  }

  const bytes = Buffer.from(STUDIO_PWA_ICONS_BASE64[variant], "base64");

  return new Response(bytes, {
    status: 200,
    headers: {
      ...securityHeaders,
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
