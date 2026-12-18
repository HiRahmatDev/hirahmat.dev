import { NextResponse, type NextRequest } from "next/server";

import { buildWhatsAppRedirectUrl } from "@/app/lib/contact/whatsapp-server";

export function GET(request: NextRequest) {
  const text = request.nextUrl.searchParams.get("text");
  const destination = buildWhatsAppRedirectUrl(text);

  return NextResponse.redirect(destination, {
    status: 307,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
