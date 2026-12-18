import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { WHATSAPP_ROUTE_PATH } from "../app/(main)/components/cta/copy";
import {
  buildWhatsAppRedirectUrl,
  DEFAULT_WHATSAPP_GREETING,
  MAX_WHATSAPP_TEXT_LENGTH,
  sanitizeWhatsAppText,
} from "../app/lib/contact/whatsapp-server";

describe("WhatsApp contact redirect route & helpers", () => {
  it("uses the default concise Indonesian greeting when ?text is omitted or empty", () => {
    const expected = `https://wa.me/6281316123639?text=${encodeURIComponent(DEFAULT_WHATSAPP_GREETING)}`;

    assert.equal(buildWhatsAppRedirectUrl(null), expected);
    assert.equal(buildWhatsAppRedirectUrl(""), expected);
    assert.equal(buildWhatsAppRedirectUrl("   \n\t  "), expected);
  });

  it("builds a clean wa.me redirect URL with trimmed & encoded custom ?text", () => {
    const url = buildWhatsAppRedirectUrl("  Halo Rahmat, butuh bantuan web!  ");
    assert.equal(
      url,
      "https://wa.me/6281316123639?text=Halo%20Rahmat%2C%20butuh%20bantuan%20web!",
    );
  });

  it("caps incoming WhatsApp text to MAX_WHATSAPP_TEXT_LENGTH characters", () => {
    const oversized = "a".repeat(MAX_WHATSAPP_TEXT_LENGTH + 250);
    const sanitized = sanitizeWhatsAppText(`  ${oversized}  `);
    assert.equal(sanitized.length, MAX_WHATSAPP_TEXT_LENGTH);

    const url = buildWhatsAppRedirectUrl(oversized);
    const parsed = new URL(url);
    assert.equal(parsed.origin, "https://wa.me");
    assert.equal(parsed.pathname, "/6281316123639");
    assert.equal(
      parsed.searchParams.get("text")?.length,
      MAX_WHATSAPP_TEXT_LENGTH,
    );
  });

  it("route handler delegates to buildWhatsAppRedirectUrl with 307 + no-store", () => {
    const routeSource = fs.readFileSync(
      path.join(process.cwd(), "app/api/contact/whatsapp/route.ts"),
      "utf8",
    );
    assert.ok(routeSource.includes("buildWhatsAppRedirectUrl"));
    assert.ok(routeSource.includes("status: 307"));
    assert.ok(routeSource.includes('"Cache-Control": "no-store"'));
  });

  it("client CTA modules target internal route and never expose raw phone number", () => {
    assert.equal(WHATSAPP_ROUTE_PATH, "/api/contact/whatsapp");
    const ctaDir = path.join(process.cwd(), "app/(main)/components/cta");
    for (const file of fs.readdirSync(ctaDir)) {
      const content = fs.readFileSync(path.join(ctaDir, file), "utf8");
      assert.ok(
        !content.includes("6281316123639"),
        `Raw phone number must not appear in client module ${file}`,
      );
    }
  });
});
