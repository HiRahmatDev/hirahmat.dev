import { isBrainHostname } from "@/app/lib/brain-host";
import { isNgopiHostname } from "@/app/lib/ngopi-host";
import { isPreviewHostname } from "@/app/lib/preview-host";
import { extractHostname, isStudioHostname } from "@/app/lib/studio/security";

const KNOWN_PUBLIC_APEX_HOSTS = new Set(["hirahmat.dev", "www.hirahmat.dev"]);

/**
 * Returns true for any unknown subdomain under `*.hirahmat.dev` (and unknown
 * `*.localhost` outside production for local testing) so wildcard DNS can map
 * straight to the site's custom 404 with identical headers/behavior to a locked
 * `ngopi.hirahmat.dev` (zero subdomain fingerprinting).
 *
 * Leaves apex/known hosts (`hirahmat.dev`, `www`, `studio`, `preview`, `brain`,
 * `ngopi`) and non-`hirahmat.dev` dev/preview hosts (`localhost`, `127.0.0.1`,
 * `[::1]`, LAN IPs, `*.ts.net`, `*.vercel.app`) completely untouched.
 */
export function isUnknownSubdomainHost(
  hostHeader: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const hostname = extractHostname(hostHeader);
  if (!hostname) return false;

  if (KNOWN_PUBLIC_APEX_HOSTS.has(hostname)) return false;

  if (hostname.endsWith(".hirahmat.dev")) {
    if (
      isStudioHostname(hostHeader, env) ||
      isPreviewHostname(hostHeader, env) ||
      isBrainHostname(hostHeader) ||
      isNgopiHostname(hostHeader, env)
    ) {
      return false;
    }
    return true;
  }

  if (env.NODE_ENV !== "production" && hostname.endsWith(".localhost")) {
    if (
      hostname === "brain.localhost" ||
      isStudioHostname(hostHeader, env) ||
      isPreviewHostname(hostHeader, env) ||
      isNgopiHostname(hostHeader, env)
    ) {
      return false;
    }
    return true;
  }

  return false;
}
