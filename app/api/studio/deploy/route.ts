import { type NextRequest } from "next/server";

import {
  deployAfterCommit,
  requireStudioSession,
  studioErrorResponse,
  studioJson,
} from "@/app/lib/studio/api-helpers";
import { getProductionDeployStatus } from "@/app/lib/studio/github";

export async function GET(request: NextRequest) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  try {
    const status = await getProductionDeployStatus();
    return studioJson(status);
  } catch (error) {
    return studioErrorResponse(error, "Failed to read deploy status");
  }
}

export async function POST(request: NextRequest) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  try {
    const deploy = await deployAfterCommit();
    if (deploy.deployError) {
      return studioJson({ error: deploy.deployError }, { status: 502 });
    }
    return studioJson(deploy);
  } catch (error) {
    return studioErrorResponse(error, "Failed to trigger production deploy");
  }
}
