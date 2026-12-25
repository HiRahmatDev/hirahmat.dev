const PRODUCTION_STUDIO_HOSTS = ["studio.hirahmat.dev"];
const DEV_ONLY_STUDIO_HOSTS = ["studio.localhost"];
const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const PORT_SUFFIX_RE = /^(?::(\d{1,5}))?$/;
const IPV6_BRACKET_HOST_RE = /^\[[0-9a-f:]+\]$/;
const VALID_HOSTNAME_RE = /^[a-z0-9.-]+$/;

export interface ValidatedHostParts {
  hostname: string;
  /** Empty string or validated `:<1..65535>` suffix. */
  port: string;
}

/**
 * Parses and strictly validates an HTTP `Host` header, rejecting any host
 * containing `@`, `/`, `\`, whitespace, invalid hostname characters, or a
 * port suffix that does not match `/^(?::\d{1,5})?$/` within `1..65535`.
 */
export function parseValidatedHost(
  hostHeader: string | null | undefined,
): ValidatedHostParts | null {
  if (!hostHeader) return null;
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed || /[@/\\\s]/.test(trimmed)) return null;

  let hostname: string;
  let rest: string;

  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    if (end === -1) return null;
    hostname = trimmed.slice(0, end + 1);
    rest = trimmed.slice(end + 1);
    if (!IPV6_BRACKET_HOST_RE.test(hostname)) return null;
  } else {
    if (trimmed.includes("[") || trimmed.includes("]")) return null;
    const colonIdx = trimmed.indexOf(":");
    hostname = colonIdx !== -1 ? trimmed.slice(0, colonIdx) : trimmed;
    rest = colonIdx !== -1 ? trimmed.slice(colonIdx) : "";
    if (!hostname || !VALID_HOSTNAME_RE.test(hostname)) return null;
  }

  const portMatch = rest.match(PORT_SUFFIX_RE);
  if (!portMatch) return null;

  if (portMatch[1] !== undefined) {
    const portNum = Number.parseInt(portMatch[1], 10);
    if (Number.isNaN(portNum) || portNum < 1 || portNum > 65535) {
      return null;
    }
    return { hostname, port: `:${portNum}` };
  }

  return { hostname, port: "" };
}

export function extractHostname(hostHeader: string | null | undefined): string {
  return parseValidatedHost(hostHeader)?.hostname ?? "";
}

export function getAllowedStudioHosts(
  env: Record<string, string | undefined> = process.env,
): Set<string> {
  const hosts = new Set(PRODUCTION_STUDIO_HOSTS);
  if (env.NODE_ENV !== "production") {
    for (const host of DEV_ONLY_STUDIO_HOSTS) hosts.add(host);
  }
  const extra = env.STUDIO_ALLOWED_HOSTS || "";
  for (const part of extra.split(",")) {
    const cleaned = extractHostname(part);
    if (cleaned) hosts.add(cleaned);
  }
  return hosts;
}

export function isStudioHostname(
  hostHeader: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const hostname = extractHostname(hostHeader);
  if (!hostname) return false;
  return getAllowedStudioHosts(env).has(hostname);
}

export function isLocalDevHostname(
  hostHeader: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.NODE_ENV === "production") return false;
  const hostname = extractHostname(hostHeader);
  return LOCAL_DEV_HOSTS.has(hostname);
}

export function isStudioAccessAllowedHost(
  hostHeader: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return isStudioHostname(hostHeader, env) || isLocalDevHostname(hostHeader, env);
}

function isLocalStudioHostname(
  hostname: string,
  env: Record<string, string | undefined>,
): boolean {
  if (env.NODE_ENV === "production") return false;
  return hostname === "studio.localhost" || LOCAL_DEV_HOSTS.has(hostname);
}

export interface CsrfCheckResult {
  ok: boolean;
  reason?: string;
}

export function verifyStudioOrigin(
  headers: { get(name: string): string | null },
  env: Record<string, string | undefined> = process.env,
): CsrfCheckResult {
  const hostHeader = headers.get("host");
  if (!hostHeader) {
    return { ok: false, reason: "Missing host header" };
  }

  if (!isStudioAccessAllowedHost(hostHeader, env)) {
    return { ok: false, reason: "Host not allowed for studio mutations" };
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

  const isLocal = isLocalStudioHostname(extractHostname(hostHeader), env);

  if (!isLocal && originUrl.protocol !== "https:") {
    return { ok: false, reason: "HTTPS origin required" };
  }
  if (
    isLocal &&
    originUrl.protocol !== "http:" &&
    originUrl.protocol !== "https:"
  ) {
    return { ok: false, reason: "Invalid protocol in Origin header" };
  }

  const normalizedHost = hostHeader.trim().toLowerCase();
  const originHost = originUrl.host.toLowerCase();
  if (originHost !== normalizedHost) {
    return { ok: false, reason: "Origin host mismatch" };
  }

  return { ok: true };
}

export function resolveStudioOriginFromHeaders(
  headers: { get(name: string): string | null },
  fallbackHost: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const host = (headers.get("host") || fallbackHost).trim().toLowerCase();
  const hostname = extractHostname(host);
  const isLocal = isLocalStudioHostname(hostname, env);
  const proto = isLocal
    ? headers.get("x-forwarded-proto") === "https"
      ? "https"
      : "http"
    : env.NODE_ENV === "production"
      ? "https"
      : headers.get("x-forwarded-proto") || "https";
  return `${proto}://${host}`;
}

export function getStudioSecurityHeaders(
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Robots-Tag": "noindex, nofollow",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "frame-ancestors 'none'",
  };
  if (env.NODE_ENV === "production") {
    headers["Strict-Transport-Security"] =
      "max-age=63072000; includeSubDomains";
  }
  return headers;
}
