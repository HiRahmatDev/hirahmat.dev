import { type NextRequest } from "next/server";

import { handleStudioBrainListGet } from "@/app/lib/studio/brain-handler";

export async function GET(request: NextRequest) {
  return handleStudioBrainListGet(request);
}
