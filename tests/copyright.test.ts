import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  FALLBACK_COPYRIGHT_YEAR,
  formatCopyrightYears,
  getBuildCopyrightYear,
  resolveCopyrightYear,
} from "../app/lib/copyright";
import { DICTIONARIES } from "../app/lib/i18n/dictionary";

describe("getBuildCopyrightYear", () => {
  it("parses a valid build year", () => {
    assert.equal(getBuildCopyrightYear("2027"), 2027);
    assert.equal(getBuildCopyrightYear("2029"), 2029);
  });

  it("falls back when invalid or before the start year", () => {
    for (const raw of ["", "abc", "2027.5", "27", "2027abc", "2020"]) {
      assert.equal(getBuildCopyrightYear(raw), FALLBACK_COPYRIGHT_YEAR, raw);
    }
  });

  it("falls back when the build variable is unset", () => {
    const original = process.env.NEXT_PUBLIC_BUILD_YEAR;
    delete process.env.NEXT_PUBLIC_BUILD_YEAR;
    try {
      assert.equal(getBuildCopyrightYear(), FALLBACK_COPYRIGHT_YEAR);
    } finally {
      if (original !== undefined) {
        process.env.NEXT_PUBLIC_BUILD_YEAR = original;
      }
    }
  });
});

describe("resolveCopyrightYear", () => {
  it("never rewinds below the build year", () => {
    assert.equal(resolveCopyrightYear(2027, 2027), 2027);
    assert.equal(resolveCopyrightYear(2027, 2028), 2028);
    assert.equal(resolveCopyrightYear(2027, 2020), 2027);
    assert.equal(resolveCopyrightYear(2027, Number.NaN), 2027);
  });
});

describe("formatCopyrightYears", () => {
  it("formats a single year or a range", () => {
    assert.equal(formatCopyrightYears(2025), "2025");
    assert.equal(formatCopyrightYears(2027), "2025-2027");
    assert.equal(formatCopyrightYears(2028), "2025-2028");
  });
});

describe("footer copyright copy", () => {
  const render = (locale: "en" | "id") =>
    `© ${formatCopyrightYears(2027)} ${DICTIONARIES[locale].footer.copyrightSuffix}`;

  it("keeps the EN and ID copy with a dynamic year range", () => {
    assert.equal(
      render("en"),
      "© 2025-2027 Rahmat Hidayatullah — designed and built with 💚 in Singaparna, Tasikmalaya.",
    );
    assert.equal(
      render("id"),
      "© 2025-2027 Rahmat Hidayatullah — didesain dan dikembangkan dengan 💚 di Singaparna, Tasikmalaya.",
    );
    assert.doesNotMatch(JSON.stringify(DICTIONARIES), /2025-2026/);
  });
});
