import type { NextRequest } from "next/server";

import {
  getStudioSecurityHeaders,
  isStudioAccessAllowedHost,
  isStudioHostname,
} from "@/app/lib/studio/security";

function buildStudioManifest(hostHeader: string | null) {
  const isDedicatedStudioHost = isStudioHostname(hostHeader);
  const startUrl = isDedicatedStudioHost ? "/" : "/studio";
  const scope = isDedicatedStudioHost ? "/" : "/studio";
  const iconPrefix = "/studio/pwa-icon";

  return {
    id: startUrl,
    name: "Studio · hirahmat.dev",
    short_name: "Studio",
    description: "Content studio for hirahmat.dev.",
    start_url: startUrl,
    scope,
    display: "standalone",
    background_color: "#fafafa",
    theme_color: "#ffffff",
    icons: [
      {
        src: `${iconPrefix}/192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${iconPrefix}/512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${iconPrefix}/maskable-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

export function GET(request: NextRequest) {
  const host = request.headers.get("host");
  const securityHeaders = getStudioSecurityHeaders();

  if (!isStudioAccessAllowedHost(host)) {
    return Response.json(
      { error: "Not Found" },
      { status: 404, headers: securityHeaders },
    );
  }

  const manifest = buildStudioManifest(host);

  return new Response(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      ...securityHeaders,
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      Vary: "Host",
    },
  });
}
