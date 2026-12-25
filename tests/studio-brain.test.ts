import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";

import {
  encryptSessionToken,
  SESSION_COOKIE_NAME,
} from "../app/lib/studio/auth";
import {
  type BrainMemoryRecord,
  createInMemoryBrainClient,
  createWorkerBrainClient,
  isValidBrainMemoryKey,
  MAX_BRAIN_CONTENT_CHARS,
  MAX_BRAIN_TAGS,
  MAX_BRAIN_TITLE_CHARS,
  validateBrainTagQuery,
  validateBrainUpdatePayload,
} from "../app/lib/studio/brain";
import {
  handleStudioBrainDetailGet,
  handleStudioBrainDetailPut,
  handleStudioBrainListGet,
} from "../app/lib/studio/brain-handler";
import { proxy } from "../proxy";

const TEST_SECRET = "studio-brain-test-session-secret-0123456789abcdef";

function makeSessionCookie(): string {
  const now = Date.now();
  const token = encryptSessionToken(
    {
      githubId: 12345,
      login: "HiRahmatDev",
      name: "Rahmat",
      iat: now,
      exp: now + 3_600_000,
    },
    TEST_SECRET,
  );
  return `${SESSION_COOKIE_NAME}=${token}`;
}

async function withStudioEnv<T>(
  overrides: Record<string, string | undefined>,
  fn: () => Promise<T>,
): Promise<T> {
  const keys = [
    "STUDIO_LOCAL_FS",
    "STUDIO_SESSION_SECRET",
    "STUDIO_ALLOWED_GITHUB_ID",
    "STUDIO_ALLOWED_GITHUB_LOGIN",
    "STUDIO_BRAIN_API_TOKEN",
    "STUDIO_BRAIN_LOCAL_MOCK",
    "BRAIN_API_BASE_URL",
    ...Object.keys(overrides),
  ];
  const uniqueKeys = Array.from(new Set(keys));
  const previous = new Map<string, string | undefined>();
  for (const k of uniqueKeys) {
    previous.set(k, process.env[k]);
  }

  process.env.STUDIO_LOCAL_FS = "true";
  process.env.STUDIO_SESSION_SECRET = TEST_SECRET;
  process.env.STUDIO_ALLOWED_GITHUB_ID = "12345";
  process.env.STUDIO_ALLOWED_GITHUB_LOGIN = "HiRahmatDev";
  delete process.env.STUDIO_BRAIN_API_TOKEN;
  delete process.env.STUDIO_BRAIN_LOCAL_MOCK;

  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }

  try {
    return await fn();
  } finally {
    for (const [k, v] of previous.entries()) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const SAMPLE_RECORDS: BrainMemoryRecord[] = [
  {
    key: "writing_style",
    title: "Editorial Voice",
    tags: ["editorial", "voice"],
    version: 3,
    updated_by: "gemini",
    updated_at: "2026-12-24T12:00:00.000Z",
    content_md: "## Voice\n\nCalm and direct.",
  },
  {
    key: "content_strategy",
    title: "Content Strategy",
    tags: ["strategy"],
    version: 1,
    updated_by: "agy",
    updated_at: "2026-12-23T08:00:00.000Z",
    content_md: "Focus on shipped work.",
  },
];

describe("Studio Brain key & payload validation", () => {
  it("accepts valid memory keys and rejects path traversal or malformed keys", () => {
    for (const valid of [
      "a",
      "writing_style",
      "profile.rahmat-2026",
      "0-note_v1.2",
      "a".repeat(120),
    ]) {
      assert.equal(
        isValidBrainMemoryKey(valid),
        true,
        `Expected valid key: ${valid}`,
      );
    }

    for (const bad of [
      "",
      " ",
      "Writing_Style",
      "-leading-dash",
      ".leading-dot",
      "_leading-underscore",
      "../secret",
      "a..b",
      "a/b",
      "a\\b",
      "foo bar",
      "foo?bar=1",
      "a".repeat(121),
      null,
      123,
    ]) {
      assert.equal(
        isValidBrainMemoryKey(bad),
        false,
        `Expected invalid key: ${String(bad)}`,
      );
    }
  });

  it("validates update payloads, normalizes tags, and rejects oversized fields", () => {
    const ok = validateBrainUpdatePayload({
      title: "  Updated Voice  ",
      content_md: "Line 1\r\nLine 2",
      tags: [" Editorial ", "voice", "editorial", "AI Ops"],
      expected_version: 3,
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.data.title, "Updated Voice");
      assert.equal(ok.data.content_md, "Line 1\nLine 2");
      assert.deepEqual(ok.data.tags, ["editorial", "voice", "ai-ops"]);
      assert.equal(ok.data.expected_version, 3);
    }

    assert.equal(
      validateBrainUpdatePayload({ title: "   ", content_md: "ok" }).ok,
      false,
    );
    assert.equal(
      validateBrainUpdatePayload({
        title: "x".repeat(MAX_BRAIN_TITLE_CHARS + 1),
        content_md: "ok",
      }).ok,
      false,
    );
    assert.equal(
      validateBrainUpdatePayload({
        title: "ok",
        content_md: "x".repeat(MAX_BRAIN_CONTENT_CHARS + 1),
      }).ok,
      false,
    );
    assert.equal(
      validateBrainUpdatePayload({
        title: "ok",
        content_md: "ok",
        tags: Array.from({ length: MAX_BRAIN_TAGS + 1 }, (_, i) => `t${i}`),
      }).ok,
      false,
    );
    assert.equal(
      validateBrainUpdatePayload({
        title: "ok",
        content_md: "ok",
        tags: ["bad/tag"],
      }).ok,
      false,
    );
    assert.equal(
      validateBrainUpdatePayload({
        title: "ok",
        content_md: "ok",
        expected_version: -1,
      }).ok,
      false,
    );
    assert.equal(
      validateBrainUpdatePayload({
        title: "ok",
        content_md: "ok",
        expected_version: 1.5,
      }).ok,
      false,
    );

    assert.equal(validateBrainTagQuery(null).ok, true);
    assert.equal(validateBrainTagQuery("Editorial").ok, true);
    assert.equal(validateBrainTagQuery("../bad").ok, false);
  });
});

describe("Studio Brain API auth, CSRF, host isolation, and optimistic locking", () => {
  it("enforces host isolation (404), session auth (401), and CSRF Origin check on PUT (403)", async () => {
    await withStudioEnv({}, async () => {
      const client = createInMemoryBrainClient(SAMPLE_RECORDS);
      const cookie = makeSessionCookie();

      // Public host hirahmat.dev -> 404 even with valid cookie
      const publicList = await handleStudioBrainListGet(
        new NextRequest("https://hirahmat.dev/api/studio/brain", {
          headers: { host: "hirahmat.dev", cookie },
        }),
        client,
      );
      assert.equal(publicList.status, 404);

      const publicPut = await handleStudioBrainDetailPut(
        new NextRequest("https://hirahmat.dev/api/studio/brain/writing_style", {
          method: "PUT",
          headers: {
            host: "hirahmat.dev",
            origin: "https://hirahmat.dev",
            cookie,
          },
          body: JSON.stringify({ title: "X", content_md: "Y" }),
        }),
        "writing_style",
        client,
      );
      assert.equal(publicPut.status, 404);

      // Unauthenticated on studio.hirahmat.dev -> 401
      const unauthGet = await handleStudioBrainListGet(
        new NextRequest("https://studio.hirahmat.dev/api/studio/brain", {
          headers: { host: "studio.hirahmat.dev" },
        }),
        client,
      );
      assert.equal(unauthGet.status, 401);

      const unauthDetail = await handleStudioBrainDetailGet(
        new NextRequest(
          "https://studio.hirahmat.dev/api/studio/brain/writing_style",
          { headers: { host: "studio.hirahmat.dev" } },
        ),
        "writing_style",
        client,
      );
      assert.equal(unauthDetail.status, 401);

      // PUT without Origin header -> 403 CSRF
      const missingOriginPut = await handleStudioBrainDetailPut(
        new NextRequest(
          "https://studio.hirahmat.dev/api/studio/brain/writing_style",
          {
            method: "PUT",
            headers: {
              host: "studio.hirahmat.dev",
              cookie,
              "content-type": "application/json",
            },
            body: JSON.stringify({ title: "X", content_md: "Y" }),
          },
        ),
        "writing_style",
        client,
      );
      assert.equal(missingOriginPut.status, 403);

      // PUT with cross-origin Origin header -> 403 CSRF
      const evilOriginPut = await handleStudioBrainDetailPut(
        new NextRequest(
          "https://studio.hirahmat.dev/api/studio/brain/writing_style",
          {
            method: "PUT",
            headers: {
              host: "studio.hirahmat.dev",
              origin: "https://evil.example",
              cookie,
              "content-type": "application/json",
            },
            body: JSON.stringify({ title: "X", content_md: "Y" }),
          },
        ),
        "writing_style",
        client,
      );
      assert.equal(evilOriginPut.status, 403);

      // Proxy routes studio.hirahmat.dev/brain -> /studio/brain and blocks hirahmat.dev/studio/brain
      const studioBrainRoute = proxy(
        new NextRequest("https://studio.hirahmat.dev/brain", {
          headers: { host: "studio.hirahmat.dev" },
        }),
      );
      assert.equal(
        studioBrainRoute.headers.get("x-middleware-rewrite"),
        "https://studio.hirahmat.dev/studio/brain",
      );
      assert.equal(
        studioBrainRoute.headers.get("x-robots-tag"),
        "noindex, nofollow",
      );

      const publicBrainRoute = proxy(
        new NextRequest("https://hirahmat.dev/studio/brain", {
          headers: { host: "hirahmat.dev" },
        }),
      );
      assert.equal(
        publicBrainRoute.headers.get("x-middleware-rewrite"),
        "https://hirahmat.dev/__studio-not-found__",
      );
    });
  });

  it("supports listing, tag filtering, detail reads, optimistic locking (200 vs 409), and manual source semantics", async () => {
    await withStudioEnv({}, async () => {
      const client = createInMemoryBrainClient(SAMPLE_RECORDS);
      const cookie = makeSessionCookie();

      // List all
      const listRes = await handleStudioBrainListGet(
        new NextRequest("https://studio.hirahmat.dev/api/studio/brain", {
          headers: { host: "studio.hirahmat.dev", cookie },
        }),
        client,
      );
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as {
        ok: boolean;
        count: number;
        memories: Array<{ key: string }>;
      };
      assert.equal(listJson.ok, true);
      assert.equal(listJson.count, 2);

      // List filtered by tag
      const tagRes = await handleStudioBrainListGet(
        new NextRequest(
          "https://studio.hirahmat.dev/api/studio/brain?tag=strategy",
          { headers: { host: "studio.hirahmat.dev", cookie } },
        ),
        client,
      );
      assert.equal(tagRes.status, 200);
      const tagJson = (await tagRes.json()) as {
        count: number;
        memories: Array<{ key: string }>;
      };
      assert.equal(tagJson.count, 1);
      assert.equal(tagJson.memories[0].key, "content_strategy");

      // Invalid key rejected with 400
      const badKey = await handleStudioBrainDetailGet(
        new NextRequest("https://studio.hirahmat.dev/api/studio/brain/bad", {
          headers: { host: "studio.hirahmat.dev", cookie },
        }),
        "../secret",
        client,
      );
      assert.equal(badKey.status, 400);

      // Detail GET
      const detailRes = await handleStudioBrainDetailGet(
        new NextRequest(
          "https://studio.hirahmat.dev/api/studio/brain/writing_style",
          { headers: { host: "studio.hirahmat.dev", cookie } },
        ),
        "writing_style",
        client,
      );
      assert.equal(detailRes.status, 200);
      const detailJson = (await detailRes.json()) as {
        memory: BrainMemoryRecord;
      };
      assert.equal(detailJson.memory.version, 3);
      assert.equal(detailJson.memory.updated_by, "gemini");

      // PUT with matching expected_version (3) -> 200, increments to v4, updated_by = "manual"
      const okPut = await handleStudioBrainDetailPut(
        new NextRequest(
          "https://studio.hirahmat.dev/api/studio/brain/writing_style",
          {
            method: "PUT",
            headers: {
              host: "studio.hirahmat.dev",
              origin: "https://studio.hirahmat.dev",
              cookie,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              title: "Editorial Voice v4",
              tags: ["editorial", "voice", "refined"],
              content_md: "## Voice\n\nCrisp and calm.",
              expected_version: 3,
            }),
          },
        ),
        "writing_style",
        client,
      );
      assert.equal(okPut.status, 200);
      const okPutJson = (await okPut.json()) as {
        ok: boolean;
        created: boolean;
        memory: BrainMemoryRecord;
      };
      assert.equal(okPutJson.ok, true);
      assert.equal(okPutJson.created, false);
      assert.equal(okPutJson.memory.version, 4);
      assert.equal(okPutJson.memory.updated_by, "manual");
      assert.equal(okPutJson.memory.title, "Editorial Voice v4");

      // PUT with stale expected_version (3) -> 409 forwarding current (v4) without overwriting
      const conflictPut = await handleStudioBrainDetailPut(
        new NextRequest(
          "https://studio.hirahmat.dev/api/studio/brain/writing_style",
          {
            method: "PUT",
            headers: {
              host: "studio.hirahmat.dev",
              origin: "https://studio.hirahmat.dev",
              cookie,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              title: "Stale overwrite attempt",
              tags: ["stale"],
              content_md: "Should not overwrite",
              expected_version: 3,
            }),
          },
        ),
        "writing_style",
        client,
      );
      assert.equal(conflictPut.status, 409);
      const conflictJson = (await conflictPut.json()) as {
        ok: boolean;
        conflict: boolean;
        current: BrainMemoryRecord | null;
      };
      assert.equal(conflictJson.ok, false);
      assert.equal(conflictJson.conflict, true);
      assert.ok(conflictJson.current);
      assert.equal(conflictJson.current.version, 4);
      assert.equal(conflictJson.current.title, "Editorial Voice v4");
    });
  });

  it("handles missing STUDIO_BRAIN_API_TOKEN gracefully (503 configured: false) and never leaks secrets on Worker errors", async () => {
    await withStudioEnv({ STUDIO_BRAIN_API_TOKEN: undefined }, async () => {
      const cookie = makeSessionCookie();

      const res = await handleStudioBrainListGet(
        new NextRequest("https://studio.hirahmat.dev/api/studio/brain", {
          headers: { host: "studio.hirahmat.dev", cookie },
        }),
      );
      assert.equal(res.status, 503);
      const json = (await res.json()) as {
        ok: boolean;
        configured: boolean;
        error: string;
      };
      assert.equal(json.ok, false);
      assert.equal(json.configured, false);
      assert.equal(json.error.includes("STUDIO_BRAIN_API_TOKEN"), false);
      assert.equal(json.error.includes("Bearer"), false);
    });

    // Worker HTTP client sends Bearer token, forwards 409 current, and sanitizes 500/error messages
    const secretToken = "super-secret-brain-bearer-token-999";
    let capturedAuth = "";
    let capturedUrl = "";

    const workerClient = createWorkerBrainClient({
      env: {
        BRAIN_API_BASE_URL: "https://brain.hirahmat.dev/",
        STUDIO_BRAIN_API_TOKEN: secretToken,
      },
      fetchImpl: async (input, init) => {
        capturedUrl = String(input);
        capturedAuth =
          (init?.headers as Record<string, string>)?.Authorization ?? "";

        if (capturedUrl.endsWith("/internal/memories/conflict_key")) {
          return new Response(
            JSON.stringify({
              ok: false,
              conflict: true,
              error: "Version mismatch",
              current: SAMPLE_RECORDS[0],
            }),
            { status: 409, headers: { "content-type": "application/json" } },
          );
        }

        return new Response(
          `Internal Worker crash with token ${secretToken} and stack trace`,
          { status: 500 },
        );
      },
    });

    const conflictResult = await workerClient.updateMemory("conflict_key", {
      title: "Test",
      content_md: "Body",
      tags: [],
      expected_version: 1,
    });
    assert.equal(capturedUrl, "https://brain.hirahmat.dev/internal/memories/conflict_key");
    assert.equal(capturedAuth, `Bearer ${secretToken}`);
    assert.equal(conflictResult.ok, false);
    if (!conflictResult.ok && "conflict" in conflictResult) {
      assert.equal(conflictResult.status, 409);
      assert.equal(conflictResult.current?.key, "writing_style");
    } else {
      assert.fail("Expected 409 conflict result");
    }

    const errorResult = await workerClient.listMemories();
    assert.equal(errorResult.ok, false);
    if (!errorResult.ok) {
      assert.equal(errorResult.status, 502);
      assert.equal(errorResult.error.includes(secretToken), false);
      assert.equal(errorResult.error.includes("stack trace"), false);
    }
  });
});
