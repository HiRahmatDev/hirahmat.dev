import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import {
  computeHorizontalScrollBounds,
  computeHorizontalScrollProgress,
  getScrollBehavior,
  HORIZONTAL_SCROLL_EDGE_THRESHOLD,
  HORIZONTAL_SCROLL_FADE_RAMP_PX,
} from "../app/lib/horizontal-scroll";

const root = process.cwd();

describe("horizontal scroll bounds math", () => {
  it("uses 4px as the default edge threshold", () => {
    assert.equal(HORIZONTAL_SCROLL_EDGE_THRESHOLD, 4);
  });

  it("returns false on both sides when content does not overflow", () => {
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 0,
        clientWidth: 800,
        scrollWidth: 800,
      }),
      { canScrollLeft: false, canScrollRight: false },
    );
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 0,
        clientWidth: 800,
        scrollWidth: 640,
      }),
      { canScrollLeft: false, canScrollRight: false },
    );
  });

  it("treats sub-threshold overflow (<= 4px) as non-overflowing", () => {
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 0,
        clientWidth: 800,
        scrollWidth: 804,
      }),
      { canScrollLeft: false, canScrollRight: false },
    );
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 0,
        clientWidth: 800,
        scrollWidth: 805,
      }),
      { canScrollLeft: false, canScrollRight: true },
    );
  });

  it("reports start, middle, and end bounds accurately with 4px threshold", () => {
    // maxScroll = 600
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 0,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: false, canScrollRight: true },
    );
    // At threshold boundary on the left (4px) -> still treated as start
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 4,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: false, canScrollRight: true },
    );
    // Past threshold on the left (5px) -> can scroll both ways
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 5,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: true, canScrollRight: true },
    );
    // Middle
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 300,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: true, canScrollRight: true },
    );
    // Just before right threshold (595 < 596) -> still can scroll right
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 595,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: true, canScrollRight: true },
    );
    // At right threshold boundary (596) -> treated as end
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 596,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: true, canScrollRight: false },
    );
    // Exact end
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 600,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: true, canScrollRight: false },
    );
  });

  it("clamps elastic overscroll and guards against invalid inputs", () => {
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: -12,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: false, canScrollRight: true },
    );
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 620,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: true, canScrollRight: false },
    );
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: Number.NaN,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      { canScrollLeft: false, canScrollRight: false },
    );
    assert.deepEqual(
      computeHorizontalScrollBounds({
        scrollLeft: 0,
        clientWidth: 0,
        scrollWidth: 1400,
      }),
      { canScrollLeft: false, canScrollRight: false },
    );
  });

  it("defaults scroll behavior to smooth in non-browser environments", () => {
    assert.equal(getScrollBehavior(), "smooth");
  });

  it("computes progressive 0..1 edge-fade progress over the 48px default ramp", () => {
    assert.equal(HORIZONTAL_SCROLL_FADE_RAMP_PX, 48);

    // Non-overflowing -> strictly 0 on both sides
    assert.deepEqual(
      computeHorizontalScrollProgress({
        scrollLeft: 0,
        clientWidth: 800,
        scrollWidth: 804,
      }),
      {
        canScrollLeft: false,
        canScrollRight: false,
        leftProgress: 0,
        rightProgress: 0,
      },
    );

    // Start (scrollLeft = 0, maxScroll = 600)
    assert.deepEqual(
      computeHorizontalScrollProgress({
        scrollLeft: 0,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      {
        canScrollLeft: false,
        canScrollRight: true,
        leftProgress: 0,
        rightProgress: 1,
      },
    );

    // Partial ramp at 12px (25%) and 24px (50%)
    assert.deepEqual(
      computeHorizontalScrollProgress({
        scrollLeft: 12,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      {
        canScrollLeft: true,
        canScrollRight: true,
        leftProgress: 0.25,
        rightProgress: 1,
      },
    );
    assert.deepEqual(
      computeHorizontalScrollProgress({
        scrollLeft: 24,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      {
        canScrollLeft: true,
        canScrollRight: true,
        leftProgress: 0.5,
        rightProgress: 1,
      },
    );

    // Full ramp at >= 48px
    assert.deepEqual(
      computeHorizontalScrollProgress({
        scrollLeft: 48,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      {
        canScrollLeft: true,
        canScrollRight: true,
        leftProgress: 1,
        rightProgress: 1,
      },
    );

    // Partial ramp near right edge (remainingRight = 24px -> 0.5)
    assert.deepEqual(
      computeHorizontalScrollProgress({
        scrollLeft: 576,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      {
        canScrollLeft: true,
        canScrollRight: true,
        leftProgress: 1,
        rightProgress: 0.5,
      },
    );

    // Exact right edge (remainingRight = 0)
    assert.deepEqual(
      computeHorizontalScrollProgress({
        scrollLeft: 600,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      {
        canScrollLeft: true,
        canScrollRight: false,
        leftProgress: 1,
        rightProgress: 0,
      },
    );

    // Invalid inputs -> all false / 0
    assert.deepEqual(
      computeHorizontalScrollProgress({
        scrollLeft: Number.NaN,
        clientWidth: 800,
        scrollWidth: 1400,
      }),
      {
        canScrollLeft: false,
        canScrollRight: false,
        leftProgress: 0,
        rightProgress: 0,
      },
    );
  });
});

describe("carousel controls unification", () => {
  const controlsSource = fs.readFileSync(
    path.join(root, "app/(main)/components/HorizontalCarouselControls.tsx"),
    "utf8",
  );
  const carouselCss = fs.readFileSync(
    path.join(root, "app/(main)/components/horizontal-carousel.css"),
    "utf8",
  );
  const lightboxCss = fs.readFileSync(
    path.join(root, "app/components/article-gallery/gallery-lightbox.css"),
    "utf8",
  );
  const projectsSource = fs.readFileSync(
    path.join(
      root,
      "app/(main)/components/sections/SelectedProjectsSection/SelectedProjectCards.tsx",
    ),
    "utf8",
  );
  const blogSource = fs.readFileSync(
    path.join(
      root,
      "app/(main)/components/sections/SelectedBlogSection/SelectedBlogsList.tsx",
    ),
    "utf8",
  );

  it("aligns arrows to container edges without breaking group-animate-hover and removes white overlay fades", () => {
    assert.match(controlsSource, /import "\.\/horizontal-carousel\.css"/);
    assert.match(controlsSource, /left-0 -translate-x-1\/2 hidden sm:block/);
    assert.match(controlsSource, /right-0 translate-x-1\/2 hidden sm:block/);
    assert.match(controlsSource, /z-20/);
    assert.match(controlsSource, /group-animate-hover/);
    assert.doesNotMatch(controlsSource, /CarouselEdgeFades/);
    assert.doesNotMatch(controlsSource, /onPointerDown/);
    assert.doesNotMatch(controlsSource, /group-animate-hover[^\n]*transition-colors/);
  });

  it("wires both SelectedProjectCards and SelectedBlogsList to shared buttons, bounds hook, and mask-image class", () => {
    for (const source of [projectsSource, blogSource]) {
      assert.match(source, /useHorizontalScrollBounds/);
      assert.match(source, /CarouselScrollButtons/);
      assert.match(source, /carousel-scroll-mask/);
      assert.match(source, /getScrollBehavior/);
      assert.doesNotMatch(source, /CarouselEdgeFades/);
      assert.doesNotMatch(source, /-left-4|-right-4/);
      assert.doesNotMatch(source, /onPointerDown/);
    }
  });

  it("uses progressive 7-stop ease-out CSS mask-image for both carousels and GalleryLightbox filmstrip", () => {
    for (const css of [carouselCss, lightboxCss]) {
      assert.match(css, /mask-image:\s*linear-gradient/);
      assert.match(css, /-webkit-mask-image:\s*linear-gradient/);
      assert.match(css, /--scroll-fade-left/);
      assert.match(css, /--scroll-fade-right/);
      // Verify all 7 ease-out stop weights (1, 0.88, 0.65, 0.36, 0.14, 0.04, opaque)
      for (const weight of ["0.88", "0.65", "0.36", "0.14", "0.04"]) {
        assert.match(css, new RegExp(`\\*\\s*${weight}`));
      }
    }
    assert.match(carouselCss, /--carousel-fade-size:\s*40px/);
    assert.match(carouselCss, /--carousel-fade-size:\s*64px/);
    assert.match(lightboxCss, /--thumb-fade-size:\s*36px/);
    assert.match(lightboxCss, /--thumb-fade-size:\s*48px/);
  });
});
