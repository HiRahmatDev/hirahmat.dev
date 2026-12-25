import { type NextRequest } from "next/server";

import { requireStudioSession, studioJson } from "./api-helpers";
import {
  type BrainClient,
  getDefaultBrainClient,
  isValidBrainMemoryKey,
  MAX_BRAIN_REQUEST_BYTES,
  validateBrainTagQuery,
  validateBrainUpdatePayload,
} from "./brain";

export async function handleStudioBrainListGet(
  request: NextRequest,
  client?: BrainClient,
) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  const tagCheck = validateBrainTagQuery(request.nextUrl.searchParams.get("tag"));
  if (!tagCheck.ok) {
    return studioJson({ ok: false, error: tagCheck.error }, { status: 400 });
  }

  const resolvedClient = client ?? getDefaultBrainClient();
  const result = await resolvedClient.listMemories(tagCheck.tag);

  if (!result.ok) {
    return studioJson(
      {
        ok: false,
        configured: result.configured,
        error: result.error,
      },
      { status: result.status },
    );
  }

  return studioJson({
    ok: true,
    configured: true,
    count: result.count,
    memories: result.memories,
  });
}

export async function handleStudioBrainDetailGet(
  request: NextRequest,
  key: string,
  client?: BrainClient,
) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  if (!isValidBrainMemoryKey(key)) {
    return studioJson(
      { ok: false, error: "Key memori tidak valid." },
      { status: 400 },
    );
  }

  const resolvedClient = client ?? getDefaultBrainClient();
  const result = await resolvedClient.getMemory(key);

  if (!result.ok) {
    return studioJson(
      {
        ok: false,
        configured: result.configured,
        error: result.error,
      },
      { status: result.status },
    );
  }

  return studioJson({
    ok: true,
    configured: true,
    memory: result.memory,
  });
}

export async function handleStudioBrainDetailPut(
  request: NextRequest,
  key: string,
  client?: BrainClient,
) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  if (!isValidBrainMemoryKey(key)) {
    return studioJson(
      { ok: false, error: "Key memori tidak valid." },
      { status: 400 },
    );
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BRAIN_REQUEST_BYTES) {
    return studioJson(
      { ok: false, error: "Ukuran permintaan melebihi batas." },
      { status: 413 },
    );
  }

  let rawBody: unknown;
  try {
    const text = await request.text();
    if (Buffer.byteLength(text, "utf8") > MAX_BRAIN_REQUEST_BYTES) {
      return studioJson(
        { ok: false, error: "Ukuran permintaan melebihi batas." },
        { status: 413 },
      );
    }
    rawBody = JSON.parse(text);
  } catch {
    return studioJson(
      { ok: false, error: "Body JSON tidak valid." },
      { status: 400 },
    );
  }

  const validated = validateBrainUpdatePayload(rawBody);
  if (!validated.ok) {
    return studioJson({ ok: false, error: validated.error }, { status: 400 });
  }

  const resolvedClient = client ?? getDefaultBrainClient();
  const result = await resolvedClient.updateMemory(key, validated.data);

  if (!result.ok) {
    if ("conflict" in result && result.conflict) {
      return studioJson(
        {
          ok: false,
          conflict: true,
          error: result.error,
          current: result.current,
        },
        { status: 409 },
      );
    }
    return studioJson(
      {
        ok: false,
        configured: result.configured,
        error: result.error,
      },
      { status: result.status },
    );
  }

  return studioJson({
    ok: true,
    created: result.created,
    memory: result.memory,
  });
}
