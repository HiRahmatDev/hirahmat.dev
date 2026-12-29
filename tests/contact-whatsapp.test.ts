import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";

import { WHATSAPP_ROUTE_PATH } from "../app/(main)/components/cta/copy";
import { GET as whatsappGet } from "../app/api/contact/whatsapp/route";
import {
  buildWhatsAppRedirectUrl,
  DEFAULT_WHATSAPP_GREETING,
  getWhatsAppPhoneNumber,
  MAX_WHATSAPP_TEXT_LENGTH,
  sanitizeWhatsAppText,
} from "../app/lib/contact/whatsapp-server";

const TEST_PHONE = "6280000000000";
const TEST_ENV = { WHATSAPP_PHONE_NUMBER: TEST_PHONE };

describe("WhatsApp contact redirect route & helpers", () => {
  it("parses and validates WHATSAPP_PHONE_NUMBER strictly as digits", () => {
    assert.equal(getWhatsAppPhoneNumber(TEST_ENV), TEST_PHONE);
    assert.equal(
      getWhatsAppPhoneNumber({ WHATSAPP_PHONE_NUMBER: "  +62 800-0000-0000  " }),
      TEST_PHONE,
    );
    assert.equal(getWhatsAppPhoneNumber({}), null);
    assert.equal(getWhatsAppPhoneNumber({ WHATSAPP_PHONE_NUMBER: "" }), null);
    assert.equal(getWhatsAppPhoneNumber({ WHATSAPP_PHONE_NUMBER: "1234" }), null);
    assert.equal(
      getWhatsAppPhoneNumber({ WHATSAPP_PHONE_NUMBER: "6280000000000abc" }),
      null,
    );
    assert.equal(
      getWhatsAppPhoneNumber({ WHATSAPP_PHONE_NUMBER: "1234567890123456" }),
      null,
    );
  });

  it("returns null when WHATSAPP_PHONE_NUMBER is missing or invalid", () => {
    assert.equal(buildWhatsAppRedirectUrl("Halo", "id", {}), null);
    assert.equal(
      buildWhatsAppRedirectUrl("Halo", "id", { WHATSAPP_PHONE_NUMBER: "invalid" }),
      null,
    );
  });

  it("uses the default concise Indonesian greeting when ?text is omitted or empty", () => {
    const expected = `https://wa.me/${TEST_PHONE}?text=${encodeURIComponent(DEFAULT_WHATSAPP_GREETING)}`;

    assert.equal(buildWhatsAppRedirectUrl(null, null, TEST_ENV), expected);
    assert.equal(buildWhatsAppRedirectUrl("", null, TEST_ENV), expected);
    assert.equal(buildWhatsAppRedirectUrl("   \n\t  ", null, TEST_ENV), expected);
  });

  it("builds a clean wa.me redirect URL with trimmed & encoded custom ?text", () => {
    const url = buildWhatsAppRedirectUrl(
      "  Halo Rahmat, butuh bantuan web!  ",
      "id",
      TEST_ENV,
    );
    assert.equal(
      url,
      `https://wa.me/${TEST_PHONE}?text=Halo%20Rahmat%2C%20butuh%20bantuan%20web!`,
    );
  });

  it("caps incoming WhatsApp text to MAX_WHATSAPP_TEXT_LENGTH characters", () => {
    const oversized = "a".repeat(MAX_WHATSAPP_TEXT_LENGTH + 250);
    const sanitized = sanitizeWhatsAppText(`  ${oversized}  `);
    assert.equal(sanitized.length, MAX_WHATSAPP_TEXT_LENGTH);

    const url = buildWhatsAppRedirectUrl(oversized, "id", TEST_ENV);
    assert.ok(url);
    const parsed = new URL(url);
    assert.equal(parsed.origin, "https://wa.me");
    assert.equal(parsed.pathname, `/${TEST_PHONE}`);
    assert.equal(
      parsed.searchParams.get("text")?.length,
      MAX_WHATSAPP_TEXT_LENGTH,
    );
  });

  it("route handler returns 503 when unconfigured and 307 + no-store when configured", async () => {
    const prevPhone = process.env.WHATSAPP_PHONE_NUMBER;
    try {
      delete process.env.WHATSAPP_PHONE_NUMBER;
      const missingRes = whatsappGet(
        new NextRequest("https://hirahmat.dev/api/contact/whatsapp?lang=en"),
      );
      assert.equal(missingRes.status, 503);
      assert.equal(missingRes.headers.get("cache-control"), "no-store");
      const missingBody = (await missingRes.json()) as { error?: string };
      assert.ok(missingBody.error);

      process.env.WHATSAPP_PHONE_NUMBER = TEST_PHONE;
      const okRes = whatsappGet(
        new NextRequest(
          "https://hirahmat.dev/api/contact/whatsapp?text=Halo+Rahmat",
        ),
      );
      assert.equal(okRes.status, 307);
      assert.equal(okRes.headers.get("cache-control"), "no-store");
      assert.equal(
        okRes.headers.get("location"),
        `https://wa.me/${TEST_PHONE}?text=Halo%20Rahmat`,
      );
    } finally {
      if (prevPhone === undefined) delete process.env.WHATSAPP_PHONE_NUMBER;
      else process.env.WHATSAPP_PHONE_NUMBER = prevPhone;
    }
  });

  it("client CTA modules target internal route and never expose raw wa.me numbers", () => {
    assert.equal(WHATSAPP_ROUTE_PATH, "/api/contact/whatsapp");
    const ctaDir = path.join(process.cwd(), "app/(main)/components/cta");
    for (const file of fs.readdirSync(ctaDir)) {
      const content = fs.readFileSync(path.join(ctaDir, file), "utf8");
      assert.equal(
        /wa\.me\/\d+/i.test(content),
        false,
        `Raw WhatsApp URL must not appear in client module ${file}`,
      );
    }
  });
});
