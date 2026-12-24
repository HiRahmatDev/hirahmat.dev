import type { MetadataRoute } from "next";

import { BASE_URL } from "@/app/config/constants";
import { isBrainHostname } from "@/app/lib/brain-host";
import { isPreviewHostname } from "@/app/lib/preview-host";
import { isStudioHostname } from "@/app/lib/studio/security";

export function buildRobotsForHost(
  host: string | null | undefined,
): MetadataRoute.Robots {
  if (
    isPreviewHostname(host) ||
    isStudioHostname(host) ||
    isBrainHostname(host)
  ) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/studio/"],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
