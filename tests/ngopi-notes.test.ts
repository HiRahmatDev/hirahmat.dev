import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";

import {
  getAllowedCollectHosts,
  verifyCollectOrigin,
} from "../app/lib/analytics/validation";
import { POST as unlockPost } from "../app/api/ngopi/unlock/route";
import { GET as studioMediaGet } from "../app/api/studio/media/route";
import {
  GET as studioNotesGet,
  POST as studioNotesPost,
} from "../app/api/studio/notes/route";
import {
  DELETE as studioNoteDelete,
  PUT as studioNotePut,
} from "../app/api/studio/notes/[slug]/route";
import { galleryThumbSrc } from "../app/lib/article-gallery";
import { isBrainHostname } from "../app/lib/brain-host";
import {
  getNoteRepoPath,
  GithubNoteRepository,
  LocalMdxNoteRepository,
  parseNoteMdx,
  readNgopiMediaBytes,
  readNgopiMediaBytesFromGithub,
  RuntimeNoteRepository,
  serializeNoteMdx,
} from "../app/lib/content/notes";
import {
  canAccessNgopiListing,
  canAccessNgopiSlug,
  createGateCookieValue,
  createHandoffToken,
  createInviteToken,
  getNgopiGateKey,
  mintCookieForInvitedSlug,
  NGOPI_COOKIE_NAME,
  NGOPI_MAX_COOKIE_BYTES,
  verifyGateCookieValue,
  verifyHandoffToken,
  verifyInviteToken,
} from "../app/lib/ngopi-gate";
import {
  buildNgopiEnterUrl,
  buildNgopiRedirectUrl,
  isLocalOrPreviewHost,
  isNgopiHostname,
  NGOPI_PUBLIC_NOT_FOUND_PATH,
  shouldUseSecureNgopiCookie,
  verifyPublicUnlockOrigin,
} from "../app/lib/ngopi-host";
import { isTelemetryHostAllowed } from "../app/lib/preview-host";
import { buildRobotsForHost } from "../app/lib/seo/robots";
import {
  encryptSessionToken,
  SESSION_COOKIE_NAME,
} from "../app/lib/studio/auth";
import {
  getNgopiGithubToken,
  getNgopiLocalDir,
  getNgopiRepoTarget,
  parseGithubRepoSpec,
} from "../app/lib/studio/config";
import {
  deleteRepoFile,
  listRepoDirectory,
  readRepoBinaryFile,
  readRepoTextFile,
  StudioHttpError,
  writeRepoFile,
} from "../app/lib/studio/github";
import { isSafeArticleCover, toStudioPreviewSrc } from "../app/lib/studio/preview";
import { extractHostname } from "../app/lib/studio/security";
import { isUnknownSubdomainHost } from "../app/lib/subdomain-host";
import {
  validateNoteSaveInput,
  validateSafeRepoPath,
  validateStudioMediaPath,
} from "../app/lib/studio/validation";
import { GET as enterGet } from "../app/ngopi/enter/route";
import { GET as ngopiMediaGet } from "../app/ngopi/media/[filename]/route";
import sitemap from "../app/sitemap";
import { proxy } from "../proxy";

const SAMPLE_SLUG_A = "sample-note-alpha";
const SAMPLE_SLUG_B = "sample-note-beta";
const SAMPLE_DRAFT_SLUG = "sample-note-draft";
const SAMPLE_PHOTO = "sample-photo.webp";
const SAMPLE_HERO = "ilustrasi-cowok-ngopi.webp";

// Minimal valid WebP RIFF header (12+ bytes) for magic-byte verification
const MINIMAL_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, // RIFF
  0x14, 0x00, 0x00, 0x00, // size
  0x57, 0x45, 0x42, 0x50, // WEBP
  0x56, 0x50, 0x38, 0x20, // VP8
  0x08, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
]);

function createSyntheticNgopiFixtureDir(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ngopi-notes-fixture-"));
  const notesDir = path.join(root, "content", "notes");
  const mediaDir = path.join(root, "content", "notes-media");
  fs.mkdirSync(notesDir, { recursive: true });
  fs.mkdirSync(mediaDir, { recursive: true });

  fs.writeFileSync(
    path.join(notesDir, `${SAMPLE_SLUG_A}.mdx`),
    serializeNoteMdx(
      {
        slug: SAMPLE_SLUG_A,
        title: "Catatan Contoh Alpha",
        desc: "Ringkasan catatan contoh pertama.",
        publishedOn: "2026-04-10",
        updatedOn: "2026-04-10T10:00:00.000Z",
        status: "published",
      },
      `Paragraf pembuka catatan contoh.\n\n<LocalImage src="/ngopi/media/${SAMPLE_PHOTO}" alt="Contoh foto" />`,
    ),
    "utf8",
  );

  fs.writeFileSync(
    path.join(notesDir, `${SAMPLE_SLUG_B}.mdx`),
    serializeNoteMdx(
      {
        slug: SAMPLE_SLUG_B,
        title: "Catatan Contoh Beta",
        desc: "Ringkasan catatan contoh kedua.",
        publishedOn: "2026-03-01",
        updatedOn: "2026-03-01T08:00:00.000Z",
        status: "published",
      },
      "Paragraf catatan contoh kedua tanpa gambar.",
    ),
    "utf8",
  );

  fs.writeFileSync(
    path.join(notesDir, `${SAMPLE_DRAFT_SLUG}.mdx`),
    serializeNoteMdx(
      {
        slug: SAMPLE_DRAFT_SLUG,
        title: "Draft Contoh",
        desc: "Belum dipublikasikan.",
        publishedOn: "2026-04-12",
        updatedOn: "2026-04-12T08:00:00.000Z",
        status: "draft",
      },
      "Isi draft sementara.",
    ),
    "utf8",
  );

  fs.writeFileSync(path.join(mediaDir, SAMPLE_PHOTO), MINIMAL_WEBP_BYTES);
  fs.writeFileSync(path.join(mediaDir, SAMPLE_HERO), MINIMAL_WEBP_BYTES);

  return root;
}

async function withEnvOverrides<T>(
  overrides: Record<string, string | undefined>,
  fn: () => Promise<T>,
): Promise<T> {
  const previous = new Map<string, string | undefined>();
  for (const key of Object.keys(overrides)) {
    previous.set(key, process.env[key]);
    const val = overrides[key];
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
  try {
    return await fn();
  } finally {
    for (const [key, val] of previous.entries()) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  }
}

describe("Private Ngopi notes storage (local fixture & GitHub-backed repository)", () => {
  it("loads synthetic notes in newest-first order, filters drafts, and keeps private media out of public/", async () => {
    const fixtureRoot = createSyntheticNgopiFixtureDir();
    try {
      const repo = new LocalMdxNoteRepository(path.join(fixtureRoot, "content"));
      const published = await repo.listNotes();

      assert.deepEqual(
        published.map((n) => n.slug),
        [SAMPLE_SLUG_A, SAMPLE_SLUG_B],
      );

      const withDrafts = await repo.listNotes({ includeDrafts: true });
      assert.deepEqual(
        withDrafts.map((n) => n.slug),
        [SAMPLE_DRAFT_SLUG, SAMPLE_SLUG_A, SAMPLE_SLUG_B],
      );

      assert.equal(await repo.getNoteBySlug(SAMPLE_DRAFT_SLUG), null);
      const loadedDraft = await repo.getNoteBySlug(SAMPLE_DRAFT_SLUG, {
        includeDrafts: true,
      });
      assert.equal(loadedDraft?.status, "draft");

      // Private ngopi images must NEVER live under public/images/ngopi/
      assert.equal(
        fs.existsSync(path.join(process.cwd(), "public", "images", "ngopi")),
        false,
        "public/images/ngopi must not exist",
      );

      // Filmstrip thumbnails must never route private media through /_next/image
      assert.equal(
        galleryThumbSrc(`/ngopi/media/${SAMPLE_PHOTO}`),
        `/ngopi/media/${SAMPLE_PHOTO}`,
      );
    } finally {
      fs.rmSync(fixtureRoot, { recursive: true, force: true });
    }
  });

  it("reads notes and private media from a private GitHub repository via GithubNoteRepository", async () => {
    const noteAlphaRaw = serializeNoteMdx(
      {
        slug: SAMPLE_SLUG_A,
        title: "Alpha from GitHub",
        desc: "Remote **note**.",
        publishedOn: "2026-05-01",
        updatedOn: "2026-05-01T00:00:00.000Z",
        status: "published",
      },
      "Body alpha.",
    );
    const noteDraftRaw = serializeNoteMdx(
      {
        slug: SAMPLE_DRAFT_SLUG,
        title: "Draft from GitHub",
        desc: "Hidden draft.",
        publishedOn: "2026-05-02",
        updatedOn: "2026-05-02T00:00:00.000Z",
        status: "draft",
      },
      "Draft body.",
    );

    const requests: Array<{ url: string; auth: string; accept: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      requests.push({
        url,
        auth: headers.Authorization ?? "",
        accept: headers.Accept ?? "",
      });

      if (
        url ===
        "https://api.github.com/repos/HiRahmatDev/hirahmat-notes/contents/content/notes?ref=main"
      ) {
        return new Response(
          JSON.stringify([
            {
              name: `${SAMPLE_SLUG_A}.mdx`,
              path: `content/notes/${SAMPLE_SLUG_A}.mdx`,
              sha: "sha-alpha",
              type: "file",
            },
            {
              name: `${SAMPLE_DRAFT_SLUG}.mdx`,
              path: `content/notes/${SAMPLE_DRAFT_SLUG}.mdx`,
              sha: "sha-draft",
              type: "file",
            },
            { name: "README.md", path: "content/notes/README.md", sha: "sha-r", type: "file" },
          ]),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (
        url ===
        `https://api.github.com/repos/HiRahmatDev/hirahmat-notes/contents/content/notes/${SAMPLE_SLUG_A}.mdx?ref=main`
      ) {
        return new Response(noteAlphaRaw, { status: 200 });
      }

      if (
        url ===
        `https://api.github.com/repos/HiRahmatDev/hirahmat-notes/contents/content/notes/${SAMPLE_DRAFT_SLUG}.mdx?ref=main`
      ) {
        return new Response(noteDraftRaw, { status: 200 });
      }

      if (
        url ===
        `https://api.github.com/repos/HiRahmatDev/hirahmat-notes/contents/content/notes-media/${SAMPLE_PHOTO}?ref=main`
      ) {
        return new Response(MINIMAL_WEBP_BYTES, { status: 200 });
      }

      return new Response("Not Found", { status: 404 });
    };

    const target = { owner: "HiRahmatDev", repo: "hirahmat-notes", branch: "main" };
    const repo = new GithubNoteRepository({
      target,
      token: "ghp_test_ngopi_token",
      fetchImpl: mockFetch,
    });

    const notes = await repo.listNotes();
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.slug, SAMPLE_SLUG_A);
    assert.equal(notes[0]?.plainDesc, "Remote note.");
    assert.ok(requests.every((r) => r.auth === "Bearer ghp_test_ngopi_token"));

    const allNotes = await repo.listNotes({ includeDrafts: true });
    assert.deepEqual(
      allNotes.map((n) => n.slug),
      [SAMPLE_DRAFT_SLUG, SAMPLE_SLUG_A],
    );

    const alpha = await repo.getNoteBySlug(SAMPLE_SLUG_A);
    assert.equal(alpha?.body.trim(), "Body alpha.");
    assert.equal(await repo.getNoteBySlug(SAMPLE_DRAFT_SLUG), null);
    assert.equal(await repo.getNoteBySlug("missing-note"), null);
    assert.equal(await repo.getNoteBySlug("../escape"), null);

    const media = await readNgopiMediaBytesFromGithub({
      target,
      token: "ghp_test_ngopi_token",
      filename: SAMPLE_PHOTO,
      fetchImpl: mockFetch,
    });
    assert.ok(media);
    assert.deepEqual(Buffer.from(media), MINIMAL_WEBP_BYTES);

    const missingMedia = await readNgopiMediaBytesFromGithub({
      target,
      token: "ghp_test_ngopi_token",
      filename: "does-not-exist.webp",
      fetchImpl: mockFetch,
    });
    assert.equal(missingMedia, null);

    // Invalid filename rejected without issuing a network request
    const beforeCount = requests.length;
    assert.equal(
      await readNgopiMediaBytesFromGithub({
        target,
        token: "ghp_test_ngopi_token",
        filename: "../secret.webp",
        fetchImpl: mockFetch,
      }),
      null,
    );
    assert.equal(requests.length, beforeCount);
  });

  it("handles NGOPI_LOCAL_DIR fallback and unconfigured environments gracefully", async () => {
    const fixtureRoot = createSyntheticNgopiFixtureDir();
    try {
      // Unconfigured env returns [] / null cleanly without crashing next build
      await withEnvOverrides(
        {
          NGOPI_LOCAL_DIR: undefined,
          STUDIO_LOCAL_FS: undefined,
          NGOPI_GITHUB_REPO: undefined,
          NGOPI_GITHUB_TOKEN: undefined,
          STUDIO_GITHUB_TOKEN: undefined,
        },
        async () => {
          const runtime = new RuntimeNoteRepository();
          assert.deepEqual(await runtime.listNotes(), []);
          assert.equal(await runtime.getNoteBySlug(SAMPLE_SLUG_A), null);
          assert.equal(await readNgopiMediaBytes(SAMPLE_PHOTO), null);
        },
      );

      // NGOPI_LOCAL_DIR works in non-prod even when STUDIO_LOCAL_FS is unset
      await withEnvOverrides(
        {
          NGOPI_LOCAL_DIR: fixtureRoot,
          STUDIO_LOCAL_FS: undefined,
          NGOPI_GITHUB_REPO: undefined,
        },
        async () => {
          const runtime = new RuntimeNoteRepository();
          const notes = await runtime.listNotes();
          assert.deepEqual(
            notes.map((n) => n.slug),
            [SAMPLE_SLUG_A, SAMPLE_SLUG_B],
          );
          const media = await readNgopiMediaBytes(SAMPLE_PHOTO);
          assert.ok(media);
          assert.deepEqual(Buffer.from(media), MINIMAL_WEBP_BYTES);
        },
      );
    } finally {
      fs.rmSync(fixtureRoot, { recursive: true, force: true });
    }
  });

  it("parses Ngopi env config safely and routes Studio GitHub operations to NGOPI_GITHUB_REPO with token fallback", async () => {
    assert.deepEqual(parseGithubRepoSpec("HiRahmatDev/hirahmat-notes"), {
      owner: "HiRahmatDev",
      repo: "hirahmat-notes",
    });
    assert.equal(parseGithubRepoSpec(""), null);
    assert.equal(parseGithubRepoSpec("only-owner"), null);
    assert.equal(parseGithubRepoSpec("a/b/c"), null);
    assert.equal(parseGithubRepoSpec("../evil"), null);
    assert.equal(parseGithubRepoSpec("owner/.."), null);

    assert.deepEqual(
      getNgopiRepoTarget({
        NGOPI_GITHUB_REPO: "HiRahmatDev/hirahmat-notes",
        NGOPI_GITHUB_BRANCH: "notes-main",
      }),
      { owner: "HiRahmatDev", repo: "hirahmat-notes", branch: "notes-main" },
    );
    assert.equal(
      getNgopiGithubToken({
        NGOPI_GITHUB_TOKEN: "dedicated-token",
        STUDIO_GITHUB_TOKEN: "studio-token",
      }),
      "dedicated-token",
    );
    assert.equal(
      getNgopiGithubToken({ STUDIO_GITHUB_TOKEN: "studio-token" }),
      "studio-token",
    );
    assert.equal(
      getNgopiLocalDir({
        NODE_ENV: "production",
        NGOPI_LOCAL_DIR: "../hirahmat-notes",
      }),
      null,
    );

    const calls: Array<{ method: string; url: string; auth: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ method, url, auth: headers.Authorization ?? "" });

      if (method === "GET" && url.includes("/contents/content/notes?")) {
        return new Response(
          JSON.stringify([
            {
              name: `${SAMPLE_SLUG_A}.mdx`,
              path: `content/notes/${SAMPLE_SLUG_A}.mdx`,
              sha: "abc123",
              type: "file",
            },
          ]),
          { status: 200 },
        );
      }
      if (method === "GET" && url.includes(`/contents/content/notes/${SAMPLE_SLUG_A}.mdx`)) {
        return new Response(
          JSON.stringify({
            path: `content/notes/${SAMPLE_SLUG_A}.mdx`,
            sha: "abc123",
            encoding: "base64",
            content: Buffer.from("---\nslug: \"sample-note-alpha\"\ntitle: \"Alpha\"\n---\nHi\n").toString("base64"),
          }),
          { status: 200 },
        );
      }
      if (method === "GET" && url.includes(`/contents/content/notes-media/${SAMPLE_PHOTO}`)) {
        return new Response(MINIMAL_WEBP_BYTES, { status: 200 });
      }
      if (method === "PUT") {
        return new Response(
          JSON.stringify({
            content: { sha: "new-sha" },
            commit: { sha: "commit-sha", html_url: "https://github.com/example/commit/1" },
          }),
          { status: 201 },
        );
      }
      if (method === "DELETE") {
        return new Response(
          JSON.stringify({
            commit: { html_url: "https://github.com/example/commit/2" },
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const prodFallbackEnv = {
      NODE_ENV: "production",
      NGOPI_GITHUB_REPO: "HiRahmatDev/hirahmat-notes",
      STUDIO_GITHUB_TOKEN: "fallback-studio-pat",
    };

    const listed = await listRepoDirectory("content/notes", "content/notes", {
      target: "ngopi",
      env: prodFallbackEnv,
      fetchImpl: mockFetch,
    });
    assert.equal(listed.length, 1);

    const textFile = await readRepoTextFile(
      getNoteRepoPath(SAMPLE_SLUG_A),
      "content/notes/",
      { target: "ngopi", env: prodFallbackEnv, fetchImpl: mockFetch },
    );
    assert.equal(textFile?.sha, "abc123");

    const binFile = await readRepoBinaryFile(
      `content/notes-media/${SAMPLE_PHOTO}`,
      "content/notes-media/",
      { target: "ngopi", env: prodFallbackEnv, fetchImpl: mockFetch },
    );
    assert.ok(binFile);
    assert.deepEqual(binFile, MINIMAL_WEBP_BYTES);

    const written = await writeRepoFile({
      repoPath: getNoteRepoPath("new-note"),
      allowedPrefix: "content/notes/",
      contentBuffer: Buffer.from("hello"),
      message: "create note",
      create: true,
      target: "ngopi",
      env: {
        ...prodFallbackEnv,
        NGOPI_GITHUB_TOKEN: "dedicated-ngopi-pat",
      },
      fetchImpl: mockFetch,
    });
    assert.equal(written.sha, "new-sha");

    const deleted = await deleteRepoFile({
      repoPath: getNoteRepoPath(SAMPLE_SLUG_A),
      allowedPrefix: "content/notes/",
      message: "delete note",
      sha: "abc123",
      target: "ngopi",
      env: prodFallbackEnv,
      fetchImpl: mockFetch,
    });
    assert.equal(deleted.commitUrl, "https://github.com/example/commit/2");

    assert.ok(
      calls.every((c) =>
        c.url.startsWith(
          "https://api.github.com/repos/HiRahmatDev/hirahmat-notes/contents/",
        ),
      ),
    );
    assert.equal(calls[0]?.auth, "Bearer fallback-studio-pat");
    assert.equal(calls[3]?.auth, "Bearer dedicated-ngopi-pat");

    // Missing NGOPI_GITHUB_REPO in prod fails with 503 StudioHttpError
    await assert.rejects(
      listRepoDirectory("content/notes", "content/notes", {
        target: "ngopi",
        env: { NODE_ENV: "production", STUDIO_GITHUB_TOKEN: "pat" },
        fetchImpl: mockFetch,
      }),
      (err: unknown) => err instanceof StudioHttpError && err.status === 503,
    );
  });

  it("round-trips note frontmatter serialization cleanly", () => {
    const raw = serializeNoteMdx(
      {
        slug: "test-note",
        title: "Catatan Sore",
        desc: "Secangkir kopi hangat.",
        publishedOn: "2026-03-01",
        updatedOn: "2026-03-01T10:00:00.000Z",
        status: "draft",
      },
      "Paragraf pertama.\n\nParagraf kedua.",
    );
    const parsed = parseNoteMdx(raw, "fallback");
    assert.equal(parsed.frontmatter.slug, "test-note");
    assert.equal(parsed.frontmatter.title, "Catatan Sore");
    assert.equal(parsed.frontmatter.status, "draft");
    assert.equal(parsed.body.trim(), "Paragraf pertama.\n\nParagraf kedua.");
  });
});

describe("Ngopi gate cryptography & host matching", () => {
  const prodSecretEnv = {
    NODE_ENV: "production",
    STUDIO_SESSION_SECRET: "a".repeat(48),
  };
  const dedicatedSecretEnv = {
    NODE_ENV: "production",
    NGOPI_GATE_SECRET: "b".repeat(48),
    STUDIO_SESSION_SECRET: "a".repeat(48),
  };
  const prodNoSecretEnv = { NODE_ENV: "production" };
  const devEnv = { NODE_ENV: "development" };

  it("derives keys safely and fails closed in production without secrets", () => {
    assert.equal(getNgopiGateKey(prodNoSecretEnv), null);
    assert.ok(getNgopiGateKey(devEnv));

    const studioDerived = getNgopiGateKey(prodSecretEnv);
    const dedicated = getNgopiGateKey(dedicatedSecretEnv);
    assert.ok(studioDerived);
    assert.ok(dedicated);
    assert.notDeepEqual(studioDerived, dedicated);
  });

  it("verifies handoff tokens and rejects tampered or expired ones", () => {
    const now = 1_760_000_000_000;
    const token = createHandoffToken(prodSecretEnv, now);
    assert.ok(token);
    assert.equal(verifyHandoffToken(token, prodSecretEnv, now + 60_000), true);
    assert.equal(
      verifyHandoffToken(token, prodSecretEnv, now + 10 * 60_000),
      false,
    );
    assert.equal(verifyHandoffToken(`${token}x`, prodSecretEnv, now), false);
    assert.equal(verifyHandoffToken(token, dedicatedSecretEnv, now), false);
  });

  it("binds invite tokens strictly to their slug", () => {
    const tokenA = createInviteToken(SAMPLE_SLUG_A, prodSecretEnv);
    assert.ok(tokenA);

    assert.equal(verifyInviteToken(tokenA, SAMPLE_SLUG_A, prodSecretEnv), true);
    assert.equal(verifyInviteToken(tokenA, SAMPLE_SLUG_B, prodSecretEnv), false);
    assert.equal(verifyInviteToken(`${tokenA}0`, SAMPLE_SLUG_A, prodSecretEnv), false);
    assert.equal(verifyInviteToken(tokenA, "../etc/passwd", prodSecretEnv), false);
  });

  it("enforces full vs slug-scoped unlock cookies", () => {
    const now = 1_760_000_000_000;
    const fullCookie = createGateCookieValue({ scope: "all" }, prodSecretEnv, now);
    assert.ok(fullCookie);
    const parsedFull = verifyGateCookieValue(fullCookie, prodSecretEnv, now + 1000);
    assert.equal(canAccessNgopiListing(parsedFull), true);
    assert.equal(canAccessNgopiSlug(parsedFull, SAMPLE_SLUG_A), true);
    assert.equal(canAccessNgopiSlug(parsedFull, SAMPLE_SLUG_B), true);

    const slugCookie = mintCookieForInvitedSlug(
      SAMPLE_SLUG_A,
      null,
      prodSecretEnv,
      now,
    );
    assert.ok(slugCookie);
    const parsedSlug = verifyGateCookieValue(slugCookie, prodSecretEnv, now + 1000);
    assert.equal(canAccessNgopiListing(parsedSlug), false);
    assert.equal(canAccessNgopiSlug(parsedSlug, SAMPLE_SLUG_A), true);
    assert.equal(canAccessNgopiSlug(parsedSlug, SAMPLE_SLUG_B), false);

    // Tampered cookie is rejected
    assert.equal(verifyGateCookieValue(`${fullCookie}z`, prodSecretEnv, now), null);
  });

  it("distinguishes ngopi, local/LAN/Tailscale, and public hosts accurately", () => {
    assert.equal(isNgopiHostname("ngopi.hirahmat.dev", prodSecretEnv), true);
    assert.equal(isNgopiHostname("ngopi.localhost:3000", devEnv), true);
    assert.equal(isNgopiHostname("ngopi.localhost:3000", prodSecretEnv), false);
    assert.equal(isNgopiHostname("hirahmat.dev", prodSecretEnv), false);

    assert.equal(isLocalOrPreviewHost("localhost:3457"), true);
    assert.equal(isLocalOrPreviewHost("127.0.0.1:3457"), true);
    assert.equal(isLocalOrPreviewHost("192.168.1.42:3457"), true);
    assert.equal(isLocalOrPreviewHost("mac-mini.tail123.ts.net:3457"), true);
    assert.equal(isLocalOrPreviewHost("hirahmat.dev"), false);
    assert.equal(isLocalOrPreviewHost("preview.hirahmat.dev"), false);

    assert.equal(
      buildNgopiEnterUrl("hirahmat.dev", "tok"),
      "https://ngopi.hirahmat.dev/enter?t=tok",
    );
    assert.equal(
      buildNgopiEnterUrl("localhost:3457", "tok"),
      "/ngopi/enter?t=tok",
    );
    assert.equal(
      buildNgopiEnterUrl("mac-mini.tail123.ts.net:3457", "tok"),
      "/ngopi/enter?t=tok",
    );
  });

  it("validates Origin allowlist for POST /api/ngopi/unlock", () => {
    assert.equal(
      verifyPublicUnlockOrigin(
        new Headers({
          host: "hirahmat.dev",
          origin: "https://hirahmat.dev",
        }),
        prodSecretEnv,
      ).ok,
      true,
    );
    assert.equal(
      verifyPublicUnlockOrigin(
        new Headers({
          host: "localhost:3457",
          origin: "http://localhost:3457",
        }),
        prodSecretEnv,
      ).ok,
      true,
    );
    assert.equal(
      verifyPublicUnlockOrigin(
        new Headers({
          host: "hirahmat.dev",
          origin: "https://evil.example",
        }),
        prodSecretEnv,
      ).ok,
      false,
    );
    assert.equal(
      verifyPublicUnlockOrigin(
        new Headers({
          host: "hirahmat.dev",
        }),
        prodSecretEnv,
      ).ok,
      false,
    );
  });
});

describe("Ngopi proxy 404 gate, unlock handoff, invite redirect, and SEO isolation", () => {
  function withTestSecret<T>(fn: () => T): T {
    const prevSecret = process.env.NGOPI_GATE_SECRET;
    process.env.NGOPI_GATE_SECRET = "test-ngopi-secret-key-for-unit-tests-0123456789";
    try {
      return fn();
    } finally {
      if (prevSecret === undefined) delete process.env.NGOPI_GATE_SECRET;
      else process.env.NGOPI_GATE_SECRET = prevSecret;
    }
  }

  async function withTestSecretAsync<T>(fn: () => Promise<T>): Promise<T> {
    const prevSecret = process.env.NGOPI_GATE_SECRET;
    process.env.NGOPI_GATE_SECRET = "test-ngopi-secret-key-for-unit-tests-0123456789";
    try {
      return await fn();
    } finally {
      if (prevSecret === undefined) delete process.env.NGOPI_GATE_SECRET;
      else process.env.NGOPI_GATE_SECRET = prevSecret;
    }
  }

  it("returns 404 rewrite for unauthenticated ngopi.hirahmat.dev/ and /<slug>", () => {
    withTestSecret(() => {
      const homeRes = proxy(
        new NextRequest("https://ngopi.hirahmat.dev/", {
          headers: { host: "ngopi.hirahmat.dev" },
        }),
      );
      assert.equal(
        homeRes.headers.get("x-middleware-rewrite"),
        `https://ngopi.hirahmat.dev${NGOPI_PUBLIC_NOT_FOUND_PATH}`,
      );
      assert.equal(homeRes.headers.get("x-robots-tag"), "noindex, nofollow");

      const detailRes = proxy(
        new NextRequest(`https://ngopi.hirahmat.dev/${SAMPLE_SLUG_A}`, {
          headers: { host: "ngopi.hirahmat.dev" },
        }),
      );
      assert.equal(
        detailRes.headers.get("x-middleware-rewrite"),
        `https://ngopi.hirahmat.dev${NGOPI_PUBLIC_NOT_FOUND_PATH}`,
      );
    });
  });

  it("always returns 404 rewrite for /ngopi and /ngopi/* on public hirahmat.dev and preview.hirahmat.dev", () => {
    withTestSecret(() => {
      const fullCookie = createGateCookieValue({ scope: "all" })!;

      for (const host of ["hirahmat.dev", "preview.hirahmat.dev"]) {
        const res = proxy(
          new NextRequest(`https://${host}/ngopi`, {
            headers: {
              host,
              cookie: `${NGOPI_COOKIE_NAME}=${fullCookie}`,
            },
          }),
        );
        assert.equal(
          res.headers.get("x-middleware-rewrite"),
          `https://${host}${NGOPI_PUBLIC_NOT_FOUND_PATH}`,
        );
        assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
      }
    });
  });

  it("completes POST /api/ngopi/unlock -> GET /ngopi/enter -> unlocked cookie flow", async () => {
    await withTestSecretAsync(async () => {
      // Cross-origin unlock is rejected
      const forbidden = await unlockPost(
        new NextRequest("https://hirahmat.dev/api/ngopi/unlock", {
          method: "POST",
          headers: {
            host: "hirahmat.dev",
            origin: "https://attacker.example",
          },
        }),
      );
      assert.equal(forbidden.status, 403);

      // Valid unlock returns signed handoff URL
      const unlockRes = await unlockPost(
        new NextRequest("https://hirahmat.dev/api/ngopi/unlock", {
          method: "POST",
          headers: {
            host: "hirahmat.dev",
            origin: "https://hirahmat.dev",
          },
        }),
      );
      assert.equal(unlockRes.status, 200);
      const { enterUrl } = (await unlockRes.json()) as { enterUrl: string };
      assert.ok(enterUrl.startsWith("https://ngopi.hirahmat.dev/enter?t="));

      // Tampered ?t= returns 404
      const badEnter = await enterGet(
        new NextRequest(`${enterUrl}tampered`, {
          headers: { host: "ngopi.hirahmat.dev" },
        }),
      );
      assert.equal(badEnter.status, 404);

      // Valid ?t= sets HttpOnly cookie and 302 redirects stripping ?t=
      const okEnter = await enterGet(
        new NextRequest(enterUrl, {
          headers: {
            host: "ngopi.hirahmat.dev",
            "x-forwarded-proto": "https",
          },
        }),
      );
      assert.equal(okEnter.status, 302);
      assert.equal(
        okEnter.headers.get("location"),
        "https://ngopi.hirahmat.dev/",
      );
      const setCookie = okEnter.headers.get("set-cookie") || "";
      assert.ok(setCookie.includes(`${NGOPI_COOKIE_NAME}=`));
      assert.ok(setCookie.toLowerCase().includes("httponly"));
      assert.ok(setCookie.toLowerCase().includes("samesite=lax"));

      const cookieMatch = setCookie.match(new RegExp(`${NGOPI_COOKIE_NAME}=([^;]+)`));
      assert.ok(cookieMatch);
      const cookieVal = cookieMatch[1];

      // With cookie, ngopi.hirahmat.dev/ rewrites cleanly to /ngopi with noindex
      const unlockedHome = proxy(
        new NextRequest("https://ngopi.hirahmat.dev/", {
          headers: {
            host: "ngopi.hirahmat.dev",
            cookie: `${NGOPI_COOKIE_NAME}=${cookieVal}`,
          },
        }),
      );
      assert.equal(
        unlockedHome.headers.get("x-middleware-rewrite"),
        "https://ngopi.hirahmat.dev/ngopi",
      );
      assert.equal(unlockedHome.headers.get("x-robots-tag"), "noindex, nofollow");
    });
  });

  it("allows slug A via valid ?k= invite token and rejects slug B & listing with 404", () => {
    withTestSecret(() => {
      const inviteA = createInviteToken(SAMPLE_SLUG_A)!;

      // Wrong slug with tokenA -> 404
      const wrongSlug = proxy(
        new NextRequest(
          `https://ngopi.hirahmat.dev/${SAMPLE_SLUG_B}?k=${encodeURIComponent(inviteA)}`,
          { headers: { host: "ngopi.hirahmat.dev" } },
        ),
      );
      assert.equal(
        wrongSlug.headers.get("x-middleware-rewrite"),
        `https://ngopi.hirahmat.dev${NGOPI_PUBLIC_NOT_FOUND_PATH}`,
      );

      // Valid slugA with tokenA -> 302 stripping ?k= and setting slug-scoped cookie
      const okInvite = proxy(
        new NextRequest(
          `https://ngopi.hirahmat.dev/${SAMPLE_SLUG_A}?k=${encodeURIComponent(inviteA)}`,
          {
            headers: {
              host: "ngopi.hirahmat.dev",
              "x-forwarded-proto": "https",
            },
          },
        ),
      );
      assert.equal(okInvite.status, 302);
      assert.equal(
        okInvite.headers.get("location"),
        `https://ngopi.hirahmat.dev/${SAMPLE_SLUG_A}`,
      );
      assert.equal(okInvite.headers.get("x-robots-tag"), "noindex, nofollow");
      assert.ok(
        (okInvite.headers.get("cache-control") || "").includes("no-store"),
      );

      const setCookie = okInvite.headers.get("set-cookie") || "";
      const match = setCookie.match(new RegExp(`${NGOPI_COOKIE_NAME}=([^;]+)`));
      assert.ok(match);
      const scopedCookie = match[1];

      // Scoped cookie unlocks slugA
      const readA = proxy(
        new NextRequest(`https://ngopi.hirahmat.dev/${SAMPLE_SLUG_A}`, {
          headers: {
            host: "ngopi.hirahmat.dev",
            cookie: `${NGOPI_COOKIE_NAME}=${scopedCookie}`,
          },
        }),
      );
      assert.equal(
        readA.headers.get("x-middleware-rewrite"),
        `https://ngopi.hirahmat.dev/ngopi/${SAMPLE_SLUG_A}`,
      );

      // Scoped cookie STILL blocks slugB and / with 404
      const readB = proxy(
        new NextRequest(`https://ngopi.hirahmat.dev/${SAMPLE_SLUG_B}`, {
          headers: {
            host: "ngopi.hirahmat.dev",
            cookie: `${NGOPI_COOKIE_NAME}=${scopedCookie}`,
          },
        }),
      );
      assert.equal(
        readB.headers.get("x-middleware-rewrite"),
        `https://ngopi.hirahmat.dev${NGOPI_PUBLIC_NOT_FOUND_PATH}`,
      );

      const readListing = proxy(
        new NextRequest("https://ngopi.hirahmat.dev/", {
          headers: {
            host: "ngopi.hirahmat.dev",
            cookie: `${NGOPI_COOKIE_NAME}=${scopedCookie}`,
          },
        }),
      );
      assert.equal(
        readListing.headers.get("x-middleware-rewrite"),
        `https://ngopi.hirahmat.dev${NGOPI_PUBLIC_NOT_FOUND_PATH}`,
      );
    });
  });

  it("blocks crawlers in robots.txt, excludes notes from sitemap.xml, and disables telemetry on ngopi", async () => {
    const robots = buildRobotsForHost("ngopi.hirahmat.dev");
    assert.deepEqual(robots, {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    });
    assert.equal("sitemap" in robots, false);

    assert.equal(isTelemetryHostAllowed("ngopi.hirahmat.dev"), false);

    const entries = await sitemap();
    for (const entry of entries) {
      assert.equal(entry.url.includes("/ngopi"), false);
      assert.equal(entry.url.includes(SAMPLE_SLUG_A), false);
      assert.equal(entry.url.includes(SAMPLE_SLUG_B), false);
    }
  });
});

describe("Studio notes validation, CRUD isolation, & path traversal protection", () => {
  it("validates note save payloads and rejects path traversal", () => {
    const valid = validateNoteSaveInput("catatan-baru", {
      title: "Catatan Baru",
      desc: "Ringkasan singkat.",
      body: "Isi catatan.",
      action: "publish",
      create: true,
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.data.frontmatter.status, "published");
      assert.equal(valid.data.frontmatter.slug, "catatan-baru");
    }

    assert.equal(
      validateNoteSaveInput("../secret", { title: "Bad" }).ok,
      false,
    );
    assert.equal(
      validateNoteSaveInput("a/b", { title: "Bad" }).ok,
      false,
    );
    assert.equal(
      validateSafeRepoPath("content/notes/../articles/foo.mdx", "content/notes/").ok,
      false,
    );
    assert.equal(
      validateSafeRepoPath(getNoteRepoPath(SAMPLE_SLUG_A), "content/notes/").ok,
      true,
    );

    // Private note media resolves to content/notes-media/ and legacy /images/ngopi/ is rejected
    const ngopiMedia = validateStudioMediaPath(`/ngopi/media/${SAMPLE_PHOTO}`);
    assert.equal(ngopiMedia.ok, true);
    if (ngopiMedia.ok) {
      assert.equal(ngopiMedia.repoPath, `content/notes-media/${SAMPLE_PHOTO}`);
      assert.equal(ngopiMedia.allowedPrefix, "content/notes-media/");
    }
    assert.equal(
      validateStudioMediaPath(`/images/ngopi/${SAMPLE_PHOTO}`).ok,
      false,
    );
    assert.equal(
      validateStudioMediaPath("/ngopi/media/../secret.webp").ok,
      false,
    );
    assert.equal(
      validateStudioMediaPath("/ngopi/media/sub/file.webp").ok,
      false,
    );
    assert.equal(
      toStudioPreviewSrc(`/ngopi/media/${SAMPLE_PHOTO}`),
      `/api/studio/media/raw?path=%2Fngopi%2Fmedia%2F${encodeURIComponent(SAMPLE_PHOTO)}`,
    );
    assert.equal(isSafeArticleCover(`/ngopi/media/${SAMPLE_PHOTO}`), false);
  });

  it("isolates Studio GET /api/studio/media?scope=ngopi from the public article media library", async () => {
    const fixtureRoot = createSyntheticNgopiFixtureDir();
    const secret = "s".repeat(48);
    try {
      await withEnvOverrides(
        {
          STUDIO_LOCAL_FS: "true",
          NGOPI_LOCAL_DIR: fixtureRoot,
          STUDIO_SESSION_SECRET: secret,
          STUDIO_ALLOWED_GITHUB_ID: "12345",
          STUDIO_ALLOWED_GITHUB_LOGIN: "HiRahmatDev",
        },
        async () => {
          const nowMs = Date.now();
          const token = encryptSessionToken(
            {
              githubId: 12345,
              login: "HiRahmatDev",
              name: "Rahmat",
              iat: nowMs,
              exp: nowMs + 3_600_000,
            },
            secret,
          );
          assert.ok(token);

          const ngopiRes = await studioMediaGet(
            new NextRequest("http://localhost:3000/api/studio/media?scope=ngopi", {
              headers: {
                host: "localhost:3000",
                cookie: `${SESSION_COOKIE_NAME}=${token}`,
              },
            }),
          );
          assert.equal(ngopiRes.status, 200);
          const ngopiJson = (await ngopiRes.json()) as {
            items: Array<{ name: string; url: string; folder: string }>;
          };
          assert.ok(
            ngopiJson.items.some(
              (i) =>
                i.url === `/ngopi/media/${SAMPLE_PHOTO}` &&
                i.folder === "notes-media",
            ),
          );

          const articleRes = await studioMediaGet(
            new NextRequest("http://localhost:3000/api/studio/media", {
              headers: {
                host: "localhost:3000",
                cookie: `${SESSION_COOKIE_NAME}=${token}`,
              },
            }),
          );
          assert.equal(articleRes.status, 200);
          const articleJson = (await articleRes.json()) as {
            items: Array<{ name: string; url: string; folder: string }>;
          };
          assert.equal(
            articleJson.items.some(
              (i) => i.url.includes("ngopi") || i.name === SAMPLE_PHOTO,
            ),
            false,
            "Private note media leaked into default Studio article media list",
          );
        },
      );
    } finally {
      fs.rmSync(fixtureRoot, { recursive: true, force: true });
    }
  });

  it("creates, publishes, updates, and deletes Studio notes in NGOPI_LOCAL_DIR without triggering hirahmat.dev deploy", async () => {
    const fixtureRoot = createSyntheticNgopiFixtureDir();
    const secret = "t".repeat(48);
    try {
      await withEnvOverrides(
        {
          STUDIO_LOCAL_FS: "true",
          NGOPI_LOCAL_DIR: fixtureRoot,
          STUDIO_SESSION_SECRET: secret,
          STUDIO_ALLOWED_GITHUB_ID: "12345",
          STUDIO_ALLOWED_GITHUB_LOGIN: "HiRahmatDev",
        },
        async () => {
          const nowMs = Date.now();
          const token = encryptSessionToken(
            {
              githubId: 12345,
              login: "HiRahmatDev",
              name: "Rahmat",
              iat: nowMs,
              exp: nowMs + 3_600_000,
            },
            secret,
          );
          const authHeaders = {
            host: "localhost:3000",
            origin: "http://localhost:3000",
            cookie: `${SESSION_COOKIE_NAME}=${token}`,
            "content-type": "application/json",
          };

          const createRes = await studioNotesPost(
            new NextRequest("http://localhost:3000/api/studio/notes", {
              method: "POST",
              headers: authHeaders,
              body: JSON.stringify({
                slug: "catatan-uji",
                title: "Catatan Uji",
                desc: "Ringkasan uji.",
                body: "Isi catatan uji.",
                action: "publish",
              }),
            }),
          );
          assert.equal(createRes.status, 201);
          const createJson = (await createRes.json()) as {
            deployed: boolean;
            note: { slug: string; status: string };
          };
          assert.equal(createJson.deployed, false);
          assert.equal(createJson.note.status, "published");
          assert.ok(
            fs.existsSync(
              path.join(fixtureRoot, "content", "notes", "catatan-uji.mdx"),
            ),
          );

          const updateRes = await studioNotePut(
            new NextRequest("http://localhost:3000/api/studio/notes/catatan-uji", {
              method: "PUT",
              headers: authHeaders,
              body: JSON.stringify({
                title: "Catatan Uji Updated",
                desc: "Ringkasan baru.",
                body: "Isi diperbarui.",
                action: "unpublish",
                sha: "local",
              }),
            }),
            { params: Promise.resolve({ slug: "catatan-uji" }) },
          );
          assert.equal(updateRes.status, 200);
          const updateJson = (await updateRes.json()) as {
            deployed: boolean;
            note: { status: string };
          };
          assert.equal(updateJson.deployed, false);
          assert.equal(updateJson.note.status, "draft");

          const listRes = await studioNotesGet(
            new NextRequest("http://localhost:3000/api/studio/notes", {
              headers: {
                host: "localhost:3000",
                cookie: `${SESSION_COOKIE_NAME}=${token}`,
              },
            }),
          );
          assert.equal(listRes.status, 200);
          const listJson = (await listRes.json()) as {
            notes: Array<{ slug: string }>;
          };
          assert.ok(listJson.notes.some((n) => n.slug === "catatan-uji"));

          const delRes = await studioNoteDelete(
            new NextRequest("http://localhost:3000/api/studio/notes/catatan-uji", {
              method: "DELETE",
              headers: authHeaders,
              body: JSON.stringify({ sha: "local" }),
            }),
            { params: Promise.resolve({ slug: "catatan-uji" }) },
          );
          assert.equal(delRes.status, 200);
          const delJson = (await delRes.json()) as {
            deleted: boolean;
            deployed: boolean;
          };
          assert.equal(delJson.deleted, true);
          assert.equal(delJson.deployed, false);
          assert.equal(
            fs.existsSync(
              path.join(fixtureRoot, "content", "notes", "catatan-uji.mdx"),
            ),
            false,
          );
        },
      );
    } finally {
      fs.rmSync(fixtureRoot, { recursive: true, force: true });
    }
  });
});

describe("Security hardening: private media route, Host validation, and cookie byte caps", () => {
  const prodSecretEnv = {
    NODE_ENV: "production",
    NGOPI_GATE_SECRET: "c".repeat(48),
  };

  it("enforces cookie auth, slug-scope isolation, and traversal protection on GET /ngopi/media/[filename]", async () => {
    const fixtureRoot = createSyntheticNgopiFixtureDir();
    try {
      await withEnvOverrides(
        {
          NGOPI_GATE_SECRET: "test-ngopi-secret-key-for-unit-tests-0123456789",
          NGOPI_LOCAL_DIR: fixtureRoot,
        },
        async () => {
          // 1. Locked (no cookie) -> 404
          const locked = await ngopiMediaGet(
            new NextRequest(
              `https://ngopi.hirahmat.dev/ngopi/media/${SAMPLE_PHOTO}`,
              { headers: { host: "ngopi.hirahmat.dev" } },
            ),
            { params: Promise.resolve({ filename: SAMPLE_PHOTO }) },
          );
          assert.equal(locked.status, 404);
          assert.equal(locked.headers.get("x-robots-tag"), "noindex, nofollow");

          // 2. Different slug invite cookie -> 404 (cannot read note A's photo with note B's cookie)
          const otherSlugCookie = mintCookieForInvitedSlug(SAMPLE_SLUG_B, null)!;
          const crossSlug = await ngopiMediaGet(
            new NextRequest(
              `https://ngopi.hirahmat.dev/ngopi/media/${SAMPLE_PHOTO}`,
              {
                headers: {
                  host: "ngopi.hirahmat.dev",
                  cookie: `${NGOPI_COOKIE_NAME}=${otherSlugCookie}`,
                },
              },
            ),
            { params: Promise.resolve({ filename: SAMPLE_PHOTO }) },
          );
          assert.equal(crossSlug.status, 404);

          // Slug-scoped invite cookie also cannot read listing hero illustration
          const heroWithSlugCookie = await ngopiMediaGet(
            new NextRequest(
              `https://ngopi.hirahmat.dev/ngopi/media/${SAMPLE_HERO}`,
              {
                headers: {
                  host: "ngopi.hirahmat.dev",
                  cookie: `${NGOPI_COOKIE_NAME}=${otherSlugCookie}`,
                },
              },
            ),
            { params: Promise.resolve({ filename: SAMPLE_HERO }) },
          );
          assert.equal(heroWithSlugCookie.status, 404);

          // 3. Matching slug invite cookie -> 200 with private, no-store headers
          const alphaCookie = mintCookieForInvitedSlug(SAMPLE_SLUG_A, null)!;
          const allowedScoped = await ngopiMediaGet(
            new NextRequest(
              `https://ngopi.hirahmat.dev/ngopi/media/${SAMPLE_PHOTO}`,
              {
                headers: {
                  host: "ngopi.hirahmat.dev",
                  cookie: `${NGOPI_COOKIE_NAME}=${alphaCookie}`,
                },
              },
            ),
            { params: Promise.resolve({ filename: SAMPLE_PHOTO }) },
          );
          assert.equal(allowedScoped.status, 200);
          assert.equal(allowedScoped.headers.get("content-type"), "image/webp");
          assert.equal(
            allowedScoped.headers.get("cache-control"),
            "private, no-store",
          );
          assert.equal(
            allowedScoped.headers.get("x-robots-tag"),
            "noindex, nofollow",
          );
          assert.equal(
            allowedScoped.headers.get("x-content-type-options"),
            "nosniff",
          );
          assert.equal(
            allowedScoped.headers.get("referrer-policy"),
            "no-referrer",
          );

          // 4. Full scope ("all") cookie -> 200 for hero & note images, 404 for traversal & public host
          const fullCookie = createGateCookieValue({ scope: "all" })!;
          const allowedHero = await ngopiMediaGet(
            new NextRequest(
              `https://ngopi.hirahmat.dev/ngopi/media/${SAMPLE_HERO}`,
              {
                headers: {
                  host: "ngopi.hirahmat.dev",
                  cookie: `${NGOPI_COOKIE_NAME}=${fullCookie}`,
                },
              },
            ),
            { params: Promise.resolve({ filename: SAMPLE_HERO }) },
          );
          assert.equal(allowedHero.status, 200);
          assert.equal(allowedHero.headers.get("content-type"), "image/webp");

          // Disguised non-image bytes with valid image extension are rejected (strict magic bytes)
          fs.writeFileSync(
            path.join(fixtureRoot, "content", "notes-media", "fake-svg.webp"),
            "<svg onload=alert(1)></svg>",
            "utf8",
          );
          const fakeImageRes = await ngopiMediaGet(
            new NextRequest(
              "https://ngopi.hirahmat.dev/ngopi/media/fake-svg.webp",
              {
                headers: {
                  host: "ngopi.hirahmat.dev",
                  cookie: `${NGOPI_COOKIE_NAME}=${fullCookie}`,
                },
              },
            ),
            { params: Promise.resolve({ filename: "fake-svg.webp" }) },
          );
          assert.equal(fakeImageRes.status, 404);

          for (const badName of [
            `../notes/${SAMPLE_SLUG_A}.mdx`,
            "..%2Fsecret.webp",
            "foo..bar.webp",
            "evil.svg",
            "missing.webp",
          ]) {
            const res = await ngopiMediaGet(
              new NextRequest("https://ngopi.hirahmat.dev/ngopi/media/x", {
                headers: {
                  host: "ngopi.hirahmat.dev",
                  cookie: `${NGOPI_COOKIE_NAME}=${fullCookie}`,
                },
              }),
              { params: Promise.resolve({ filename: badName }) },
            );
            assert.equal(res.status, 404, `Expected 404 for filename: ${badName}`);
          }

          const publicHostRes = await ngopiMediaGet(
            new NextRequest(
              `https://hirahmat.dev/ngopi/media/${SAMPLE_PHOTO}`,
              {
                headers: {
                  host: "hirahmat.dev",
                  cookie: `${NGOPI_COOKIE_NAME}=${fullCookie}`,
                },
              },
            ),
            { params: Promise.resolve({ filename: SAMPLE_PHOTO }) },
          );
          assert.equal(publicHostRes.status, 404);
        },
      );
    } finally {
      fs.rmSync(fixtureRoot, { recursive: true, force: true });
    }
  });

  it("blocks /images/ngopi/* and unauthenticated /ngopi/media/* across all hosts in proxy", () => {
    const prevSecret = process.env.NGOPI_GATE_SECRET;
    process.env.NGOPI_GATE_SECRET = "test-ngopi-secret-key-for-unit-tests-0123456789";
    try {
      const fullCookie = createGateCookieValue({ scope: "all" })!;

      // Legacy /images/ngopi/* is blocked even with a valid cookie on every host
      for (const host of [
        "hirahmat.dev",
        "preview.hirahmat.dev",
        "studio.hirahmat.dev",
        "ngopi.hirahmat.dev",
        "acak.hirahmat.dev",
        "localhost:3000",
      ]) {
        const res = proxy(
          new NextRequest(`https://${host}/images/ngopi/${SAMPLE_PHOTO}`, {
            headers: {
              host,
              cookie: `${NGOPI_COOKIE_NAME}=${fullCookie}`,
            },
          }),
        );
        assert.equal(
          new URL(res.headers.get("x-middleware-rewrite") || "").pathname,
          NGOPI_PUBLIC_NOT_FOUND_PATH,
          `Expected 404 rewrite for /images/ngopi/* on ${host}`,
        );
      }

      // /ngopi/media/* is blocked on public & studio hosts even with valid cookie
      for (const host of [
        "hirahmat.dev",
        "preview.hirahmat.dev",
        "studio.hirahmat.dev",
      ]) {
        const res = proxy(
          new NextRequest(`https://${host}/ngopi/media/${SAMPLE_PHOTO}`, {
            headers: {
              host,
              cookie: `${NGOPI_COOKIE_NAME}=${fullCookie}`,
            },
          }),
        );
        assert.equal(
          new URL(res.headers.get("x-middleware-rewrite") || "").pathname,
          NGOPI_PUBLIC_NOT_FOUND_PATH,
          `Expected 404 rewrite for /ngopi/media/* on ${host}`,
        );
      }

      // Unlocked ngopi.hirahmat.dev and localhost allow /ngopi/media/<file> through to route handler
      for (const host of ["ngopi.hirahmat.dev", "localhost:3000"]) {
        const okRes = proxy(
          new NextRequest(`https://${host}/ngopi/media/${SAMPLE_PHOTO}`, {
            headers: {
              host,
              cookie: `${NGOPI_COOKIE_NAME}=${fullCookie}`,
            },
          }),
        );
        assert.equal(okRes.headers.get("x-middleware-rewrite"), null);
        assert.equal(okRes.headers.get("x-robots-tag"), "noindex, nofollow");
      }
    } finally {
      if (prevSecret === undefined) delete process.env.NGOPI_GATE_SECRET;
      else process.env.NGOPI_GATE_SECRET = prevSecret;
    }
  });

  it("rejects malformed Host headers and prevents production HTTP downgrade in redirects", () => {
    const malformedHosts = [
      "user:80@evil.com",
      "ngopi.hirahmat.dev:abc",
      "ngopi.hirahmat.dev:99999",
      "ngopi.hirahmat.dev:0",
      "ngopi.hirahmat.dev:",
      "ngopi.hirahmat.dev/evil",
      "ngopi.hirahmat.dev\\evil",
      "ngopi.hirahmat.dev evil",
      "[::1]:abc",
      "[::1]extra",
      "brain.hirahmat.dev@evil.com",
    ];

    for (const badHost of malformedHosts) {
      assert.equal(extractHostname(badHost), "", `Should reject host: ${badHost}`);
      assert.equal(isBrainHostname(badHost), false);
      assert.equal(isNgopiHostname(badHost), false);
    }

    assert.equal(extractHostname("[::1]:3000"), "[::1]");
    assert.equal(isBrainHostname("brain.hirahmat.dev"), true);
    assert.equal(isBrainHostname("brain.hirahmat.dev:443"), true);

    // Production redirect NEVER downgrades to http:// via X-Forwarded-Proto: http
    assert.equal(
      buildNgopiRedirectUrl(
        "ngopi.hirahmat.dev",
        "http",
        "http://localhost:3000",
        `/${SAMPLE_SLUG_A}`,
      ).toString(),
      `https://ngopi.hirahmat.dev/${SAMPLE_SLUG_A}`,
    );
    assert.equal(
      buildNgopiRedirectUrl(
        "ngopi.hirahmat.dev",
        "http, https",
        "http://localhost:3000",
        "/",
      ).toString(),
      "https://ngopi.hirahmat.dev/",
    );

    // Malformed Host headers never throw TypeError: Invalid URL
    assert.equal(
      buildNgopiRedirectUrl(
        "ngopi.hirahmat.dev:abc",
        "http",
        "http://localhost:3000",
        `/${SAMPLE_SLUG_A}`,
      ).toString(),
      `https://ngopi.hirahmat.dev/${SAMPLE_SLUG_A}`,
    );
    assert.equal(
      buildNgopiRedirectUrl(
        "user:80@evil.com",
        "http",
        "http://localhost:3000",
        "/",
      ).toString(),
      "https://ngopi.hirahmat.dev/",
    );

    // Multi-hop X-Forwarded-Proto parses first hop cleanly on local/Tailscale hosts
    assert.equal(
      buildNgopiRedirectUrl(
        "mac-mini.tail123.ts.net:3457",
        "https, http",
        "http://localhost:3457",
        `/ngopi/${SAMPLE_SLUG_A}`,
      ).toString(),
      `https://mac-mini.tail123.ts.net:3457/ngopi/${SAMPLE_SLUG_A}`,
    );
    assert.equal(
      shouldUseSecureNgopiCookie("127.0.0.1:3457", "https, http", prodSecretEnv),
      true,
    );
    assert.equal(
      shouldUseSecureNgopiCookie("127.0.0.1:3457", "http, https", prodSecretEnv),
      false,
    );
  });

  it("keeps the newest invited slug after 51+ invites and stays within the 3500-byte cookie cap", () => {
    const now = 1_760_000_000_000;
    let cookie: string | null = null;
    for (let i = 1; i <= 55; i++) {
      cookie = mintCookieForInvitedSlug(`note-${i}`, cookie, prodSecretEnv, now);
      assert.ok(cookie, `Failed to mint cookie at invite ${i}`);
      assert.ok(
        Buffer.byteLength(cookie, "utf8") <= NGOPI_MAX_COOKIE_BYTES,
        `Cookie exceeded ${NGOPI_MAX_COOKIE_BYTES} bytes at invite ${i}`,
      );
    }

    const verified = verifyGateCookieValue(cookie, prodSecretEnv, now + 1000);
    assert.ok(verified && verified.scope === "slugs");
    assert.equal(verified.slugs.length, 50);
    assert.equal(canAccessNgopiSlug(verified, "note-55"), true);
    assert.equal(canAccessNgopiSlug(verified, "note-6"), true);
    assert.equal(canAccessNgopiSlug(verified, "note-1"), false);
    assert.equal(canAccessNgopiSlug(verified, "note-5"), false);

    // Re-inviting an existing slug moves it to the newest tail position
    const refreshed = mintCookieForInvitedSlug("note-6", cookie, prodSecretEnv, now);
    const verifiedRefreshed = verifyGateCookieValue(
      refreshed,
      prodSecretEnv,
      now + 1000,
    );
    assert.ok(verifiedRefreshed && verifiedRefreshed.scope === "slugs");
    assert.equal(
      verifiedRefreshed.slugs[verifiedRefreshed.slugs.length - 1],
      "note-6",
    );

    // 50 very long slugs evict oldest leading slugs until <= 3500 bytes, preserving newest
    let longCookie: string | null = null;
    const prefix = "a".repeat(65);
    for (let i = 1; i <= 50; i++) {
      const longSlug = `${prefix}-note-${i}`;
      longCookie = mintCookieForInvitedSlug(
        longSlug,
        longCookie,
        prodSecretEnv,
        now,
      );
      assert.ok(longCookie);
      assert.ok(
        Buffer.byteLength(longCookie, "utf8") <= NGOPI_MAX_COOKIE_BYTES,
        `Long-slug cookie exceeded ${NGOPI_MAX_COOKIE_BYTES} bytes at invite ${i}`,
      );
      const parsed = verifyGateCookieValue(longCookie, prodSecretEnv, now + 1000);
      assert.equal(
        canAccessNgopiSlug(parsed, longSlug),
        true,
        `Newest long slug ${longSlug} was dropped!`,
      );
    }
  });
});

describe("Wildcard unknown subdomain (*.hirahmat.dev) anti-fingerprinting", () => {
  const prodEnv = { NODE_ENV: "production" };
  const devEnv = { NODE_ENV: "development" };

  it("keeps all known hirahmat.dev hosts and dev/Tailscale/Vercel hosts normal", () => {
    const knownHosts = [
      "hirahmat.dev",
      "www.hirahmat.dev",
      "studio.hirahmat.dev",
      "preview.hirahmat.dev",
      "brain.hirahmat.dev",
      "ngopi.hirahmat.dev",
      "localhost:3000",
      "127.0.0.1:3159",
      "[::1]:3000",
      "192.168.1.42:3457",
      "mac-mini.tail123.ts.net:3457",
      "hirahmat-dev-git-feat.vercel.app",
    ];
    for (const host of knownHosts) {
      assert.equal(
        isUnknownSubdomainHost(host, prodEnv),
        false,
        `Known/allowed host wrongly classified as unknown: ${host}`,
      );
    }

    // Known *.localhost hosts in dev stay normal
    for (const devHost of [
      "studio.localhost:3000",
      "preview.localhost:3000",
      "ngopi.localhost:3000",
      "brain.localhost:3000",
    ]) {
      assert.equal(isUnknownSubdomainHost(devHost, devEnv), false);
    }

    // Unknown *.hirahmat.dev (and nested) are classified as unknown
    assert.equal(isUnknownSubdomainHost("acak.hirahmat.dev", prodEnv), true);
    assert.equal(isUnknownSubdomainHost("foo.bar.hirahmat.dev", prodEnv), true);
    assert.equal(isUnknownSubdomainHost("ACAK.HIRAHMAT.DEV:443", prodEnv), true);
    assert.equal(isUnknownSubdomainHost("acak.localhost:3000", devEnv), true);

    // Public vercel.app and apex hirahmat.dev still pass through proxy normally
    const vercelRes = proxy(
      new NextRequest("https://hirahmat-dev-preview.vercel.app/", {
        headers: { host: "hirahmat-dev-preview.vercel.app" },
      }),
    );
    assert.equal(vercelRes.headers.get("x-middleware-rewrite"), null);
    assert.equal(vercelRes.headers.get("x-robots-tag"), null);

    const apexSitemap = proxy(
      new NextRequest("https://hirahmat.dev/sitemap.xml", {
        headers: { host: "hirahmat.dev", cookie: "hirahmat_locale=id" },
      }),
    );
    assert.equal(apexSitemap.status, 200);
    assert.equal(apexSitemap.headers.get("location"), null);
    assert.equal(apexSitemap.headers.get("x-middleware-rewrite"), null);
  });

  it("blocks telemetry and /api/collect on unknown *.hirahmat.dev", () => {
    assert.equal(isTelemetryHostAllowed("acak.hirahmat.dev"), false);
    assert.equal(isTelemetryHostAllowed("foo.bar.hirahmat.dev"), false);
    assert.equal(isTelemetryHostAllowed("brain.hirahmat.dev"), false);
    assert.equal(isTelemetryHostAllowed("hirahmat.dev"), true);
    assert.equal(isTelemetryHostAllowed("www.hirahmat.dev"), true);

    const allowed = getAllowedCollectHosts({
      NODE_ENV: "production",
      ANALYTICS_ALLOWED_HOSTS: "acak.hirahmat.dev,ngopi.hirahmat.dev",
    });
    assert.equal(allowed.has("acak.hirahmat.dev"), false);
    assert.equal(allowed.has("ngopi.hirahmat.dev"), false);

    const collectCheck = verifyCollectOrigin(
      new Headers({
        host: "acak.hirahmat.dev",
        origin: "https://acak.hirahmat.dev",
      }),
      prodEnv,
    );
    assert.equal(collectCheck.ok, false);
  });

  it("maintains 100% response, header, and robots.txt parity between unknown *.hirahmat.dev and locked ngopi.hirahmat.dev", () => {
    const prevSecret = process.env.NGOPI_GATE_SECRET;
    process.env.NGOPI_GATE_SECRET =
      "test-ngopi-secret-key-for-unit-tests-0123456789";
    try {
      const probePaths = [
        "/",
        `/${SAMPLE_SLUG_A}`,
        "/subhalaman-acak",
        "/enter",
        "/enter?t=forged-token",
        "/api/collect",
        "/api/ngopi/unlock",
        "/api/studio/session",
        "/images/ngopi/ilustrasi-cowok-ngopi.png",
        `/ngopi/media/${SAMPLE_HERO}`,
        `/ngopi/media/${SAMPLE_PHOTO}`,
        "/sitemap.xml",
      ];

      const parityHeaders = [
        "x-robots-tag",
        "cache-control",
        "x-frame-options",
        "referrer-policy",
        "x-content-type-options",
        "content-security-policy",
      ];

      for (const probePath of probePaths) {
        const ngopiRes = proxy(
          new NextRequest(`https://ngopi.hirahmat.dev${probePath}`, {
            headers: { host: "ngopi.hirahmat.dev" },
          }),
        );
        const unknownRes = proxy(
          new NextRequest(`https://acak.hirahmat.dev${probePath}`, {
            headers: { host: "acak.hirahmat.dev" },
          }),
        );

        assert.equal(
          unknownRes.status,
          ngopiRes.status,
          `Status mismatch on ${probePath}`,
        );
        assert.equal(
          new URL(unknownRes.headers.get("x-middleware-rewrite") || "").pathname,
          NGOPI_PUBLIC_NOT_FOUND_PATH,
          `Unknown subdomain did not rewrite to custom 404 on ${probePath}`,
        );
        assert.equal(
          new URL(ngopiRes.headers.get("x-middleware-rewrite") || "").pathname,
          NGOPI_PUBLIC_NOT_FOUND_PATH,
          `Locked ngopi did not rewrite to custom 404 on ${probePath}`,
        );

        for (const h of parityHeaders) {
          assert.equal(
            unknownRes.headers.get(h),
            ngopiRes.headers.get(h),
            `Header "${h}" mismatch on ${probePath}`,
          );
        }
      }

      assert.deepEqual(
        buildRobotsForHost("acak.hirahmat.dev"),
        buildRobotsForHost("ngopi.hirahmat.dev"),
      );
      assert.deepEqual(buildRobotsForHost("acak.hirahmat.dev"), {
        rules: {
          userAgent: "*",
          disallow: "/",
        },
      });
    } finally {
      if (prevSecret === undefined) delete process.env.NGOPI_GATE_SECRET;
      else process.env.NGOPI_GATE_SECRET = prevSecret;
    }
  });

  it("preserves Host header in ngopi redirects so 127.0.0.1 / LAN / Tailscale cookies never mismatch", () => {
    assert.equal(
      buildNgopiRedirectUrl(
        "127.0.0.1:3159",
        null,
        "http://localhost:3159",
        "/ngopi",
      ).toString(),
      "http://127.0.0.1:3159/ngopi",
    );
    assert.equal(
      buildNgopiRedirectUrl(
        "mac-mini.tail123.ts.net:3457",
        "https",
        "http://localhost:3457",
        `/ngopi/${SAMPLE_SLUG_A}`,
      ).toString(),
      `https://mac-mini.tail123.ts.net:3457/ngopi/${SAMPLE_SLUG_A}`,
    );
    assert.equal(
      buildNgopiRedirectUrl(
        "ngopi.hirahmat.dev",
        "https",
        "http://localhost:3000",
        "/",
      ).toString(),
      "https://ngopi.hirahmat.dev/",
    );
  });

  it("points global 404 Back to Home to absolute BASE_URL while keeping (main)/(id) relative", () => {
    const rootDir = process.cwd();
    const globalNotFoundSrc = fs.readFileSync(
      path.join(rootDir, "app/global-not-found.tsx"),
      "utf8",
    );
    const notFoundViewSrc = fs.readFileSync(
      path.join(rootDir, "app/components/NotFoundView.tsx"),
      "utf8",
    );
    const mainNotFoundSrc = fs.readFileSync(
      path.join(rootDir, "app/(main)/not-found.tsx"),
      "utf8",
    );
    const idNotFoundSrc = fs.readFileSync(
      path.join(rootDir, "app/(id)/id/not-found.tsx"),
      "utf8",
    );

    assert.match(
      globalNotFoundSrc,
      /<NotFoundView\s+locale="en"\s+homeHref=\{BASE_URL\}\s*\/>/,
      "app/global-not-found.tsx must pass homeHref={BASE_URL} so wildcard/locked-ngopi 404s return to https://hirahmat.dev",
    );
    assert.match(
      notFoundViewSrc,
      /<a\s+href=\{href\}\s+className=\{ctaClassName\}>/,
      "NotFoundView must render an anchor tag for external absolute homeHref",
    );
    assert.doesNotMatch(
      mainNotFoundSrc,
      /homeHref/,
      "app/(main)/not-found.tsx should keep relative home link for apex and preview hosts",
    );
    assert.doesNotMatch(
      idNotFoundSrc,
      /homeHref/,
      "app/(id)/id/not-found.tsx should keep relative /id home link",
    );
  });
});
