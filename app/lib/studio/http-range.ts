export type ByteRangeParseResult =
  | { ok: true; start: number; end: number; length: number }
  | { ok: false };

const SINGLE_BYTE_RANGE_RE = /^bytes=(\d*)-(\d*)$/i;

/**
 * Parses an RFC 7233 single-range `Range` header (`bytes=start-end`,
 * `bytes=start-`, or `bytes=-suffix`) against a resource of `totalLength` bytes.
 */
export function parseSingleByteRange(
  rangeHeader: string,
  totalLength: number,
): ByteRangeParseResult {
  if (!Number.isSafeInteger(totalLength) || totalLength <= 0) {
    return { ok: false };
  }

  const match = rangeHeader.trim().match(SINGLE_BYTE_RANGE_RE);
  if (!match) return { ok: false };

  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return { ok: false };

  let start: number;
  let end: number;

  if (!startStr) {
    // Suffix range: bytes=-N
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { ok: false };
    }
    start = Math.max(0, totalLength - suffixLength);
    end = totalLength - 1;
  } else if (!endStr) {
    // Open-ended range: bytes=start-
    start = Number.parseInt(startStr, 10);
    if (!Number.isSafeInteger(start) || start < 0 || start >= totalLength) {
      return { ok: false };
    }
    end = totalLength - 1;
  } else {
    // Bounded range: bytes=start-end
    start = Number.parseInt(startStr, 10);
    const rawEnd = Number.parseInt(endStr, 10);
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(rawEnd) ||
      start < 0 ||
      start >= totalLength ||
      rawEnd < start
    ) {
      return { ok: false };
    }
    end = Math.min(rawEnd, totalLength - 1);
  }

  return {
    ok: true,
    start,
    end,
    length: end - start + 1,
  };
}
