import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import {
  getArticleRepoPath,
  parseArticleFilename,
  parseArticleMdx,
  serializeArticleMdx,
} from "../app/lib/content/frontmatter";
import { LocalMdxContentRepository } from "../app/lib/content/local-mdx-repository";
import {
  isSafeHref,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from "../app/lib/content/markdown";
import {
  decryptSessionToken,
  encryptSessionToken,
  generateOAuthState,
  getStudioAuthConfig,
  isAllowlistedGithubUser,
  verifyOAuthState,
} from "../app/lib/studio/auth";
import {
  getStudioGithubToken,
  isStudioBackendConfigured,
  STUDIO_OAUTH_SCOPE,
} from "../app/lib/studio/config";
import {
  isStudioSnapshotDirty,
  serializeStudioSnapshot,
} from "../app/lib/studio/dirty";
import {
  computeDeployStatus,
  CONFLICT_MESSAGE,
  readRepoTextFile,
  mapGithubWriteFailure,
  pickRunAfterDispatch,
  StudioHttpError,
  writeRepoFile,
} from "../app/lib/studio/github";
import {
  isSafeArticleCover,
  toStudioPreviewSrc,
} from "../app/lib/studio/preview";
import {
  getStudioSecurityHeaders,
  isStudioAccessAllowedHost,
  isStudioHostname,
  verifyStudioOrigin,
} from "../app/lib/studio/security";
import {
  isUploadTooLarge,
  MAX_IMAGE_BYTES,
  MAX_UPLOAD_REQUEST_BYTES,
  resolveArticleStatus,
  sanitizeImageFilename,
  validateArticleSaveInput,
  validateArticleSlug,
  validateImageUpload,
  validateLocalizedArticleSaveInput,
  validateProjectsPayload,
  validateResumePayload,
  validateSafeRepoPath,
  validateStudioMediaPath,
} from "../app/lib/studio/validation";

const EXPECTED_SLUGS = [
  "migrasi-notion-ke-cms-sendiri-era-ai",
  "uji-vercel-ui-sdk-agent-bridge-webmcp",
  "trunk-based-development-solo-dev",
  "murajaah-at-taisir-ketika-nextjs-bertemu-mushaf",
  "nextjs-v16-sudah-rilis-gan",
  "mengenal-git-dan-github",
  "behind-the-scene-hirahmat-dev",
  "aplikasi-dashboard-operasional-kulina",
];

describe("ContentRepository & published MDX articles", () => {
  const repo = new LocalMdxContentRepository();

  it("lists all published articles in both EN and ID with valid metadata and existing covers", async () => {
    for (const locale of ["en", "id"] as const) {
      const articles = await repo.listArticles({ locale });
      assert.ok(
        articles.length >= EXPECTED_SLUGS.length,
        `Expected at least ${EXPECTED_SLUGS.length} articles for ${locale}, got ${articles.length}`,
      );

      const slugs = new Set(articles.map((a) => a.slug));
      for (const expectedSlug of EXPECTED_SLUGS) {
        assert.ok(slugs.has(expectedSlug), `Missing expected article ${expectedSlug} (${locale})`);
      }

      for (const art of articles) {
        assert.ok(art.title.length > 0, `Missing title for ${art.slug} (${locale})`);
        assert.ok(art.desc.length > 0, `Missing desc for ${art.slug} (${locale})`);
        assert.ok(
          art.cover.startsWith("/images/") || art.cover.startsWith("/content/"),
          `Unexpected cover for ${art.slug}`,
        );
        assert.ok(
          fs.existsSync(path.join(process.cwd(), "public", art.cover)),
          `Cover file missing on disk: ${art.cover}`,
        );
        assert.equal(art.status, "published");
        assert.equal(art.contentLocale, locale);
        assert.deepEqual(art.availableLocales, ["en", "id"]);
        assert.ok(
          art.category === "Blog" || art.category === "Jurnal Proyek",
          `Invalid category for ${art.slug}`,
        );
      }
    }
  });

  it("parses all published articles in both EN and ID with TOC, rich blocks, and verified local images", async () => {
    for (const locale of ["en", "id"] as const) {
      const published = await repo.listArticles({ locale });
      for (const { slug } of published) {
        const article = await repo.getArticleBySlug(slug, { locale });
        assert.ok(article, `Failed to load ${slug} (${locale})`);
        assert.equal(article.contentLocale, locale);
        assert.ok(article.body.length > 100, `Body too short for ${slug} (${locale})`);
        assert.ok(article.toc.length > 0, `Expected non-empty TOC for ${slug} (${locale})`);

        const blocks = parseMarkdownBlocks(article.body);
        assert.ok(blocks.length > 0);

        for (const block of blocks) {
          if (block.type === "local_image" && block.src.startsWith("/")) {
            assert.ok(
              fs.existsSync(path.join(process.cwd(), "public", block.src)),
              `Referenced image missing: ${block.src} in ${slug} (${locale})`,
            );
          }
        }
      }
    }

    // Spot check specific rich features from real articles in both locales
    for (const locale of ["en", "id"] as const) {
      const gitArticle = await repo.getArticleBySlug("mengenal-git-dan-github", { locale });
      assert.ok(gitArticle);
      const gitBlocks = parseMarkdownBlocks(gitArticle.body);
      assert.equal(
        gitBlocks.filter((b) => b.type === "callout").length,
        2,
        `Expected 2 callouts in mengenal-git-dan-github (${locale})`,
      );
      assert.equal(
        gitBlocks.filter((b) => b.type === "code").length,
        2,
        `Expected 2 code blocks in mengenal-git-dan-github (${locale})`,
      );
    }

    const btsArticle = await repo.getArticleBySlug(
      "behind-the-scene-hirahmat-dev",
      { locale: "id" },
    );
    assert.ok(btsArticle);
    const inlineWithParens = parseInlineMarkdown(
      "Kalian bisa cek [**kode saya**](https://github.com/HiRahmatDev/hirahmat.dev/blob/main/app/(main)/components/NotionRenderer/index.tsx) dalam merender.",
    );
    const linkNode = inlineWithParens.find((n) => n.type === "link");
    assert.ok(linkNode && linkNode.type === "link");
    assert.equal(
      linkNode.href,
      "https://github.com/HiRahmatDev/hirahmat.dev/blob/main/app/(main)/components/NotionRenderer/index.tsx",
    );

    const next16Id = await repo.getArticleBySlug("nextjs-v16-sudah-rilis-gan", { locale: "id" });
    assert.ok(next16Id);
    assert.equal(next16Id.toc[0]?.title, "Ringkasan Pembaruan Next.js v16");
    assert.equal(next16Id.toc[0]?.children.length, 2);

    const next16En = await repo.getArticleBySlug("nextjs-v16-sudah-rilis-gan", { locale: "en" });
    assert.ok(next16En);
    assert.equal(next16En.toc[0]?.title, "Next.js v16 Release Summary");
    assert.equal(next16En.toc[0]?.children.length, 2);
  });

  it("round-trips frontmatter serialization cleanly and blocks unsafe links", () => {
    const sample = {
      slug: "test-post",
      title: 'Quote "Title" & `code`',
      desc: "Description: with colon",
      cover: "/content/test.png",
      coverAlt: "Alt text",
      category: "Blog" as const,
      status: "draft" as const,
      publishedOn: "2026-12-05",
      updatedOn: "2026-12-05T10:00:00.000Z",
    };
    const serialized = serializeArticleMdx(sample, "# Heading\n\nBody text.");
    const parsed = parseArticleMdx(serialized);
    assert.deepEqual(parsed.frontmatter, sample);
    assert.equal(parsed.body.trim(), "# Heading\n\nBody text.");

    assert.equal(isSafeHref("javascript:alert(1)"), false);
    assert.equal(isSafeHref("data:text/html,<script>"), false);
    assert.equal(isSafeHref("https://hirahmat.dev"), true);
    assert.equal(isSafeHref("/articles"), true);
  });

  it("keeps archived Mimo article as draft and Kulina Ops updated to November 2020 maintenance status", async () => {
    for (const locale of ["en", "id"] as const) {
      const published = await repo.listArticles({ locale, includeDrafts: false });
      assert.equal(
        published.some((a) => a.slug === "aplikasi-dashboard-rekruter-ai"),
        false,
        `Mimo article should not appear in public ${locale} list`,
      );
      assert.equal(
        await repo.getArticleBySlug("aplikasi-dashboard-rekruter-ai", {
          locale,
          includeDrafts: false,
        }),
        null,
      );

      const mimoDraft = await repo.getArticleBySlug(
        "aplikasi-dashboard-rekruter-ai",
        { locale, includeDrafts: true },
      );
      assert.ok(mimoDraft);
      assert.equal(mimoDraft.status, "draft");

      const kulina = await repo.getArticleBySlug(
        "aplikasi-dashboard-operasional-kulina",
        { locale, includeDrafts: false },
      );
      assert.ok(kulina);
      assert.match(kulina.body, /November 2020/);
      assert.match(kulina.body, /maintenance/i);
    }
  });

  it("loads valid curated projects.json (4 projects, maintenance status) and resume.json", async () => {
    const projects = await repo.listProjects();
    assert.equal(projects.length, 4);
    assert.deepEqual(
      projects.map((p) => p.id),
      [
        "hirahmat-dev-studio-brain-mcp",
        "ai-game-localization-pipeline",
        "murajaah-at-taisir",
        "kulina-ops-dashboard",
      ],
    );
    assert.equal(projects.filter((p) => p.kind === "personal").length, 3);
    assert.equal(projects.filter((p) => p.kind === "work").length, 1);
    assert.equal(projects.every((p) => p.featured), true);
    for (const project of projects) {
      assert.ok(project.cover, `Missing cover for ${project.id}`);
      assert.ok(
        fs.existsSync(path.join(process.cwd(), "public", project.cover)),
        `Project cover missing on disk: ${project.cover}`,
      );
    }

    const kulina = projects.find((p) => p.id === "kulina-ops-dashboard");
    assert.equal(kulina?.status, "maintenance");
    assert.equal(kulina?.year, "2020–2026");

    assert.equal(validateProjectsPayload(projects).ok, true);
    assert.equal(
      validateProjectsPayload([
        { ...projects[0], status: "invalid-status" },
      ]).ok,
      false,
    );
    assert.equal(
      validateProjectsPayload([
        { ...projects[0], cover: "https://example.com/remote-cover.png" },
      ]).ok,
      false,
    );
    assert.equal(
      validateProjectsPayload([
        { ...projects[0], cover: "/images/../secret.png" },
      ]).ok,
      false,
    );
    assert.equal(
      validateProjectsPayload([
        { ...projects[0], cover: "" },
        { ...projects[0], cover: undefined },
        { ...projects[0], cover: "/content/valid-cover.webp" },
      ]).ok,
      true,
    );
    assert.equal(
      validateProjectsPayload([
        { ...projects[0], featured: "yes" },
      ]).ok,
      false,
    );
    assert.equal(
      validateProjectsPayload([
        { ...projects[0], year: 2026 },
      ]).ok,
      false,
    );

    const resume = await repo.getResume();
    assert.equal(resume.name, "Rahmat Hidayatullah");
    assert.equal(validateResumePayload(resume).ok, true);
  });
});

describe("Slug, path traversal, and image upload validation", () => {
  const repo = new LocalMdxContentRepository();

  it("rejects malicious slugs and path traversal attempts", async () => {
    const badSlugs = [
      "",
      "../projects",
      "..%2fsecret",
      "foo/bar",
      "foo\\bar",
      "Upper-Case",
      "space slug",
      "a\0b",
      "-leading",
      "trailing-",
      "double--dash",
    ];
    for (const slug of badSlugs) {
      assert.equal(
        validateArticleSlug(slug).ok,
        false,
        `Should reject slug: ${slug}`,
      );
      assert.equal(await repo.getArticleBySlug(slug), null);
    }

    assert.equal(validateArticleSlug("valid-slug-123").ok, true);
    assert.equal(
      validateSafeRepoPath("content/articles/../../.env", "content/articles/").ok,
      false,
    );
    assert.equal(
      validateSafeRepoPath("/etc/passwd", "content/articles/").ok,
      false,
    );
    assert.equal(
      validateSafeRepoPath("content/articles/hello.mdx", "content/articles/").ok,
      true,
    );
  });

  it("validates image uploads via magic bytes and rejects spoofed/oversized files", () => {
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    const jpgBytes = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const gifBytes = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0,
    ]);
    const fakeSvgAsPng = new TextEncoder().encode("<svg onload=alert(1)></svg>");

    assert.equal(validateImageUpload(pngBytes, "image/png").ok, true);
    assert.equal(validateImageUpload(jpgBytes, "image/jpeg").ok, true);
    assert.equal(validateImageUpload(webpBytes, "image/webp").ok, true);
    assert.equal(validateImageUpload(gifBytes, "image/gif").ok, true);

    assert.equal(validateImageUpload(fakeSvgAsPng, "image/png").ok, false);
    assert.equal(validateImageUpload(pngBytes, "image/jpeg").ok, false);
    assert.equal(validateImageUpload(new Uint8Array(0), "image/png").ok, false);
    assert.equal(
      validateImageUpload(new Uint8Array(MAX_IMAGE_BYTES + 1), "image/png").ok,
      false,
    );

    assert.equal(
      sanitizeImageFilename("../../My Photo!!.PNG", "image/png", "abcd1234"),
      "my-photo-abcd1234.png",
    );
  });
});

describe("Studio AES-256-GCM session & single-account allowlist", () => {
  const validEnv = {
    STUDIO_SESSION_SECRET: "a".repeat(64),
    STUDIO_ALLOWED_GITHUB_ID: "55150659",
    STUDIO_ALLOWED_GITHUB_LOGIN: "HiRahmatDev",
  };

  it("fails closed when required auth env vars are missing or weak", () => {
    assert.equal(getStudioAuthConfig({}), null);
    assert.equal(
      getStudioAuthConfig({
        STUDIO_SESSION_SECRET: "too-short",
        STUDIO_ALLOWED_GITHUB_ID: "55150659",
      }),
      null,
    );
    assert.equal(
      getStudioAuthConfig({
        STUDIO_SESSION_SECRET: "a".repeat(64),
        STUDIO_ALLOWED_GITHUB_ID: "not-a-number",
      }),
      null,
    );
  });

  it("enforces BOTH numeric githubId AND login on allowlist", () => {
    const cfg = getStudioAuthConfig(validEnv);
    assert.ok(cfg);

    assert.equal(
      isAllowlistedGithubUser({ id: 55150659, login: "hirahmatdev" }, cfg),
      true,
    );
    assert.equal(
      isAllowlistedGithubUser({ id: 99999999, login: "HiRahmatDev" }, cfg),
      false,
    );
    assert.equal(
      isAllowlistedGithubUser({ id: 55150659, login: "someoneelse" }, cfg),
      false,
    );
    assert.equal(
      isAllowlistedGithubUser({ id: 55150659, login: "HiRahmatDev" }, null),
      false,
    );
  });

  it("encrypts/decrypts AES-256-GCM session and rejects tampered or expired tokens", () => {
    const cfg = getStudioAuthConfig(validEnv);
    assert.ok(cfg);

    const now = 1_700_000_000_000;
    const token = encryptSessionToken(
      {
        githubId: 55150659,
        login: "HiRahmatDev",
        iat: now,
        exp: now + 60_000,
      },
      cfg.sessionSecret,
    );

    const decoded = decryptSessionToken(token, cfg, now + 1_000);
    assert.ok(decoded);
    assert.equal(decoded.githubId, 55150659);
    assert.equal(decoded.login, "HiRahmatDev");
    assert.equal("accessToken" in decoded, false);

    // Expired
    assert.equal(decryptSessionToken(token, cfg, now + 120_000), null);

    // Tampered payload
    const parts = token.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
    assert.equal(decryptSessionToken(parts.join("."), cfg, now + 1_000), null);

    // Wrong allowlisted user inside valid ciphertext
    const intruderToken = encryptSessionToken(
      {
        githubId: 12345,
        login: "intruder",
        iat: now,
        exp: now + 60_000,
      },
      cfg.sessionSecret,
    );
    assert.equal(decryptSessionToken(intruderToken, cfg, now + 1_000), null);
  });

  it("verifies OAuth state in constant time", () => {
    const state = generateOAuthState();
    assert.equal(verifyOAuthState(state, state), true);
    assert.equal(verifyOAuthState(state, "0".repeat(state.length)), false);
    assert.equal(verifyOAuthState(state, ""), false);
    assert.equal(verifyOAuthState("short", "short"), false);
  });
});

describe("CSRF origin & hostname routing guards", () => {
  const prodEnv = { NODE_ENV: "production" };
  const devEnv = { NODE_ENV: "development" };

  it("recognizes studio hostnames and blocks public hostnames", () => {
    assert.equal(isStudioHostname("studio.hirahmat.dev"), true);
    assert.equal(isStudioHostname("studio.localhost:3000"), true);
    assert.equal(isStudioHostname("hirahmat.dev"), false);
    assert.equal(isStudioHostname("www.hirahmat.dev"), false);

    assert.equal(isStudioAccessAllowedHost("hirahmat.dev", prodEnv), false);
    assert.equal(isStudioAccessAllowedHost("localhost:3000", prodEnv), false);
    assert.equal(isStudioAccessAllowedHost("localhost:3000", devEnv), true);
    assert.equal(
      isStudioAccessAllowedHost("studio.hirahmat.dev", prodEnv),
      true,
    );
  });

  it("accepts matching studio Origin and rejects foreign/missing origins", () => {
    const makeHeaders = (map: Record<string, string>) => ({
      get: (k: string) => map[k.toLowerCase()] ?? null,
    });

    assert.equal(
      verifyStudioOrigin(
        makeHeaders({
          host: "studio.hirahmat.dev",
          origin: "https://studio.hirahmat.dev",
        }),
        prodEnv,
      ).ok,
      true,
    );

    // Foreign origin rejected
    assert.equal(
      verifyStudioOrigin(
        makeHeaders({
          host: "studio.hirahmat.dev",
          origin: "https://evil.example",
        }),
        prodEnv,
      ).ok,
      false,
    );

    // Missing origin rejected
    assert.equal(
      verifyStudioOrigin(
        makeHeaders({ host: "studio.hirahmat.dev" }),
        prodEnv,
      ).ok,
      false,
    );

    // HTTP origin rejected on production domain
    assert.equal(
      verifyStudioOrigin(
        makeHeaders({
          host: "studio.hirahmat.dev",
          origin: "http://studio.hirahmat.dev",
        }),
        prodEnv,
      ).ok,
      false,
    );

    // Public domain rejected even with matching origin
    assert.equal(
      verifyStudioOrigin(
        makeHeaders({
          host: "hirahmat.dev",
          origin: "https://hirahmat.dev",
        }),
        prodEnv,
      ).ok,
      false,
    );

    // Local dev allowed with matching localhost origin
    assert.equal(
      verifyStudioOrigin(
        makeHeaders({
          host: "localhost:3000",
          origin: "http://localhost:3000",
        }),
        devEnv,
      ).ok,
      true,
    );
  });
});

const ARTICLE_INPUT = {
  title: "Judul",
  desc: "Deskripsi",
  cover: "",
  coverAlt: "",
  category: "Blog",
  body: "Isi",
  publishedOn: "",
};

describe("H1: save never unpublishes; unpublish is explicit", () => {
  const published = { status: "published" as const, publishedOn: "2026-01-05" };

  it("keeps status and publishedOn when saving a published article", () => {
    const res = validateArticleSaveInput(
      "a-b",
      { ...ARTICLE_INPUT, publishedOn: "2030-01-01", action: "save" },
      published,
    );
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.data.frontmatter.status, "published");
    assert.equal(res.data.frontmatter.publishedOn, "2026-01-05");
  });

  it("legacy 'draft' action also never downgrades a published article", () => {
    const res = validateArticleSaveInput(
      "a-b",
      { ...ARTICLE_INPUT, action: "draft" },
      published,
    );
    assert.equal(res.ok && res.data.frontmatter.status, "published");
  });

  it("new articles default to draft on save", () => {
    const res = validateArticleSaveInput("a-b", {
      ...ARTICLE_INPUT,
      create: true,
      action: "save",
    });
    assert.equal(res.ok && res.data.frontmatter.status, "draft");
    assert.equal(res.ok && res.data.create, true);
  });

  it("unpublish moves a published article to draft and keeps its date", () => {
    const res = resolveArticleStatus("unpublish", published, "", "2026-12-05");
    assert.deepEqual(res, { status: "draft", publishedOn: "2026-01-05" });
    const bad = validateArticleSaveInput("a-b", {
      ...ARTICLE_INPUT,
      create: true,
      action: "unpublish",
    });
    assert.equal(bad.ok, false);
  });

  it("publish sets published with a date", () => {
    const res = resolveArticleStatus("publish", undefined, "", "2026-12-05");
    assert.deepEqual(res, { status: "published", publishedOn: "2026-12-05" });
  });

  it("validates bilingual EN/ID article saves and parses localized filenames", () => {
    assert.deepEqual(parseArticleFilename("hello-world.mdx"), {
      slug: "hello-world",
      locale: "id",
    });
    assert.deepEqual(parseArticleFilename("hello-world.en.mdx"), {
      slug: "hello-world",
      locale: "en",
    });
    assert.equal(parseArticleFilename("hello-world.fr.mdx"), null);
    assert.equal(getArticleRepoPath("hello-world", "en"), "content/articles/hello-world.en.mdx");
    assert.equal(getArticleRepoPath("hello-world", "id"), "content/articles/hello-world.mdx");

    // Creating with EN only skips empty ID cleanly
    const enOnly = validateLocalizedArticleSaveInput(
      "bilingual-smoke",
      {
        category: "Blog",
        cover: "",
        publishedOn: "2026-12-19",
        action: "save",
        create: true,
        locales: {
          en: { title: "English Title", desc: "EN desc", coverAlt: "", body: "EN body" },
          id: { title: "", desc: "", coverAlt: "", body: "" },
        },
      },
      {},
    );
    assert.equal(enOnly.ok, true);
    if (enOnly.ok) {
      assert.equal(enOnly.data.locales.length, 1);
      assert.equal(enOnly.data.locales[0]?.locale, "en");
      assert.equal(enOnly.data.locales[0]?.create, true);
    }

    // Creating with both EN and ID writes both with shared status/category
    const both = validateLocalizedArticleSaveInput(
      "bilingual-smoke",
      {
        category: "Jurnal Proyek",
        cover: "/images/mimo.jpg",
        publishedOn: "2026-12-19",
        action: "publish",
        create: true,
        locales: {
          en: { title: "English Title", desc: "EN desc", coverAlt: "EN alt", body: "EN body" },
          id: { title: "Judul Indonesia", desc: "ID desc", coverAlt: "ID alt", body: "ID body" },
        },
      },
      {},
    );
    assert.equal(both.ok, true);
    if (both.ok) {
      assert.equal(both.data.locales.length, 2);
      assert.equal(both.data.locales[0]?.frontmatter.status, "published");
      assert.equal(both.data.locales[1]?.frontmatter.status, "published");
      assert.equal(both.data.locales[0]?.frontmatter.category, "Jurnal Proyek");
      assert.equal(both.data.locales[1]?.frontmatter.category, "Jurnal Proyek");
    }

    // Body without title in a locale is rejected
    const missingTitle = validateLocalizedArticleSaveInput(
      "bilingual-smoke",
      {
        category: "Blog",
        cover: "",
        publishedOn: "",
        action: "save",
        create: true,
        locales: {
          en: { title: "English Title", desc: "", coverAlt: "", body: "EN body" },
          id: { title: "", desc: "", coverAlt: "", body: "Isi tanpa judul" },
        },
      },
      {},
    );
    assert.equal(missingTitle.ok, false);
  });
});

describe("H2/M2: create never overwrites; updates require sha; conflicts are 409", () => {
  it("rejects an update without sha with 400 before touching GitHub", async () => {
    await assert.rejects(
      writeRepoFile({
        repoPath: "content/articles/x.mdx",
        allowedPrefix: "content/articles/",
        contentBuffer: Buffer.from("x"),
        message: "m",
        create: false,
      }),
      (err: unknown) => err instanceof StudioHttpError && err.status === 400,
    );
  });

  it("maps create 422 to 409 slug-exists and update 409/422 to 409 conflict", () => {
    const created = mapGithubWriteFailure(422, "exists", {
      create: true,
      existsMessage: "An article with this slug already exists.",
    });
    assert.ok(created instanceof StudioHttpError);
    assert.equal((created as StudioHttpError).status, 409);
    assert.equal(created.message, "An article with this slug already exists.");

    for (const status of [409, 422]) {
      const err = mapGithubWriteFailure(status, "sha mismatch", { create: false });
      assert.ok(err instanceof StudioHttpError);
      assert.equal((err as StudioHttpError).status, 409);
      assert.equal(err.message, CONFLICT_MESSAGE);
    }

    const other = mapGithubWriteFailure(500, "boom", { create: false });
    assert.ok(!(other instanceof StudioHttpError));
  });
});

describe("L4: only runs created after the dispatch are linked", () => {
  it("ignores stale runs", () => {
    const now = Date.parse("2026-12-05T10:00:00Z");
    const runs = [
      { html_url: "stale", created_at: "2026-12-05T09:00:00Z" },
      { html_url: "fresh", created_at: "2026-12-05T10:00:01Z" },
    ];
    assert.equal(pickRunAfterDispatch(runs, now), "fresh");
    assert.equal(pickRunAfterDispatch([runs[0]], now), null);
  });
});

describe("M3: article cover is local-only", () => {
  it("allows empty and /images|/content paths, rejects external and tricky paths", () => {
    assert.equal(isSafeArticleCover(""), true);
    assert.equal(isSafeArticleCover("/images/a.png"), true);
    assert.equal(isSafeArticleCover("/content/a-1.webp"), true);
    for (const bad of [
      "https://example.com/a.png",
      "//evil.com/a.png",
      "/\\evil.com/a.png",
      "/other/a.png",
      "/images/../secret.png",
      "/images/a.png?x=1",
    ]) {
      assert.equal(isSafeArticleCover(bad), false, bad);
    }
    const res = validateArticleSaveInput("a-b", {
      ...ARTICLE_INPUT,
      cover: "https://example.com/a.png",
      create: true,
    });
    assert.equal(res.ok, false);
  });
});

describe("L1/L6: host trust, studio.localhost and security headers", () => {
  it("allows studio.localhost only outside production", () => {
    assert.equal(isStudioHostname("studio.localhost", { NODE_ENV: "production" }), false);
    assert.equal(isStudioHostname("studio.localhost", { NODE_ENV: "development" }), true);
    assert.equal(isStudioHostname("studio.hirahmat.dev", { NODE_ENV: "production" }), true);
  });

  it("ignores spoofed x-forwarded-host in the CSRF check", () => {
    const headers = {
      get: (k: string) =>
        ({
          host: "hirahmat.dev",
          "x-forwarded-host": "studio.hirahmat.dev",
          origin: "https://studio.hirahmat.dev",
        })[k.toLowerCase()] ?? null,
    };
    assert.equal(verifyStudioOrigin(headers, { NODE_ENV: "production" }).ok, false);
  });

  it("adds nosniff, frame-ancestors and production-only HSTS", () => {
    const dev = getStudioSecurityHeaders({ NODE_ENV: "development" });
    assert.equal(dev["X-Content-Type-Options"], "nosniff");
    assert.equal(dev["Content-Security-Policy"], "frame-ancestors 'none'");
    assert.equal(dev["Strict-Transport-Security"], undefined);
    const prod = getStudioSecurityHeaders({ NODE_ENV: "production" });
    assert.match(prod["Strict-Transport-Security"], /max-age=63072000/);
  });
});

describe("L2/L8: upload size guard and media preview path", () => {
  it("rejects oversized Content-Length early", () => {
    assert.equal(isUploadTooLarge(null), false);
    assert.equal(isUploadTooLarge(String(MAX_UPLOAD_REQUEST_BYTES)), false);
    assert.equal(isUploadTooLarge(String(MAX_UPLOAD_REQUEST_BYTES + 1)), true);
  });

  it("only accepts safe /content and /images image paths for the raw preview route", () => {
    const okContent = validateStudioMediaPath("/content/cover-ab12.png");
    assert.equal(okContent.ok && okContent.repoPath, "public/content/cover-ab12.png");
    assert.equal(okContent.ok && okContent.allowedPrefix, "public/content/");

    const okImages = validateStudioMediaPath("/images/diagram-1.webp");
    assert.equal(okImages.ok && okImages.repoPath, "public/images/diagram-1.webp");
    assert.equal(okImages.ok && okImages.allowedPrefix, "public/images/");

    for (const bad of [
      "/content/../.env",
      "/content/a/b.png",
      "/images/../.env",
      "/images/a/b.png",
      "/svgs/logo.svg",
      "/content/a.svg",
      "/images/a.svg",
      "content/a.png",
      null,
    ]) {
      assert.equal(validateStudioMediaPath(bad).ok, false, String(bad));
    }
    assert.equal(
      toStudioPreviewSrc("/content/a.png"),
      "/api/studio/media/raw?path=%2Fcontent%2Fa.png",
    );
    assert.equal(
      toStudioPreviewSrc("/images/a.webp"),
      "/api/studio/media/raw?path=%2Fimages%2Fa.webp",
    );
    assert.equal(toStudioPreviewSrc("/svgs/logo.svg"), "/svgs/logo.svg");
  });
});

describe("L5/L7: protocol-relative hrefs and nested resume validation", () => {
  it("rejects //host and /\\host hrefs", () => {
    assert.equal(isSafeHref("//evil.com"), false);
    assert.equal(isSafeHref("/\\evil.com"), false);
    assert.equal(isSafeHref("/articles/x"), true);
    assert.equal(isSafeHref("#top"), true);
  });

  it("rejects malformed nested resume items", () => {
    const resume = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "content/resume.json"), "utf8"),
    );
    assert.equal(validateResumePayload(resume).ok, true);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cases: Record<string, (r: any) => void> = {
      experience: (r) => (r.experience[0].highlights.en = [1]),
      education: (r) => (r.education[0] = "nope"),
      capabilities: (r) => (r.capabilities[0].items = "x"),
      selectedSystems: (r) => delete r.selectedSystems[0].scope,
    };
    for (const [name, mutate] of Object.entries(cases)) {
      const copy = JSON.parse(JSON.stringify(resume));
      mutate(copy);
      assert.equal(validateResumePayload(copy).ok, false, name);
    }
  });
});

describe("H3: identity-only OAuth + server-side STUDIO_GITHUB_TOKEN", () => {
  const cfg = getStudioAuthConfig({
    STUDIO_SESSION_SECRET: "x".repeat(40),
    STUDIO_ALLOWED_GITHUB_ID: "55150659",
    STUDIO_ALLOWED_GITHUB_LOGIN: "HiRahmatDev",
  });

  it("requests read:user only, never a repo scope", () => {
    assert.equal(STUDIO_OAUTH_SCOPE, "read:user");
    const login = fs.readFileSync(
      path.join(process.cwd(), "app/api/studio/auth/login/route.ts"),
      "utf8",
    );
    assert.match(login, /STUDIO_OAUTH_SCOPE/);
    assert.doesNotMatch(login, /public_repo|"repo"|OAUTH_SCOPE\?\.trim/);
  });

  it("keeps accessToken out of the session payload, even for legacy cookies", () => {
    assert.ok(cfg);
    const now = 1_700_000_000_000;
    const legacy = encryptSessionToken(
      {
        githubId: 55150659,
        login: "HiRahmatDev",
        iat: now,
        exp: now + 60_000,
        accessToken: "gho_leak",
      } as never,
      cfg.sessionSecret,
    );
    const decoded = decryptSessionToken(legacy, cfg, now + 1);
    assert.ok(decoded);
    assert.deepEqual(Object.keys(decoded).sort(), ["exp", "githubId", "iat", "login"]);
    assert.doesNotMatch(JSON.stringify(decoded), /gho_leak/);
  });

  it("fails closed in GitHub mode without STUDIO_GITHUB_TOKEN", async () => {
    assert.equal(isStudioBackendConfigured({ NODE_ENV: "production" }), false);
    assert.equal(isStudioBackendConfigured({ NODE_ENV: "production", STUDIO_GITHUB_TOKEN: "  " }), false);
    assert.equal(isStudioBackendConfigured({ NODE_ENV: "production", STUDIO_GITHUB_TOKEN: "pat" }), true);
    assert.equal(isStudioBackendConfigured({ NODE_ENV: "development", STUDIO_LOCAL_FS: "true" }), true);
    // local-fs flag is ignored in production
    assert.equal(isStudioBackendConfigured({ NODE_ENV: "production", STUDIO_LOCAL_FS: "true" }), false);

    const saved = process.env.STUDIO_GITHUB_TOKEN;
    delete process.env.STUDIO_GITHUB_TOKEN;
    try {
      await assert.rejects(
        readRepoTextFile("content/projects.json", "content/projects.json"),
        (err: unknown) => err instanceof StudioHttpError && err.status === 503,
      );
    } finally {
      if (saved !== undefined) process.env.STUDIO_GITHUB_TOKEN = saved;
    }
  });

  it("sends GitHub requests with STUDIO_GITHUB_TOKEN", async () => {
    const savedToken = process.env.STUDIO_GITHUB_TOKEN;
    const savedFetch = globalThis.fetch;
    process.env.STUDIO_GITHUB_TOKEN = "github_pat_test";
    assert.equal(getStudioGithubToken(), "github_pat_test");
    const seen: (string | null)[] = [];
    globalThis.fetch = (async (_url: unknown, init?: { headers?: Record<string, string> }) => {
      seen.push(init?.headers?.Authorization ?? null);
      return new Response("{}", { status: 404 });
    }) as typeof fetch;
    try {
      await readRepoTextFile("content/projects.json", "content/projects.json");
      assert.deepEqual(seen, ["Bearer github_pat_test"]);
    } finally {
      globalThis.fetch = savedFetch;
      if (savedToken === undefined) delete process.env.STUDIO_GITHUB_TOKEN;
      else process.env.STUDIO_GITHUB_TOKEN = savedToken;
    }
  });
});

describe("Studio v0.21.1: dirty snapshot helpers, minimalist login & public 404 rewrite", () => {
  it("normalizes snapshots deterministically regardless of key order, undefined fields, or CRLF", () => {
    const a = {
      title: "Hello",
      body: "line1\r\nline2",
      optional: undefined,
      nested: { b: 2, a: 1 },
    };
    const b = {
      nested: { a: 1, b: 2 },
      body: "line1\nline2",
      title: "Hello",
    };

    const snapA = serializeStudioSnapshot(a);
    const snapB = serializeStudioSnapshot(b);
    assert.equal(snapA, snapB);
    assert.equal(isStudioSnapshotDirty(snapA, b), false);
    assert.equal(isStudioSnapshotDirty(null, b), false);
    assert.equal(
      isStudioSnapshotDirty(snapA, { ...b, title: "Changed" }),
      true,
    );
    assert.equal(
      isStudioSnapshotDirty(snapA, { ...b, nested: { a: 1, b: 3 } }),
      true,
    );
  });

  it("keeps the Studio login page minimalist with zero internal oversharing", () => {
    const loginSource = fs.readFileSync(
      path.join(process.cwd(), "app/studio/login/page.tsx"),
      "utf8",
    );
    assert.match(loginSource, /Sign in with GitHub/);
    assert.doesNotMatch(
      loginSource,
      /HiRahmatDev|hirahmat\.dev|environment variables|Drafts commit to|HiRahmat Studio/i,
    );
  });

  it("rewrites public-host /studio page requests to render app/not-found.tsx while returning 404 for /api/studio/*", () => {
    const proxySource = fs.readFileSync(
      path.join(process.cwd(), "proxy.ts"),
      "utf8",
    );
    assert.match(proxySource, /STUDIO_PUBLIC_NOT_FOUND_PATH/);
    assert.match(proxySource, /NextResponse\.rewrite\(notFoundUrl\)/);
    assert.match(proxySource, /isStudioApiPath/);
  });

  it("computes Publish dirty state accurately from main HEAD vs deploy-production runs", () => {
    // 1. Synced after a v* tag release matching main HEAD
    const synced = computeDeployStatus("sha-release", [
      {
        head_sha: "sha-release",
        head_branch: "v0.21.1",
        status: "completed",
        conclusion: "success",
        html_url: "https://github.com/HiRahmatDev/hirahmat.dev/actions/runs/1",
      },
    ]);
    assert.equal(synced.hasUndeployedChanges, false);
    assert.equal(synced.deploying, false);
    assert.equal(synced.lastDeployedSha, "sha-release");

    // 2. Main has a newer Save Changes commit not yet deployed
    const ahead = computeDeployStatus("sha-new-save", [
      {
        head_sha: "sha-release",
        head_branch: "v0.21.1",
        status: "completed",
        conclusion: "success",
        html_url: "https://github.com/HiRahmatDev/hirahmat.dev/actions/runs/1",
      },
    ]);
    assert.equal(ahead.hasUndeployedChanges, true);
    assert.equal(ahead.deploying, false);

    // 3. Active deploy currently running for main HEAD
    const active = computeDeployStatus("sha-new-save", [
      {
        head_sha: "sha-new-save",
        head_branch: "main",
        status: "in_progress",
        conclusion: null,
        html_url: "https://github.com/HiRahmatDev/hirahmat.dev/actions/runs/2",
      },
      {
        head_sha: "sha-release",
        head_branch: "v0.21.1",
        status: "completed",
        conclusion: "success",
      },
    ]);
    assert.equal(active.deploying, true);
    assert.equal(active.hasUndeployedChanges, false);
    assert.equal(
      active.latestRunUrl,
      "https://github.com/HiRahmatDev/hirahmat.dev/actions/runs/2",
    );

    // 4. Failed latest deploy leaves main still undeployed
    const failed = computeDeployStatus("sha-new-save", [
      {
        head_sha: "sha-new-save",
        head_branch: "main",
        status: "completed",
        conclusion: "failure",
      },
      {
        head_sha: "sha-release",
        head_branch: "main",
        status: "completed",
        conclusion: "success",
      },
    ]);
    assert.equal(failed.hasUndeployedChanges, true);
    assert.equal(failed.lastDeployedSha, "sha-release");

    // 5. Fallback when GitHub status is unavailable never blocks Publish
    const fallback = computeDeployStatus(null, undefined);
    assert.equal(fallback.hasUndeployedChanges, true);
    assert.equal(fallback.source, "unknown");
  });
});
