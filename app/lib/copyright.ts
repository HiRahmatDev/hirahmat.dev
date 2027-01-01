export const COPYRIGHT_START_YEAR = 2025;
export const FALLBACK_COPYRIGHT_YEAR = 2027;

export function getBuildCopyrightYear(
  rawYear = process.env.NEXT_PUBLIC_BUILD_YEAR,
): number {
  if (!rawYear || !/^\d{4}$/.test(rawYear)) return FALLBACK_COPYRIGHT_YEAR;

  const year = Number(rawYear);
  return year >= COPYRIGHT_START_YEAR ? year : FALLBACK_COPYRIGHT_YEAR;
}

/** A client clock set in the past never rewinds the build year. */
export function resolveCopyrightYear(
  buildYear: number,
  clientYear: number,
): number {
  return Number.isInteger(clientYear)
    ? Math.max(buildYear, clientYear)
    : buildYear;
}

export function formatCopyrightYears(endYear: number): string {
  return endYear <= COPYRIGHT_START_YEAR
    ? String(COPYRIGHT_START_YEAR)
    : `${COPYRIGHT_START_YEAR}-${endYear}`;
}
