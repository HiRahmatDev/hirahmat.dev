import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import {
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
  isStudioAccessAllowedHost,
  isStudioHostname,
  verifyStudioOrigin,
} from "../app/lib/studio/security";
import {
  MAX_IMAGE_BYTES,
  sanitizeImageFilename,
  validateArticleSlug,
  validateImageUpload,
  validateProjectsPayload,
  validateResumePayload,
  validateSafeRepoPath,
} from "../app/lib/studio/validation";

const EXPECTED_SLUGS = [
  "trunk-based-development-solo-dev",
  "murajaah-at-taisir-ketika-nextjs-bertemu-mushaf",
  "nextjs-v16-sudah-rilis-gan",
  "mengenal-git-dan-github",
  "behind-the-scene-hirahmat-dev",
  "aplikasi-dashboard-rekruter-ai",
  "aplikasi-dashboard-operasional-kulina",
];

describe("ContentRepository & 7 exported MDX articles", () => {
  const repo = new LocalMdxContentRepository();

  it("lists all 7 real published articles with valid metadata and existing covers", async () => {
    const articles = await repo.listArticles();
    assert.equal(articles.length, 7);

    const slugs = articles.map((a) => a.slug).sort();
    assert.deepEqual(slugs, [...EXPECTED_SLUGS].sort());

    for (const art of articles) {
      assert.ok(art.title.length > 0, `Missing title for ${art.slug}`);
      assert.ok(art.desc.length > 0, `Missing desc for ${art.slug}`);
      assert.ok(art.cover.startsWith("/images/"), `Unexpected cover for ${art.slug}`);
      assert.ok(
        fs.existsSync(path.join(process.cwd(), "public", art.cover)),
        `Cover file missing on disk: ${art.cover}`,
      );
      assert.equal(art.status, "published");
      assert.ok(
        art.category === "Blog" || art.category === "Jurnal Proyek",
        `Invalid category for ${art.slug}`,
      );
    }
  });

  it("parses all 7 articles with TOC, rich blocks, and verified local images", async () => {
    for (const slug of EXPECTED_SLUGS) {
      const article = await repo.getArticleBySlug(slug);
      assert.ok(article, `Failed to load ${slug}`);
      assert.ok(article.body.length > 100, `Body too short for ${slug}`);
      assert.ok(article.toc.length > 0, `Expected non-empty TOC for ${slug}`);

      const blocks = parseMarkdownBlocks(article.body);
      assert.ok(blocks.length > 0);

      for (const block of blocks) {
        if (block.type === "local_image" && block.src.startsWith("/")) {
          assert.ok(
            fs.existsSync(path.join(process.cwd(), "public", block.src)),
            `Referenced image missing: ${block.src} in ${slug}`,
          );
        }
      }
    }

    // Spot check specific rich features from real Notion articles
    const gitArticle = await repo.getArticleBySlug("mengenal-git-dan-github");
    assert.ok(gitArticle);
    const gitBlocks = parseMarkdownBlocks(gitArticle.body);
    assert.equal(
      gitBlocks.filter((b) => b.type === "callout").length,
      2,
      "Expected 2 callouts in mengenal-git-dan-github",
    );
    assert.equal(
      gitBlocks.filter((b) => b.type === "code").length,
      2,
      "Expected 2 code blocks in mengenal-git-dan-github",
    );

    const btsArticle = await repo.getArticleBySlug(
      "behind-the-scene-hirahmat-dev",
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

    const next16 = await repo.getArticleBySlug("nextjs-v16-sudah-rilis-gan");
    assert.ok(next16);
    assert.equal(next16.toc[0]?.title, "Ringkasan Pembaruan Next.js v16");
    assert.equal(next16.toc[0]?.children.length, 2);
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

  it("loads valid projects.json (9 projects) and resume.json", async () => {
    const projects = await repo.listProjects();
    assert.equal(projects.length, 9);
    assert.equal(projects.filter((p) => p.kind === "personal").length, 3);
    assert.equal(projects.filter((p) => p.kind === "work").length, 6);
    assert.equal(validateProjectsPayload(projects).ok, true);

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
        accessToken: "gho_secret_token_example",
        iat: now,
        exp: now + 60_000,
      },
      cfg.sessionSecret,
    );

    const decoded = decryptSessionToken(token, cfg, now + 1_000);
    assert.ok(decoded);
    assert.equal(decoded.githubId, 55150659);
    assert.equal(decoded.login, "HiRahmatDev");
    assert.equal(decoded.accessToken, "gho_secret_token_example");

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
        accessToken: "gho_intruder",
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
