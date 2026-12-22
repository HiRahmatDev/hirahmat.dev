import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";

import {
  getAllowedCollectHosts,
  verifyCollectOrigin,
} from "../app/lib/analytics/validation";
import {
  isPreviewClientHostname,
  isPreviewHostname,
  isTelemetryHostAllowed,
} from "../app/lib/preview-host";
import { proxy } from "../proxy";

describe("Preview production mirror host (preview.hirahmat.dev)", () => {
  const prodEnv = { NODE_ENV: "production" };
  const devEnv = { NODE_ENV: "development" };

  it("matches preview hosts and rejects public/studio hosts", () => {
    assert.equal(isPreviewHostname("preview.hirahmat.dev", prodEnv), true);
    assert.equal(isPreviewHostname("PREVIEW.HIRAHMAT.DEV:443", prodEnv), true);
    assert.equal(isPreviewHostname("preview.localhost:3000", devEnv), true);
    assert.equal(isPreviewHostname("preview.localhost:3000", prodEnv), false);
    assert.equal(isPreviewHostname("hirahmat.dev", prodEnv), false);
    assert.equal(isPreviewHostname("studio.hirahmat.dev", prodEnv), false);
    assert.equal(
      isPreviewHostname("cek.hirahmat.dev", {
        NODE_ENV: "production",
        PREVIEW_ALLOWED_HOSTS: "cek.hirahmat.dev",
      }),
      true,
    );
  });

  it("disables client telemetry on preview and studio hosts only", () => {
    assert.equal(isPreviewClientHostname("preview.hirahmat.dev"), true);
    assert.equal(isPreviewClientHostname("preview.localhost:3000"), true);
    assert.equal(isPreviewClientHostname("hirahmat.dev"), false);

    assert.equal(isTelemetryHostAllowed("preview.hirahmat.dev"), false);
    assert.equal(isTelemetryHostAllowed("preview.localhost"), false);
    assert.equal(isTelemetryHostAllowed("studio.hirahmat.dev"), false);
    assert.equal(isTelemetryHostAllowed("hirahmat.dev"), true);
    assert.equal(isTelemetryHostAllowed("www.hirahmat.dev"), true);
    assert.equal(isTelemetryHostAllowed("localhost"), true);
  });

  it("blocks POST /api/collect on preview hosts even if listed in ANALYTICS_ALLOWED_HOSTS", () => {
    const envWithOverride = {
      NODE_ENV: "production",
      ANALYTICS_ALLOWED_HOSTS: "preview.hirahmat.dev,cek.hirahmat.dev",
      PREVIEW_ALLOWED_HOSTS: "cek.hirahmat.dev",
    };

    const allowed = getAllowedCollectHosts(envWithOverride);
    assert.equal(allowed.has("preview.hirahmat.dev"), false);
    assert.equal(allowed.has("cek.hirahmat.dev"), false);

    const previewCheck = verifyCollectOrigin(
      new Headers({
        host: "preview.hirahmat.dev",
        origin: "https://preview.hirahmat.dev",
      }),
      envWithOverride,
    );
    assert.equal(previewCheck.ok, false);

    const customPreviewCheck = verifyCollectOrigin(
      new Headers({
        host: "cek.hirahmat.dev",
        origin: "https://cek.hirahmat.dev",
      }),
      envWithOverride,
    );
    assert.equal(customPreviewCheck.ok, false);
  });

  it("adds X-Robots-Tag: noindex, nofollow on preview.hirahmat.dev pages and redirects without affecting hirahmat.dev", () => {
    const previewHome = proxy(
      new NextRequest("https://preview.hirahmat.dev/", {
        headers: { host: "preview.hirahmat.dev" },
      }),
    );
    assert.equal(previewHome.headers.get("x-robots-tag"), "noindex, nofollow");

    const previewRedirect = proxy(
      new NextRequest("https://preview.hirahmat.dev/", {
        headers: {
          host: "preview.hirahmat.dev",
          cookie: "hirahmat_locale=id",
        },
      }),
    );
    assert.equal(previewRedirect.status, 307);
    assert.equal(
      previewRedirect.headers.get("location"),
      "https://preview.hirahmat.dev/id",
    );
    assert.equal(
      previewRedirect.headers.get("x-robots-tag"),
      "noindex, nofollow",
    );

    const prodHome = proxy(
      new NextRequest("https://hirahmat.dev/", {
        headers: { host: "hirahmat.dev" },
      }),
    );
    assert.equal(prodHome.headers.get("x-robots-tag"), null);
  });

  it("keeps /studio and /api/studio blocked on preview.hirahmat.dev", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    try {
      const studioPage = proxy(
        new NextRequest("https://preview.hirahmat.dev/studio", {
          headers: { host: "preview.hirahmat.dev" },
        }),
      );
      assert.equal(
        studioPage.headers.get("x-middleware-rewrite"),
        "https://preview.hirahmat.dev/__studio-not-found__",
      );
      assert.equal(studioPage.headers.get("x-robots-tag"), "noindex, nofollow");

      const studioApi = proxy(
        new NextRequest("https://preview.hirahmat.dev/api/studio/session", {
          headers: { host: "preview.hirahmat.dev" },
        }),
      );
      assert.equal(studioApi.status, 404);
      assert.equal(studioApi.headers.get("x-robots-tag"), "noindex, nofollow");
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    }
  });
});
