import { type NextRequest } from "next/server";

import {
  handleStudioBrainDetailGet,
  handleStudioBrainDetailPut,
} from "@/app/lib/studio/brain-handler";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  const { key } = await context.params;
  return handleStudioBrainDetailGet(request, key);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  const { key } = await context.params;
  return handleStudioBrainDetailPut(request, key);
}
