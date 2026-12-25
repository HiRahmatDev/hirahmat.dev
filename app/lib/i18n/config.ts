export type Locale = "en" | "id";

export const DEFAULT_LOCALE: Locale = "en";
export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "id"] as const;

export const LOCALE_COOKIE_NAME = "hirahmat_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

const NON_LOCALIZED_PREFIXES = [
  "/api",
  "/studio",
  "/ngopi",
  "/lab",
  "/images",
  "/content",
  "/svgs",
  "/sitemap.xml",
  "/__studio-not-found__",
  "/__ngopi-not-found__",
] as const;

const LOCALIZED_EXACT_PATHS = new Set(["/", "/articles", "/labs", "/resume"]);

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "id";
}

export function isNonLocalizedPath(pathname: string): boolean {
  return NON_LOCALIZED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Returns true if the given unprefixed pathname belongs to the localized public site.
 */
export function isLocalizedPublicPath(pathname: string): boolean {
  if (isNonLocalizedPath(pathname)) return false;
  if (LOCALIZED_EXACT_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/articles/")) return true;
  return false;
}

/**
 * Strips any leading `/id` or `/en` locale segment from a pathname.
 */
export function stripLocalePrefix(pathname: string): {
  locale: Locale;
  pathname: string;
} {
  if (pathname === "/id") {
    return { locale: "id", pathname: "/" };
  }
  if (pathname.startsWith("/id/")) {
    return { locale: "id", pathname: pathname.slice(3) || "/" };
  }
  if (pathname === "/en") {
    return { locale: "en", pathname: "/" };
  }
  if (pathname.startsWith("/en/")) {
    return { locale: "en", pathname: pathname.slice(3) || "/" };
  }
  return { locale: "en", pathname: pathname || "/" };
}

/**
 * Localizes an internal public path for the target locale.
 * Leaves external URLs, hash-only links, and non-localized paths (`/lab`, `/api`, etc.) untouched.
 */
export function localizePath(href: string, locale: Locale): string {
  if (
    !href ||
    href.startsWith("#") ||
    /^https?:\/\//i.test(href) ||
    href.startsWith("mailto:") ||
    href.startsWith("tel:")
  ) {
    return href;
  }

  const hashIndex = href.indexOf("#");
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? href.slice(0, hashIndex) : href;

  const queryIndex = withoutHash.indexOf("?");
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex) : "";
  const rawPathname =
    queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;

  const normalizedPathname = rawPathname.startsWith("/")
    ? rawPathname
    : `/${rawPathname}`;

  const { pathname: basePath } = stripLocalePrefix(normalizedPathname);

  if (isNonLocalizedPath(basePath)) {
    return `${basePath}${query}${hash}`;
  }

  if (locale === "id") {
    const idPath = basePath === "/" ? "/id" : `/id${basePath}`;
    return `${idPath}${query}${hash}`;
  }

  return `${basePath}${query}${hash}`;
}

/**
 * Computes the destination href when switching between EN and ID from the current page.
 * Strips legacy `?lang=` resume overrides so the chosen global locale takes effect cleanly.
 */
export function buildLocaleSwitchHref(
  currentPathname: string,
  searchParamsString: string,
  targetLocale: Locale,
): string {
  const { pathname: basePath } = stripLocalePrefix(currentPathname || "/");
  const params = new URLSearchParams(searchParamsString);
  params.delete("lang");

  const nextQuery = params.toString();
  const localizedPath = localizePath(basePath, targetLocale);

  return nextQuery ? `${localizedPath}?${nextQuery}` : localizedPath;
}

export interface LocaleRedirectDecision {
  pathname: string;
  search: string;
  status: 307 | 308;
  varyCookie: boolean;
}

/**
 * Pure locale redirect resolver used by `proxy.ts` for public requests
 * (after Studio hostname routing and public-host `/studio` 404 checks).
 */
export function resolveLocaleRedirect({
  pathname,
  search,
  cookieLocale,
}: {
  pathname: string;
  search: string;
  cookieLocale?: string | null;
}): LocaleRedirectDecision | null {
  if (isNonLocalizedPath(pathname)) {
    return null;
  }

  // Canonicalize explicit /en or /en/* to unprefixed EN routes
  if (pathname === "/en" || pathname.startsWith("/en/")) {
    const targetPath = pathname === "/en" ? "/" : pathname.slice(3) || "/";
    return {
      pathname: targetPath,
      search,
      status: 308,
      varyCookie: false,
    };
  }

  // Already on an Indonesian route: never redirect away
  if (pathname === "/id" || pathname.startsWith("/id/")) {
    return null;
  }

  // Respect saved visitor preference cookie (`hirahmat_locale=id`) on unprefixed public routes
  if (cookieLocale === "id" && isLocalizedPublicPath(pathname)) {
    const params = new URLSearchParams(search);
    // Keep direct links like /resume?lang=en working without fighting the query param
    if (params.get("lang")?.toLowerCase() === "en") {
      return null;
    }

    const targetPath = pathname === "/" ? "/id" : `/id${pathname}`;
    return {
      pathname: targetPath,
      search,
      status: 307,
      varyCookie: true,
    };
  }

  return null;
}
