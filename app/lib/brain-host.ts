export const BRAIN_HOSTNAME = "brain.hirahmat.dev";
export const BRAIN_PUBLIC_ORIGIN = "https://brain.hirahmat.dev";
export const BRAIN_UPSTREAM_ORIGIN =
  "https://hirahmat-brain.hirahmat-brain.workers.dev";

export function isBrainHostname(hostHeader: string | null | undefined): boolean {
  if (!hostHeader) return false;
  const hostname = hostHeader.split(":")[0]?.trim().toLowerCase() ?? "";
  return hostname === BRAIN_HOSTNAME;
}

export function buildBrainUpstreamUrl(pathname: string, search: string): URL {
  const safePath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return new URL(`${safePath}${search}`, BRAIN_UPSTREAM_ORIGIN);
}
