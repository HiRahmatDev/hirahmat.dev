import type { MetadataRoute } from "next";
import { headers } from "next/headers";

import { buildRobotsForHost } from "@/app/lib/seo/robots";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const requestHeaders = await headers();
  return buildRobotsForHost(requestHeaders.get("host"));
}
