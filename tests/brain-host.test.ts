import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  BRAIN_PUBLIC_ORIGIN,
  BRAIN_UPSTREAM_ORIGIN,
  buildBrainUpstreamUrl,
  isBrainHostname,
} from "../app/lib/brain-host";

describe("brain-host routing helpers", () => {
  it("matches only brain.hirahmat.dev (case-insensitive, with optional port)", () => {
    assert.equal(isBrainHostname("brain.hirahmat.dev"), true);
    assert.equal(isBrainHostname("BRAIN.HIRAHMAT.DEV:443"), true);
    assert.equal(isBrainHostname("hirahmat.dev"), false);
    assert.equal(isBrainHostname("studio.hirahmat.dev"), false);
    assert.equal(isBrainHostname("preview.hirahmat.dev"), false);
    assert.equal(isBrainHostname("evil-brain.hirahmat.dev"), false);
    assert.equal(isBrainHostname(null), false);
    assert.equal(isBrainHostname(undefined), false);
  });

  it("builds upstream Worker URL preserving pathname and search params", () => {
    const url = buildBrainUpstreamUrl(
      "/authorize",
      "?client_id=abc&redirect_uri=https%3A%2F%2Fexample.com",
    );
    assert.equal(
      url.toString(),
      `${BRAIN_UPSTREAM_ORIGIN}/authorize?client_id=abc&redirect_uri=https%3A%2F%2Fexample.com`,
    );
    assert.equal(BRAIN_PUBLIC_ORIGIN, "https://brain.hirahmat.dev");
  });
});
