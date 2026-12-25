import { NextResponse, type NextRequest } from "next/server";

import { createHandoffToken } from "@/app/lib/ngopi-gate";
import {
  buildNgopiEnterUrl,
  getNgopiSecurityHeaders,
  verifyPublicUnlockOrigin,
} from "@/app/lib/ngopi-host";

export async function POST(request: NextRequest) {
  const host = request.headers.get("host");
  const headers = getNgopiSecurityHeaders(host);

  const originCheck = verifyPublicUnlockOrigin(request.headers);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason || "Forbidden" },
      { status: 403, headers },
    );
  }

  const token = createHandoffToken();
  if (!token) {
    return NextResponse.json(
      { error: "Gate is not configured" },
      { status: 503, headers },
    );
  }

  const enterUrl = buildNgopiEnterUrl(host, token);
  return NextResponse.json({ enterUrl }, { status: 200, headers });
}
