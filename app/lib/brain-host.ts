import { extractHostname } from "@/app/lib/studio/security";

export type BrainHostEnv = Record<string, string | undefined>;

export const BRAIN_HOSTNAME = "brain.hirahmat.dev";
export const BRAIN_PUBLIC_ORIGIN = "https://brain.hirahmat.dev";

export function isBrainHostname(hostHeader: string | null | undefined): boolean {
  return extractHostname(hostHeader) === BRAIN_HOSTNAME;
}

export function getBrainUpstreamOrigin(
  env: BrainHostEnv = process.env,
): string | null {
  const raw = env.BRAIN_UPSTREAM_ORIGIN?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const isProduction = env.NODE_ENV === "production";
    if (isProduction) {
      if (parsed.protocol !== "https:") return null;
    } else if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildBrainUpstreamUrl(
  pathname: string,
  search: string,
  env: BrainHostEnv = process.env,
): URL | null {
  const upstreamOrigin = getBrainUpstreamOrigin(env);
  if (!upstreamOrigin) return null;
  if (pathname.includes("\\") || pathname.startsWith("//")) {
    return null;
  }
  const safePath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (safePath.startsWith("//")) {
    return null;
  }
  try {
    const url = new URL(`${safePath}${search}`, upstreamOrigin);
    if (url.origin !== upstreamOrigin) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}
