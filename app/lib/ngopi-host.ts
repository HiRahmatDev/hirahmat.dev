import {
  extractHostname,
  parseValidatedHost,
} from "@/app/lib/studio/security";

export const NGOPI_PRODUCTION_HOST = "ngopi.hirahmat.dev";
export const NGOPI_PRODUCTION_ORIGIN = `https://${NGOPI_PRODUCTION_HOST}`;
export const NGOPI_PUBLIC_NOT_FOUND_PATH = "/__ngopi-not-found__";

const PRODUCTION_NGOPI_HOSTS = [NGOPI_PRODUCTION_HOST];
const DEV_ONLY_NGOPI_HOSTS = ["ngopi.localhost"];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const PUBLIC_UNLOCK_HOSTS = new Set([
  "hirahmat.dev",
  "www.hirahmat.dev",
  "preview.hirahmat.dev",
]);

function isPrivateLanIpv4(hostname: string): boolean {
  const match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const octets = match.slice(1).map((n) => Number.parseInt(n, 10));
  if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
  const [a, b] = octets;
  if (a === 192 && b === 168) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function getAllowedNgopiHosts(
  env: Record<string, string | undefined> = process.env,
): Set<string> {
  const hosts = new Set(PRODUCTION_NGOPI_HOSTS);
  if (env.NODE_ENV !== "production") {
    for (const host of DEV_ONLY_NGOPI_HOSTS) hosts.add(host);
  }
  const extra = env.NGOPI_ALLOWED_HOSTS || "";
  for (const part of extra.split(",")) {
    const cleaned = extractHostname(part);
    if (cleaned) hosts.add(cleaned);
  }
  return hosts;
}

export function isNgopiHostname(
  hostHeader: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const hostname = extractHostname(hostHeader);
  if (!hostname) return false;
  return getAllowedNgopiHosts(env).has(hostname);
}

/**
 * Matches local dev, LAN, and Tailscale preview hosts (`localhost`, `127.0.0.1`,
 * `[::1]`, `192.168.*`, `10.*`, `172.16-31.*`, `*.ts.net`) so Rahmat can test
 * the full `/ngopi/*` flow end-to-end on local production builds and LAN/Tailscale
 * devices without editing hosts files. Never matches `hirahmat.dev` or `preview.hirahmat.dev`.
 */
export function isLocalOrPreviewHost(
  hostHeader: string | null | undefined,
): boolean {
  const hostname = extractHostname(hostHeader);
  if (!hostname) return false;
  if (LOCAL_HOSTS.has(hostname)) return true;
  if (isPrivateLanIpv4(hostname)) return true;
  if (hostname.endsWith(".ts.net") && hostname.length > ".ts.net".length) {
    return true;
  }
  return false;
}

function parseFirstForwardedProto(
  forwardedProto: string | null | undefined,
): "http" | "https" | null {
  const first = forwardedProto?.split(",")[0]?.trim().toLowerCase();
  if (first === "https" || first === "http") return first;
  return null;
}

export function shouldUseSecureNgopiCookie(
  hostHeader: string | null | undefined,
  forwardedProto?: string | null,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const proto = parseFirstForwardedProto(forwardedProto);
  if (isLocalOrPreviewHost(hostHeader)) {
    return proto === "https";
  }
  if (extractHostname(hostHeader) === "ngopi.localhost") {
    return false;
  }
  return env.NODE_ENV === "production" || proto === "https";
}

export function getNgopiSecurityHeaders(
  hostHeader?: string | null,
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Robots-Tag": "noindex, nofollow",
    "Cache-Control": "private, no-store, no-cache, must-revalidate",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "frame-ancestors 'none'",
  };
  if (
    env.NODE_ENV === "production" &&
    !isLocalOrPreviewHost(hostHeader) &&
    extractHostname(hostHeader) !== "ngopi.localhost"
  ) {
    headers["Strict-Transport-Security"] =
      "max-age=63072000; includeSubDomains";
  }
  return headers;
}

export interface UnlockOriginCheckResult {
  ok: boolean;
  reason?: string;
}

export function verifyPublicUnlockOrigin(
  headers: { get(name: string): string | null },
  env: Record<string, string | undefined> = process.env,
): UnlockOriginCheckResult {
  const hostHeader = headers.get("host");
  if (!hostHeader) {
    return { ok: false, reason: "Missing host header" };
  }

  const hostname = extractHostname(hostHeader);
  const isLocal = isLocalOrPreviewHost(hostHeader);
  const isAllowedPublic =
    PUBLIC_UNLOCK_HOSTS.has(hostname) ||
    (env.NODE_ENV !== "production" && hostname === "preview.localhost");

  if (!isLocal && !isAllowedPublic) {
    return { ok: false, reason: "Host not allowed" };
  }

  const originHeader = headers.get("origin");
  if (!originHeader || originHeader === "null") {
    return { ok: false, reason: "Missing or null Origin header" };
  }

  let originUrl: URL;
  try {
    originUrl = new URL(originHeader);
  } catch {
    return { ok: false, reason: "Malformed Origin header" };
  }

  if (!isLocal && originUrl.protocol !== "https:") {
    return { ok: false, reason: "HTTPS origin required" };
  }
  if (
    isLocal &&
    originUrl.protocol !== "http:" &&
    originUrl.protocol !== "https:"
  ) {
    return { ok: false, reason: "Invalid origin protocol" };
  }

  if (originUrl.host.toLowerCase() !== hostHeader.trim().toLowerCase()) {
    return { ok: false, reason: "Origin host mismatch" };
  }

  return { ok: true };
}

export function buildNgopiEnterUrl(
  hostHeader: string | null | undefined,
  handoffToken: string,
): string {
  const encoded = encodeURIComponent(handoffToken);
  if (isLocalOrPreviewHost(hostHeader)) {
    return `/ngopi/enter?t=${encoded}`;
  }
  if (extractHostname(hostHeader) === "ngopi.localhost") {
    return `/enter?t=${encoded}`;
  }
  return `${NGOPI_PRODUCTION_ORIGIN}/enter?t=${encoded}`;
}

/**
 * Builds an absolute redirect URL using the validated `Host` header for local/LAN/Tailscale
 * hosts (so `next start` does not normalize `127.0.0.1` or `*.ts.net` to `localhost`) and
 * ALWAYS returns canonical `NGOPI_PRODUCTION_ORIGIN` for non-local/production hosts
 * (preventing `X-Forwarded-Proto: http` downgrades and malformed `Host` 500s).
 */
export function buildNgopiRedirectUrl(
  hostHeader: string | null | undefined,
  forwardedProto: string | null | undefined,
  fallbackOrigin: string,
  pathname: string,
  search = "",
): URL {
  const safePath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const buildFromOrigin = (origin: string): URL => {
    const url = new URL(origin);
    url.pathname = safePath;
    url.search = search;
    return url;
  };

  if (!hostHeader || !hostHeader.trim()) {
    try {
      return buildFromOrigin(fallbackOrigin);
    } catch {
      return buildFromOrigin(NGOPI_PRODUCTION_ORIGIN);
    }
  }

  const parsed = parseValidatedHost(hostHeader);
  if (!parsed) {
    return buildFromOrigin(NGOPI_PRODUCTION_ORIGIN);
  }

  const isLocal =
    isLocalOrPreviewHost(parsed.hostname) ||
    parsed.hostname === "ngopi.localhost";

  if (!isLocal) {
    return buildFromOrigin(NGOPI_PRODUCTION_ORIGIN);
  }

  const proto = parseFirstForwardedProto(forwardedProto) ?? "http";
  try {
    return buildFromOrigin(`${proto}://${parsed.hostname}${parsed.port}`);
  } catch {
    return buildFromOrigin(NGOPI_PRODUCTION_ORIGIN);
  }
}
