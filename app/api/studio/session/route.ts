import { type NextRequest } from "next/server";

import { requireStudioSession, studioJson } from "@/app/lib/studio/api-helpers";
import { toPublicUser } from "@/app/lib/studio/auth";
import { isLocalFsMode } from "@/app/lib/studio/github";

export function GET(request: NextRequest) {
  const auth = requireStudioSession(request);
  if (!auth.ok) {
    return auth.response;
  }

  return studioJson({
    authenticated: true,
    user: toPublicUser(auth.session),
    storageMode: isLocalFsMode() ? "local-fs" : "github",
  });
}
