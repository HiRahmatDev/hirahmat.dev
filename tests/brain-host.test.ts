import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";

import {
  BRAIN_PUBLIC_ORIGIN,
  buildBrainUpstreamUrl,
  getBrainUpstreamOrigin,
  isBrainHostname,
} from "../app/lib/brain-host";
import { proxy } from "../proxy";

const TEST_UPSTREAM_ORIGIN = "https://brain-upstream.example.test";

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

  it("reads BRAIN_UPSTREAM_ORIGIN safely and rejects missing or invalid values", () => {
    assert.equal(
      getBrainUpstreamOrigin({
        BRAIN_UPSTREAM_ORIGIN: `  ${TEST_UPSTREAM_ORIGIN}/ignored-path  `,
      }),
      TEST_UPSTREAM_ORIGIN,
    );
    assert.equal(getBrainUpstreamOrigin({}), null);
    assert.equal(getBrainUpstreamOrigin({ BRAIN_UPSTREAM_ORIGIN: "" }), null);
    assert.equal(
      getBrainUpstreamOrigin({ BRAIN_UPSTREAM_ORIGIN: "not-a-url" }),
      null,
    );
    assert.equal(
      getBrainUpstreamOrigin({
        BRAIN_UPSTREAM_ORIGIN: "javascript:alert(1)",
      }),
      null,
    );
    assert.equal(
      getBrainUpstreamOrigin({
        NODE_ENV: "production",
        BRAIN_UPSTREAM_ORIGIN: "http://brain-upstream.example.test",
      }),
      null,
    );
    assert.equal(
      getBrainUpstreamOrigin({
        NODE_ENV: "development",
        BRAIN_UPSTREAM_ORIGIN: "http://127.0.0.1:8787",
      }),
      "http://127.0.0.1:8787",
    );
    assert.equal(
      getBrainUpstreamOrigin({
        NODE_ENV: "production",
        BRAIN_UPSTREAM_ORIGIN: TEST_UPSTREAM_ORIGIN,
      }),
      TEST_UPSTREAM_ORIGIN,
    );
  });

  it("builds upstream Worker URL preserving pathname and search params and rejects SSRF path escapes", () => {
    const env = { BRAIN_UPSTREAM_ORIGIN: TEST_UPSTREAM_ORIGIN };
    const url = buildBrainUpstreamUrl(
      "/authorize",
      "?client_id=abc&redirect_uri=https%3A%2F%2Fexample.com",
      env,
    );
    assert.ok(url);
    assert.equal(
      url.toString(),
      `${TEST_UPSTREAM_ORIGIN}/authorize?client_id=abc&redirect_uri=https%3A%2F%2Fexample.com`,
    );
    assert.equal(BRAIN_PUBLIC_ORIGIN, "https://brain.hirahmat.dev");

    assert.equal(buildBrainUpstreamUrl("/authorize", "", {}), null);
    assert.equal(buildBrainUpstreamUrl("//evil.com/foo", "", env), null);
    assert.equal(buildBrainUpstreamUrl("/\\evil.com/foo", "", env), null);
    assert.equal(buildBrainUpstreamUrl("\\evil.com/foo", "", env), null);
  });

  it("proxy rewrites brain.hirahmat.dev when configured and fails closed with 503 when unset", () => {
    const prevOrigin = process.env.BRAIN_UPSTREAM_ORIGIN;
    try {
      delete process.env.BRAIN_UPSTREAM_ORIGIN;
      const missingRes = proxy(
        new NextRequest("https://brain.hirahmat.dev/mcp", {
          headers: { host: "brain.hirahmat.dev" },
        }),
      );
      assert.equal(missingRes.status, 503);
      assert.equal(missingRes.headers.get("cache-control"), "no-store");
      assert.equal(missingRes.headers.get("x-robots-tag"), "noindex, nofollow");

      process.env.BRAIN_UPSTREAM_ORIGIN = TEST_UPSTREAM_ORIGIN;
      const okRes = proxy(
        new NextRequest("https://brain.hirahmat.dev/mcp?foo=bar", {
          headers: { host: "brain.hirahmat.dev" },
        }),
      );
      assert.equal(
        okRes.headers.get("x-middleware-rewrite"),
        `${TEST_UPSTREAM_ORIGIN}/mcp?foo=bar`,
      );
    } finally {
      if (prevOrigin === undefined) delete process.env.BRAIN_UPSTREAM_ORIGIN;
      else process.env.BRAIN_UPSTREAM_ORIGIN = prevOrigin;
    }
  });
});
