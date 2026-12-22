import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NextRequest } from "next/server";

import { GET as getManifest } from "../app/studio/manifest.webmanifest/route";
import { GET as getPwaIcon } from "../app/studio/pwa-icon/[variant]/route";

function makeRequest(url: string, host: string): NextRequest {
  return new Request(url, {
    headers: { host },
  }) as unknown as NextRequest;
}

function readPngDimensions(buf: Uint8Array): { width: number; height: number } {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  assert.equal(buf[0], 0x89);
  assert.equal(buf[1], 0x50);
  assert.equal(buf[2], 0x4e);
  assert.equal(buf[3], 0x47);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return {
    width: view.getUint32(16, false),
    height: view.getUint32(20, false),
  };
}

describe("Studio standalone PWA manifest & icons", () => {
  it("serves standalone manifest rooted at / on studio.hirahmat.dev", async () => {
    const res = getManifest(
      makeRequest(
        "https://studio.hirahmat.dev/studio/manifest.webmanifest",
        "studio.hirahmat.dev",
      ),
    );
    assert.equal(res.status, 200);
    assert.match(
      res.headers.get("content-type") ?? "",
      /application\/manifest\+json/,
    );
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");

    const json = (await res.json()) as {
      display: string;
      start_url: string;
      scope: string;
      theme_color: string;
      background_color: string;
      icons: Array<{ src: string; sizes: string; purpose: string }>;
    };
    assert.equal(json.display, "standalone");
    assert.equal(json.start_url, "/");
    assert.equal(json.scope, "/");
    assert.equal(json.theme_color, "#ffffff");
    assert.equal(json.background_color, "#fafafa");
    assert.equal(json.icons.length, 3);
    assert.deepEqual(
      json.icons.map((i) => `${i.src}:${i.sizes}:${i.purpose}`),
      [
        "/studio/pwa-icon/192.png:192x192:any",
        "/studio/pwa-icon/512.png:512x512:any",
        "/studio/pwa-icon/maskable-512.png:512x512:maskable",
      ],
    );
  });

  it("blocks manifest and PWA icons on public hirahmat.dev host", async () => {
    const manifestRes = getManifest(
      makeRequest(
        "https://hirahmat.dev/studio/manifest.webmanifest",
        "hirahmat.dev",
      ),
    );
    assert.equal(manifestRes.status, 404);

    const iconRes = await getPwaIcon(
      makeRequest(
        "https://hirahmat.dev/studio/pwa-icon/192.png",
        "hirahmat.dev",
      ),
      { params: Promise.resolve({ variant: "192.png" }) },
    );
    assert.equal(iconRes.status, 404);
  });

  it("serves crisp PNG icons with exact dimensions and rejects unknown variants", async () => {
    const expected: Array<[string, number, number]> = [
      ["192.png", 192, 192],
      ["512.png", 512, 512],
      ["maskable-512.png", 512, 512],
      ["apple-touch.png", 180, 180],
    ];

    for (const [variant, w, h] of expected) {
      const res = await getPwaIcon(
        makeRequest(
          `https://studio.hirahmat.dev/studio/pwa-icon/${variant}`,
          "studio.hirahmat.dev",
        ),
        { params: Promise.resolve({ variant }) },
      );
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "image/png");
      const bytes = new Uint8Array(await res.arrayBuffer());
      const dims = readPngDimensions(bytes);
      assert.deepEqual(dims, { width: w, height: h });
    }

    const unknownRes = await getPwaIcon(
      makeRequest(
        "https://studio.hirahmat.dev/studio/pwa-icon/999.png",
        "studio.hirahmat.dev",
      ),
      { params: Promise.resolve({ variant: "999.png" }) },
    );
    assert.equal(unknownRes.status, 404);
  });
});
