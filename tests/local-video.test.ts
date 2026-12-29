import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";

import { GET as getMediaList } from "../app/api/studio/media/route";
import { GET as getRawMedia } from "../app/api/studio/media/raw/route";
import { proxy } from "../proxy";
import { collectArticleGalleryImages } from "../app/lib/article-gallery";
import { parseArticleMdx } from "../app/lib/content/frontmatter";
import {
  isSafeVideoSrc,
  parseLocalVideoLine,
  parseMarkdownBlocks,
} from "../app/lib/content/markdown";
import {
  encryptSessionToken,
  SESSION_COOKIE_NAME,
} from "../app/lib/studio/auth";
import { parseSingleByteRange } from "../app/lib/studio/http-range";
import {
  hasLossyRoundTrip,
  markdownToTiptapDoc,
  tiptapDocToMarkdown,
  type TiptapDoc,
} from "../app/lib/studio/mdx-tiptap";
import { toStudioPreviewSrc } from "../app/lib/studio/preview";
import {
  detectMediaMimeFromMagicBytes,
  validateImageUpload,
  validateStudioMediaPath,
} from "../app/lib/studio/validation";

describe("<LocalVideo /> markdown parsing & safety", () => {
  it("parses valid <LocalVideo /> tags in arbitrary attribute order and decodes entities", () => {
    const md = [
      '<LocalVideo alt="Flow &amp; &quot;Craft&quot;" maxWidth="640px" poster="/images/poster.webp" src="/images/demo.mp4" />',
      "",
      '<LocalVideo src="/content/clip-1.webm" alt="" />',
    ].join("\n");

    const blocks = parseMarkdownBlocks(md);
    assert.equal(blocks.length, 2);
    assert.deepStrictEqual(blocks[0], {
      type: "local_video",
      src: "/images/demo.mp4",
      poster: "/images/poster.webp",
      alt: 'Flow & "Craft"',
      maxWidth: "640px",
    });
    assert.deepStrictEqual(blocks[1], {
      type: "local_video",
      src: "/content/clip-1.webm",
      alt: "",
    });
  });

  it("rejects unsafe video sources, external URLs, traversals, and non-video extensions", () => {
    const unsafeSrcs = [
      "https://evil.com/a.mp4",
      "http://evil.com/a.mp4",
      "//evil.com/a.mp4",
      "/\\evil.com/a.mp4",
      "/images/../secret.mp4",
      "/images/sub/a.mp4",
      "/images/a.svg",
      "/images/a.png",
      "/images/a.mp4?token=1",
      "/images/a.mp4#t=1",
      "/ngopi/media/private.mp4",
      "javascript:alert(1)",
      "",
    ];

    for (const src of unsafeSrcs) {
      assert.equal(isSafeVideoSrc(src), false, `Expected reject for: ${src}`);
      const blocks = parseMarkdownBlocks(`<LocalVideo src="${src}" alt="test" />`);
      assert.equal(
        blocks.filter((b) => b.type === "local_video").length,
        0,
        `Unsafe <LocalVideo src="${src}"> must not produce a local_video block`,
      );
    }

    assert.equal(isSafeVideoSrc("/images/workflow-1.mp4"), true);
    assert.equal(isSafeVideoSrc("/content/demo_2.webm"), true);
  });

  it("rejects unsafe poster and invalid maxWidth attributes", () => {
    const badPoster = parseMarkdownBlocks(
      '<LocalVideo src="/images/demo.mp4" poster="javascript:alert(1)" alt="x" />',
    );
    assert.equal(badPoster.length, 0);

    const badWidth = parseMarkdownBlocks(
      '<LocalVideo src="/images/demo.mp4" alt="x" maxWidth="400px;background:red" />',
    );
    assert.equal(badWidth.length, 0);
  });

  it("handles pathological whitespace after <LocalVideo in linear time (< 20 ms, no ReDoS)", () => {
    const evilLine = "<LocalVideo" + " ".repeat(10_000) + "x";
    const start = performance.now();
    const res = parseLocalVideoLine(evilLine);
    const blocks = parseMarkdownBlocks(evilLine);
    const elapsedMs = performance.now() - start;

    assert.deepStrictEqual(res, { matched: false });
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].type, "paragraph");
    assert.ok(
      elapsedMs < 20,
      `Expected linear-time parsing (< 20 ms), took ${elapsedMs.toFixed(2)} ms`,
    );
  });

  it("keeps <LocalVideo /> outside ArticleGallery image lightbox collection", () => {
    const body = [
      '<LocalImage src="/images/a.webp" alt="Image A" />',
      "",
      '<LocalVideo src="/images/demo.mp4" poster="/images/a.webp" alt="Video" />',
      "",
      '<LocalImage src="/images/b.webp" alt="Image B" />',
    ].join("\n");

    const gallery = collectArticleGalleryImages({
      cover: "/images/cover.webp",
      coverAlt: "Cover",
      body,
    });
    assert.deepStrictEqual(
      gallery.map((g) => g.src),
      ["/images/cover.webp", "/images/a.webp", "/images/b.webp"],
    );
  });
});

describe("<LocalVideo /> Studio Tiptap lossless round-trip", () => {
  it("round-trips <LocalVideo /> losslessly including quotes, ampersands, poster, and maxWidth", () => {
    const md = [
      '<LocalVideo src="/images/demo.mp4" poster="/images/demo.webp" alt="Before &amp; &quot;After&quot; flow" maxWidth="680px" />',
      "",
      '<LocalVideo src="/content/clip.webm" alt="Minimal video" />',
    ].join("\n");

    const doc = markdownToTiptapDoc(md);
    const out = tiptapDocToMarkdown(doc);

    assert.equal(out, md);
    assert.deepStrictEqual(parseMarkdownBlocks(out), parseMarkdownBlocks(md));
    assert.equal(hasLossyRoundTrip(md), false);
  });

  it("flags unsafe or malformed <LocalVideo /> as lossy and drops unsafe nodes on serialize", () => {
    assert.equal(
      hasLossyRoundTrip('<LocalVideo src="https://evil.com/x.mp4" alt="x" />'),
      true,
    );
    assert.equal(
      hasLossyRoundTrip('<LocalVideo src="/images/ok.mp4" />'),
      true,
    );
    assert.equal(
      hasLossyRoundTrip(
        '<LocalVideo src="/images/ok.mp4" poster="javascript:alert(1)" alt="x" />',
      ),
      true,
    );

    const unsafeDoc: TiptapDoc = {
      type: "doc",
      content: [
        {
          type: "localVideo",
          attrs: {
            src: "https://evil.com/x.mp4",
            poster: "/images/ok.webp",
            alt: "bad",
          },
        },
        {
          type: "localVideo",
          attrs: {
            src: "/images/ok.mp4",
            poster: "javascript:alert(1)",
            alt: 'Safe "alt" & clean',
            maxWidth: "invalid-width",
          },
        },
      ],
    };

    const out = tiptapDocToMarkdown(unsafeDoc);
    assert.ok(!out.includes("evil.com"));
    assert.ok(!out.includes("javascript:"));
    assert.ok(!out.includes("invalid-width"));
    assert.equal(
      out,
      '<LocalVideo src="/images/ok.mp4" alt="Safe &quot;alt&quot; &amp; clean" />',
    );
  });

  it("round-trips both migrasi-notion-ke-cms-sendiri-era-ai MDX files with hasLossyRoundTrip === false", () => {
    const articlesDir = path.join(process.cwd(), "content", "articles");
    for (const file of [
      "migrasi-notion-ke-cms-sendiri-era-ai.mdx",
      "migrasi-notion-ke-cms-sendiri-era-ai.en.mdx",
    ]) {
      const raw = fs.readFileSync(path.join(articlesDir, file), "utf8");
      const { frontmatter, body } = parseArticleMdx(raw);
      assert.ok(
        frontmatter.status === "published" || frontmatter.status === "draft",
        `${file} must have a valid status`,
      );

      const blocks = parseMarkdownBlocks(body);
      const videoBlocks = blocks.filter((b) => b.type === "local_video");
      assert.equal(videoBlocks.length, 1, `${file} should contain 1 <LocalVideo>`);
      assert.equal(
        videoBlocks[0].src,
        "/images/migrasi-notion-ke-cms-brain-mcp-flow.mp4",
      );
      assert.equal(
        videoBlocks[0].poster,
        "/images/migrasi-notion-ke-cms-brain-mcp-flow.webp",
      );

      assert.equal(
        hasLossyRoundTrip(body),
        false,
        `Expected lossless round-trip for ${file}`,
      );
      const serialized = tiptapDocToMarkdown(markdownToTiptapDoc(body));
      assert.deepStrictEqual(parseMarkdownBlocks(serialized), blocks);
    }
  });
});

describe("Studio media proxy validation, magic bytes & RFC 7233 Range parsing", () => {
  it("allows .mp4 and .webm for /images/ and /content/ only, keeping /ngopi/media/ image-only", () => {
    assert.deepStrictEqual(validateStudioMediaPath("/images/workflow.mp4"), {
      ok: true,
      repoPath: "public/images/workflow.mp4",
      allowedPrefix: "public/images/",
    });
    assert.deepStrictEqual(validateStudioMediaPath("/content/demo.webm"), {
      ok: true,
      repoPath: "public/content/demo.webm",
      allowedPrefix: "public/content/",
    });

    // /ngopi/media/ must stay strictly image-only
    assert.equal(validateStudioMediaPath("/ngopi/media/clip.mp4").ok, false);
    assert.equal(validateStudioMediaPath("/ngopi/media/clip.webm").ok, false);
    assert.equal(validateStudioMediaPath("/ngopi/media/photo.webp").ok, true);

    // toStudioPreviewSrc mirrors the exact same policy
    assert.equal(
      toStudioPreviewSrc("/images/workflow.mp4"),
      "/api/studio/media/raw?path=%2Fimages%2Fworkflow.mp4",
    );
    assert.equal(
      toStudioPreviewSrc("/content/demo.webm"),
      "/api/studio/media/raw?path=%2Fcontent%2Fdemo.webm",
    );
    assert.equal(
      toStudioPreviewSrc("/ngopi/media/clip.mp4"),
      "/ngopi/media/clip.mp4",
    );

    // Content-addressed version query param only appended for valid 40-char lowercase hex SHA-1
    const validSha = "a1b2c3d4e5f60718293a4b5c6d7e8f901234abcd";
    assert.equal(
      toStudioPreviewSrc("/images/workflow.webp", validSha),
      `/api/studio/media/raw?path=%2Fimages%2Fworkflow.webp&v=${validSha}`,
    );
    assert.equal(
      toStudioPreviewSrc("/images/workflow.webp", "local"),
      "/api/studio/media/raw?path=%2Fimages%2Fworkflow.webp",
    );
    assert.equal(
      toStudioPreviewSrc("/images/workflow.webp", validSha.toUpperCase()),
      "/api/studio/media/raw?path=%2Fimages%2Fworkflow.webp",
    );
    assert.equal(
      toStudioPreviewSrc("/images/workflow.webp", "short-or-bad&x=1"),
      "/api/studio/media/raw?path=%2Fimages%2Fworkflow.webp",
    );
  });

  it("detects MP4 (ftyp) and WebM (EBML) magic bytes while rejecting spoofed ftyp boxes and keeping image uploads image-only", () => {
    const mp4Bytes = new Uint8Array([
      0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
    ]);
    const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86]);
    const spoofedSvg = new TextEncoder().encode("<svg onload=alert(1)></svg>");
    const spoofedHtmlCommentFtyp = new TextEncoder().encode(
      "<!--ftyp--><svg onload=alert(1)>",
    );
    const badBoxSizeTooSmall = new Uint8Array([
      0x00, 0x00, 0x00, 0x0c, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
    ]);
    const badBoxSizeNotAligned = new Uint8Array([
      0x00, 0x00, 0x00, 0x15, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
    ]);
    const spoofedText = new TextEncoder().encode("not a video file at all");

    assert.equal(detectMediaMimeFromMagicBytes(mp4Bytes), "video/mp4");
    assert.equal(detectMediaMimeFromMagicBytes(webmBytes), "video/webm");
    assert.equal(detectMediaMimeFromMagicBytes(spoofedSvg), null);
    assert.equal(detectMediaMimeFromMagicBytes(spoofedHtmlCommentFtyp), null);
    assert.equal(detectMediaMimeFromMagicBytes(badBoxSizeTooSmall), null);
    assert.equal(detectMediaMimeFromMagicBytes(badBoxSizeNotAligned), null);
    assert.equal(detectMediaMimeFromMagicBytes(spoofedText), null);

    // Image upload endpoint remains strictly image-only
    assert.equal(validateImageUpload(mp4Bytes, "video/mp4").ok, false);
    assert.equal(validateImageUpload(webmBytes, "video/webm").ok, false);
  });

  it("parses RFC 7233 single byte ranges (start-end, start-, -suffix) and rejects invalid ranges", () => {
    // Bounded start-end
    assert.deepStrictEqual(parseSingleByteRange("bytes=0-99", 1000), {
      ok: true,
      start: 0,
      end: 99,
      length: 100,
    });
    // End beyond EOF clamps to totalLength - 1 per RFC 7233
    assert.deepStrictEqual(parseSingleByteRange("bytes=900-5000", 1000), {
      ok: true,
      start: 900,
      end: 999,
      length: 100,
    });
    // Open-ended start-
    assert.deepStrictEqual(parseSingleByteRange("bytes=250-", 1000), {
      ok: true,
      start: 250,
      end: 999,
      length: 750,
    });
    // Suffix -N
    assert.deepStrictEqual(parseSingleByteRange("bytes=-128", 1000), {
      ok: true,
      start: 872,
      end: 999,
      length: 128,
    });
    // Suffix larger than total clamps start to 0
    assert.deepStrictEqual(parseSingleByteRange("bytes=-5000", 1000), {
      ok: true,
      start: 0,
      end: 999,
      length: 1000,
    });

    // Out-of-range / malformed -> 416 ({ ok: false })
    const invalidRanges = [
      "bytes=1000-1200",
      "bytes=1000-",
      "bytes=500-400",
      "bytes=-0",
      "bytes=-",
      "bytes=0-10, 20-30",
      "items=0-10",
      "bytes=abc-def",
      "",
    ];
    for (const bad of invalidRanges) {
      assert.deepStrictEqual(
        parseSingleByteRange(bad, 1000),
        { ok: false },
        `Expected 416 for Range: ${bad}`,
      );
    }
    assert.deepStrictEqual(parseSingleByteRange("bytes=0-0", 0), { ok: false });
  });

  it("GET /api/studio/media/raw serves MP4 with 200 Accept-Ranges, 206 Partial Content, and 416", async () => {
    const prevEnv = {
      STUDIO_LOCAL_FS: process.env.STUDIO_LOCAL_FS,
      NGOPI_LOCAL_DIR: process.env.NGOPI_LOCAL_DIR,
      STUDIO_SESSION_SECRET: process.env.STUDIO_SESSION_SECRET,
      STUDIO_ALLOWED_GITHUB_ID: process.env.STUDIO_ALLOWED_GITHUB_ID,
      STUDIO_ALLOWED_GITHUB_LOGIN: process.env.STUDIO_ALLOWED_GITHUB_LOGIN,
    };

    const ngopiFixtureDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "local-video-ngopi-fixture-"),
    );
    fs.mkdirSync(path.join(ngopiFixtureDir, "content", "notes-media"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(ngopiFixtureDir, "content", "notes-media", "sample.webp"),
      Buffer.from([
        0x52, 0x49, 0x46, 0x46, 0x14, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
      ]),
    );

    const secret = "b".repeat(64);
    process.env.STUDIO_LOCAL_FS = "true";
    process.env.NGOPI_LOCAL_DIR = ngopiFixtureDir;
    process.env.STUDIO_SESSION_SECRET = secret;
    process.env.STUDIO_ALLOWED_GITHUB_ID = "55150659";
    process.env.STUDIO_ALLOWED_GITHUB_LOGIN = "HiRahmatDev";

    const now = Date.now();
    const token = encryptSessionToken(
      {
        githubId: 55150659,
        login: "HiRahmatDev",
        iat: now,
        exp: now + 60_000,
      },
      secret,
    );

    const mp4Path = path.join(
      process.cwd(),
      "public",
      "images",
      "migrasi-notion-ke-cms-brain-mcp-flow.mp4",
    );
    const mp4Buffer = fs.readFileSync(mp4Path);
    const totalBytes = mp4Buffer.length;
    const expectedBlobSha = crypto
      .createHash("sha1")
      .update(`blob ${mp4Buffer.length}\0`)
      .update(mp4Buffer)
      .digest("hex");
    const expectedEtag = `"${expectedBlobSha}"`;
    const baseUrl =
      "http://studio.localhost:3000/api/studio/media/raw?path=%2Fimages%2Fmigrasi-notion-ke-cms-brain-mcp-flow.mp4";

    const makeReq = (options?: {
      range?: string;
      v?: string;
      ifNoneMatch?: string;
    }) => {
      const reqUrl = options?.v ? `${baseUrl}&v=${options.v}` : baseUrl;
      return new NextRequest(reqUrl, {
        headers: {
          host: "studio.localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${token}`,
          ...(options?.range ? { range: options.range } : {}),
          ...(options?.ifNoneMatch
            ? { "if-none-match": options.ifNoneMatch }
            : {}),
        },
      });
    };

    try {
      // 200 full response without ?v= -> private, no-store + ETag + Accept-Ranges
      const res200 = await getRawMedia(makeReq());
      assert.equal(res200.status, 200);
      assert.equal(res200.headers.get("content-type"), "video/mp4");
      assert.equal(res200.headers.get("accept-ranges"), "bytes");
      assert.equal(res200.headers.get("content-length"), String(totalBytes));
      assert.equal(res200.headers.get("etag"), expectedEtag);
      assert.equal(res200.headers.get("cache-control"), "private, no-store");

      // 200 with matching ?v=<blobSha> -> private, max-age=31536000, immutable
      const resImmutable = await getRawMedia(makeReq({ v: expectedBlobSha }));
      assert.equal(resImmutable.status, 200);
      assert.equal(resImmutable.headers.get("etag"), expectedEtag);
      assert.equal(
        resImmutable.headers.get("cache-control"),
        "private, max-age=31536000, immutable",
      );

      // 200 with mismatched ?v= -> private, no-store
      const wrongSha = "0".repeat(40);
      const resMismatched = await getRawMedia(makeReq({ v: wrongSha }));
      assert.equal(resMismatched.status, 200);
      assert.equal(resMismatched.headers.get("etag"), expectedEtag);
      assert.equal(
        resMismatched.headers.get("cache-control"),
        "private, no-store",
      );

      // 304 Not Modified on matching If-None-Match (non-Range GET)
      const res304 = await getRawMedia(
        makeReq({ v: expectedBlobSha, ifNoneMatch: expectedEtag }),
      );
      assert.equal(res304.status, 304);
      assert.equal(res304.headers.get("etag"), expectedEtag);
      assert.equal(
        res304.headers.get("cache-control"),
        "private, max-age=31536000, immutable",
      );
      assert.equal(res304.headers.get("x-robots-tag"), "noindex, nofollow");

      // proxy.ts must not overwrite Cache-Control on /api/studio/media/raw while keeping security headers
      const proxyRes = proxy(
        new NextRequest(
          `http://studio.hirahmat.dev/api/studio/media/raw?path=%2Fimages%2Fmigrasi-notion-ke-cms-brain-mcp-flow.mp4&v=${expectedBlobSha}`,
          { headers: { host: "studio.hirahmat.dev" } },
        ),
      );
      assert.equal(proxyRes.headers.get("cache-control"), null);
      assert.equal(proxyRes.headers.get("x-robots-tag"), "noindex, nofollow");
      assert.equal(proxyRes.headers.get("x-frame-options"), "DENY");

      // 206 bounded range (Safari probes bytes=0-1)
      const resBounded = await getRawMedia(makeReq({ range: "bytes=0-15" }));
      assert.equal(resBounded.status, 206);
      assert.equal(resBounded.headers.get("content-type"), "video/mp4");
      assert.equal(resBounded.headers.get("accept-ranges"), "bytes");
      assert.equal(
        resBounded.headers.get("content-range"),
        `bytes 0-15/${totalBytes}`,
      );
      assert.equal(resBounded.headers.get("content-length"), "16");
      const boundedBuf = new Uint8Array(await resBounded.arrayBuffer());
      assert.equal(boundedBuf.length, 16);
      assert.equal(
        String.fromCharCode(
          boundedBuf[4],
          boundedBuf[5],
          boundedBuf[6],
          boundedBuf[7],
        ),
        "ftyp",
      );

      // 206 open-ended range
      const resOpen = await getRawMedia(
        makeReq({ range: `bytes=${totalBytes - 32}-` }),
      );
      assert.equal(resOpen.status, 206);
      assert.equal(
        resOpen.headers.get("content-range"),
        `bytes ${totalBytes - 32}-${totalBytes - 1}/${totalBytes}`,
      );
      assert.equal(resOpen.headers.get("content-length"), "32");

      // 206 suffix range
      const resSuffix = await getRawMedia(makeReq({ range: "bytes=-64" }));
      assert.equal(resSuffix.status, 206);
      assert.equal(
        resSuffix.headers.get("content-range"),
        `bytes ${totalBytes - 64}-${totalBytes - 1}/${totalBytes}`,
      );
      assert.equal(resSuffix.headers.get("content-length"), "64");

      // 416 unsatisfiable range
      const res416 = await getRawMedia(
        makeReq({ range: `bytes=${totalBytes + 10}-` }),
      );
      assert.equal(res416.status, 416);
      assert.equal(
        res416.headers.get("content-range"),
        `bytes */${totalBytes}`,
      );

      // /ngopi/media/*.mp4 remains rejected (400)
      const resNgopiVideo = await getRawMedia(
        new NextRequest(
          "http://studio.localhost:3000/api/studio/media/raw?path=%2Fngopi%2Fmedia%2Fsecret.mp4",
          {
            headers: {
              host: "studio.localhost:3000",
              cookie: `${SESSION_COOKIE_NAME}=${token}`,
            },
          },
        ),
      );
      assert.equal(resNgopiVideo.status, 400);

      // GET /api/studio/media exposes `sha` in both default and ngopi scopes
      for (const listUrl of [
        "http://studio.localhost:3000/api/studio/media",
        "http://studio.localhost:3000/api/studio/media?scope=ngopi",
      ]) {
        const listRes = await getMediaList(
          new NextRequest(listUrl, {
            headers: {
              host: "studio.localhost:3000",
              cookie: `${SESSION_COOKIE_NAME}=${token}`,
            },
          }),
        );
        assert.equal(listRes.status, 200);
        const listJson = (await listRes.json()) as {
          items: Array<{ name: string; url: string; folder: string; sha?: string }>;
        };
        assert.ok(listJson.items.length > 0, `Expected media items for ${listUrl}`);
        for (const item of listJson.items) {
          assert.equal(
            typeof item.sha,
            "string",
            `Expected sha string on ${item.url}`,
          );
          assert.ok(item.sha && item.sha.length > 0);
        }
      }
    } finally {
      fs.rmSync(ngopiFixtureDir, { recursive: true, force: true });
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});
