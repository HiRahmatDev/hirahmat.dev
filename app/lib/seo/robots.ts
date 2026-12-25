import type { MetadataRoute } from "next";

import { BASE_URL } from "@/app/config/constants";
import { isBrainHostname } from "@/app/lib/brain-host";
import { isNgopiHostname } from "@/app/lib/ngopi-host";
import { isPreviewHostname } from "@/app/lib/preview-host";
import { isStudioHostname } from "@/app/lib/studio/security";
import { isUnknownSubdomainHost } from "@/app/lib/subdomain-host";

export function buildRobotsForHost(
  host: string | null | undefined,
): MetadataRoute.Robots {
  if (
    isPreviewHostname(host) ||
    isStudioHostname(host) ||
    isBrainHostname(host) ||
    isNgopiHostname(host) ||
    isUnknownSubdomainHost(host)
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
