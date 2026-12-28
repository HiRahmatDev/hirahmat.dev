import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import {
  clampIndex,
  clampPan,
  clampZoom,
  collectArticleGalleryImages,
  edgeResistance,
  fitImage,
  formatGalleryLabel,
  galleryThumbSrc,
  nextZoomStep,
  panAfterZoom,
  prevZoomStep,
  resolveGalleryKeyAction,
  resolveSwipe,
  shouldDismiss,
} from "../app/lib/article-gallery";
import { LocalMdxContentRepository } from "../app/lib/content/local-mdx-repository";
import { DICTIONARIES } from "../app/lib/i18n/dictionary";

const root = process.cwd();
const repo = new LocalMdxContentRepository();

describe("article gallery: image collection", () => {
  it("puts the cover first, then inline images in reading order", () => {
    const items = collectArticleGalleryImages({
      cover: "/images/cover.webp",
      coverAlt: "Cover",
      body: [
        "Intro paragraph.",
        '<LocalImage src="/images/one.png" alt="One" />',
        "Middle text.",
        "![Two](/images/two.webp)",
      ].join("\n\n"),
    });
    assert.deepEqual(
      items.map((i) => [i.kind, i.src, i.alt]),
      [
        ["cover", "/images/cover.webp", "Cover"],
        ["inline", "/images/one.png", "One"],
        ["inline", "/images/two.webp", "Two"],
      ],
    );
  });

  it("skips the cover slot when the article has no cover", () => {
    const items = collectArticleGalleryImages({
      cover: "",
      body: "![Only](/images/only.png)",
    });
    assert.equal(items.length, 1);
    assert.equal(items[0].kind, "inline");
  });

  it("collects 1 cover + 11 inline images for mengenal-git-dan-github", async () => {
    const article = await repo.getArticleBySlug("mengenal-git-dan-github", {
      locale: "id",
    });
    assert.ok(article);
    const items = collectArticleGalleryImages(article);
    assert.equal(items.length, 12);
    assert.equal(items[0].kind, "cover");
    assert.ok(items.slice(1).every((i) => i.kind === "inline"));
  });

  it("keeps animated gifs in behind-the-scene-hirahmat-dev", async () => {
    const article = await repo.getArticleBySlug("behind-the-scene-hirahmat-dev", {
      locale: "id",
    });
    assert.ok(article);
    const items = collectArticleGalleryImages(article);
    assert.ok(items.some((i) => i.src.endsWith(".gif")));
    assert.equal(galleryThumbSrc("/images/a.gif"), "/images/a.gif");
  });

  it("collects 1 cover + 3 diagrams for the WebMCP article", async () => {
    const article = await repo.getArticleBySlug(
      "uji-vercel-ui-sdk-agent-bridge-webmcp",
      { locale: "id" },
    );
    assert.ok(article);
    const items = collectArticleGalleryImages(article);
    assert.equal(items.length, 4);
    assert.ok(items.slice(1).every((i) => i.src.endsWith(".webp")));
  });
});

describe("article gallery: Studio preview safety", () => {
  const renderer = fs.readFileSync(
    path.join(root, "app/components/ArticleRenderer.tsx"),
    "utf8",
  );

  it("never enables gallery triggers in previewMode", () => {
    assert.match(renderer, /galleryEnabled = !previewMode && galleryStartIndex !== undefined/);
  });

  it("leaves Studio untouched: the editor never passes a gallery index", () => {
    const editor = fs.readFileSync(
      path.join(root, "app/studio/components/ArticleEditor.tsx"),
      "utf8",
    );
    assert.doesNotMatch(editor, /galleryStartIndex/);
  });

  it("keeps ArticleDetailView cached", () => {
    const view = fs.readFileSync(
      path.join(root, "app/(main)/articles/[slug]/ArticleDetailView.tsx"),
      "utf8",
    );
    assert.match(view, /"use cache"/);
  });
});

describe("article gallery: dictionary", () => {
  it("has the same non-empty gallery keys in EN and ID", () => {
    const en = DICTIONARIES.en.articles.gallery;
    const id = DICTIONARIES.id.articles.gallery;
    assert.deepEqual(Object.keys(en).sort(), Object.keys(id).sort());
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      assert.ok(en[key].length > 0, `en.${key}`);
      assert.ok(id[key].length > 0, `id.${key}`);
    }
    assert.notEqual(en.close, id.close);
  });

  it("formats placeholders", () => {
    const label = formatGalleryLabel(DICTIONARIES.id.articles.gallery.openImage, {
      index: 3,
      total: 12,
      alt: "Diagram",
    });
    assert.equal(label, "Lihat gambar 3 dari 12: Diagram");
    assert.equal(formatGalleryLabel("{missing}", {}), "{missing}");
  });
});

describe("article gallery: index, zoom, pan and gesture math", () => {
  it("clamps the index", () => {
    assert.equal(clampIndex(-3, 12), 0);
    assert.equal(clampIndex(99, 12), 11);
    assert.equal(clampIndex(4.4, 12), 4);
    assert.equal(clampIndex(NaN, 12), 0);
    assert.equal(clampIndex(2, 0), 0);
  });

  it("clamps and steps the zoom between 1x and 3x", () => {
    assert.equal(clampZoom(0.2), 1);
    assert.equal(clampZoom(7), 3);
    assert.equal(nextZoomStep(1), 2);
    assert.equal(nextZoomStep(2), 3);
    assert.equal(nextZoomStep(3), 3);
    assert.equal(nextZoomStep(3, true), 1);
    assert.equal(prevZoomStep(3), 2);
    assert.equal(prevZoomStep(2), 1);
    assert.equal(prevZoomStep(1), 1);
  });

  it("bounds panning to the zoomed image and re-centers at 1x", () => {
    const image = { width: 600, height: 400 };
    const stage = { width: 800, height: 600 };
    assert.deepEqual(clampPan({ x: 90, y: 90 }, 1, image, stage), { x: 0, y: 0 });
    // 2x: 1200x800 image in 800x600 stage → ±200 / ±100.
    assert.deepEqual(clampPan({ x: 999, y: -999 }, 2, image, stage), {
      x: 200,
      y: -100,
    });
  });

  it("keeps the zoom point fixed", () => {
    const pan = panAfterZoom({ x: 0, y: 0 }, 1, 2, { x: 100, y: 50 });
    assert.deepEqual(pan, { x: -100, y: -50 });
  });

  it("fits images inside the padded stage", () => {
    const size = fitImage(2, { width: 1000, height: 800 }, { top: 72, bottom: 168, x: 80 });
    assert.equal(size.width / size.height, 2);
    assert.ok(size.width <= 840 && size.height <= 560);
  });

  it("resolves swipes by distance and velocity", () => {
    assert.equal(resolveSwipe(-10, -0.1, 390), 0);
    assert.equal(resolveSwipe(-100, 0, 390), 1);
    assert.equal(resolveSwipe(100, 0, 390), -1);
    assert.equal(resolveSwipe(-40, -0.8, 390), 1);
    assert.ok(Math.abs(edgeResistance(100)) < 100);
  });

  it("dismisses on long or fast vertical drags", () => {
    assert.equal(shouldDismiss(40, 0.1), false);
    assert.equal(shouldDismiss(140, 0), true);
    assert.equal(shouldDismiss(50, 0.9), true);
  });

  it("builds optimized thumbs only for local raster images", () => {
    assert.match(galleryThumbSrc("/images/a.webp"), /^\/_next\/image\?url=%2Fimages%2Fa\.webp&w=256&q=50$/);
    assert.equal(galleryThumbSrc("https://x.test/a.png"), "https://x.test/a.png");
  });

  it("maps ArrowUp/ArrowDown and existing lightbox shortcuts cleanly", () => {
    assert.equal(resolveGalleryKeyAction("ArrowUp"), "zoom-in");
    assert.equal(resolveGalleryKeyAction("+"), "zoom-in");
    assert.equal(resolveGalleryKeyAction("="), "zoom-in");
    assert.equal(resolveGalleryKeyAction("ArrowDown"), "zoom-out");
    assert.equal(resolveGalleryKeyAction("-"), "zoom-out");
    assert.equal(resolveGalleryKeyAction("_"), "zoom-out");
    assert.equal(resolveGalleryKeyAction("0"), "zoom-reset");
    assert.equal(resolveGalleryKeyAction("ArrowLeft"), "prev");
    assert.equal(resolveGalleryKeyAction("ArrowRight"), "next");
    assert.equal(resolveGalleryKeyAction("Home"), "first");
    assert.equal(resolveGalleryKeyAction("End"), "last");
    assert.equal(resolveGalleryKeyAction("Escape"), null);
    assert.equal(resolveGalleryKeyAction("a"), null);
  });
});

describe("article gallery: lightbox tooltips & filmstrip edge fade", () => {
  const lightbox = fs.readFileSync(
    path.join(root, "app/components/article-gallery/GalleryLightbox.tsx"),
    "utf8",
  );

  it("documents ArrowUp/ArrowDown in existing zoom button titles without adding extra buttons", () => {
    assert.match(lightbox, /title=\{`\$\{labels\.zoomOut\} \(- \/ ↓\)`\}/);
    assert.match(lightbox, /title=\{`\$\{labels\.zoomIn\} \(\+ \/ ↑\)`\}/);
    assert.match(lightbox, /title=\{`\$\{labels\.resetZoom\} \(0\)`\}/);
    assert.match(lightbox, /title=\{`\$\{labels\.previous\} \(←\)`\}/);
    assert.match(lightbox, /title=\{`\$\{labels\.next\} \(→\)`\}/);
    assert.match(lightbox, /title=\{`\$\{labels\.close\} \(Esc\)`\}/);
  });

  it("tracks filmstrip scroll bounds for dynamic alpha-masked edge fade", () => {
    assert.match(lightbox, /useHorizontalScrollBounds/);
    assert.match(lightbox, /data-fade-left=\{canScrollRailLeft \? "true" : "false"\}/);
    assert.match(lightbox, /data-fade-right=\{canScrollRailRight \? "true" : "false"\}/);
    assert.match(lightbox, /gallery-thumb-rail/);
  });
});
