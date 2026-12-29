import { NextResponse, type NextRequest } from "next/server";

import { buildWhatsAppRedirectUrl } from "@/app/lib/contact/whatsapp-server";

export function GET(request: NextRequest) {
  const text = request.nextUrl.searchParams.get("text");
  const lang = request.nextUrl.searchParams.get("lang");
  const destination = buildWhatsAppRedirectUrl(text, lang);

  if (!destination) {
    return NextResponse.json(
      { error: "WhatsApp contact is not configured" },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  return NextResponse.redirect(destination, {
    status: 307,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
