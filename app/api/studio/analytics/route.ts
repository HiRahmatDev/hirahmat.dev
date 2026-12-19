import type { NextRequest } from "next/server";

import { handleStudioAnalyticsRequest } from "@/app/lib/analytics/studio-handler";

export async function GET(request: NextRequest) {
  return handleStudioAnalyticsRequest(request);
}
