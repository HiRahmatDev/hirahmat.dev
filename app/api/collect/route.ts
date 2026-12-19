import type { NextRequest } from "next/server";

import { handleCollectRequest } from "@/app/lib/analytics/collect-handler";

export async function POST(request: NextRequest) {
  return handleCollectRequest(request);
}
