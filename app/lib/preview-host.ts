import { extractHostname } from "@/app/lib/studio/security";

const PRODUCTION_PREVIEW_HOSTS = ["preview.hirahmat.dev"];
const DEV_ONLY_PREVIEW_HOSTS = ["preview.localhost"];

export function getAllowedPreviewHosts(
  env: Record<string, string | undefined> = process.env,
): Set<string> {
  const hosts = new Set(PRODUCTION_PREVIEW_HOSTS);
  if (env.NODE_ENV !== "production") {
    for (const host of DEV_ONLY_PREVIEW_HOSTS) hosts.add(host);
  }
  const extra = env.PREVIEW_ALLOWED_HOSTS || "";
  for (const part of extra.split(",")) {
    const cleaned = extractHostname(part);
    if (cleaned) hosts.add(cleaned);
  }
  return hosts;
}

export function isPreviewHostname(
  hostHeader: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const hostname = extractHostname(hostHeader);
  if (!hostname) return false;
  return getAllowedPreviewHosts(env).has(hostname);
}

export function isPreviewClientHostname(
  hostname: string | null | undefined,
): boolean {
  const normalized = extractHostname(hostname);
  if (!normalized) return false;
  return (
    normalized === "preview.hirahmat.dev" ||
    normalized === "preview.localhost" ||
    normalized.startsWith("preview.")
  );
}

export function isTelemetryHostAllowed(
  hostname: string | null | undefined,
): boolean {
  const normalized = extractHostname(hostname);
  if (!normalized) return false;
  if (normalized.startsWith("studio.")) return false;
  if (normalized.startsWith("ngopi.")) return false;
  if (normalized.startsWith("brain.")) return false;
  if (isPreviewClientHostname(normalized)) return false;
  if (
    normalized.endsWith(".hirahmat.dev") &&
    normalized !== "www.hirahmat.dev"
  ) {
    return false;
  }
  if (normalized.endsWith(".localhost")) return false;
  return true;
}

export function getPreviewNoIndexHeaders(): Record<string, string> {
  return {
    "X-Robots-Tag": "noindex, nofollow",
  };
}
