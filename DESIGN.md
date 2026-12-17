---
name: hirahmat.dev
description: Calm editorial portfolio with crisp emerald accents and silky tactile micro-motion.
colors:
  canvas-white: "#ffffff"
  ink-charcoal: "#1e1e1e"
  ink-muted: "#434343"
  emerald-craft: "#028141"
  emerald-hover: "#028845"
  calm-cobalt: "#0e4da0"
  calm-cobalt-hover: "#1156af"
  calm-cobalt-text: "#05408d"
  lab-surface: "#f6f6f6"
typography:
  display:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1.125
    letterSpacing: "-2px"
  headline:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.22
    letterSpacing: "-1px"
  title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.35px"
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "-0.2px"
  mono:
    fontFamily: "Overpass Mono, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "-0.5px"
rounded:
  card-media: "6px"
  banner: "20px"
  pill-cta: "22px"
  card-feature: "24px"
spacing:
  gutter-mobile: "24px"
  gutter-desktop: "40px"
  section-gap: "32px"
components:
  button-primary:
    backgroundColor: "{colors.emerald-craft}"
    textColor: "{colors.canvas-white}"
    rounded: "{rounded.pill-cta}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.emerald-hover}"
  button-outline-light:
    backgroundColor: "transparent"
    textColor: "{colors.canvas-white}"
    rounded: "{rounded.banner}"
    padding: "0 16px"
    height: "34px"
  card-project:
    backgroundColor: "{colors.emerald-craft}"
    textColor: "{colors.canvas-white}"
    rounded: "{rounded.card-feature}"
    padding: "20px"
---

# Design System: hirahmat.dev

## Overview

**Creative North Star: "The Crisp Craftsman's Desk"**

`hirahmat.dev` is a light, uncluttered editorial portfolio built on pure white paper (`#ffffff`), deep charcoal ink (`#1e1e1e`), and a single disciplined emerald accent (`#028141`). Rather than chasing visual noise, badges, or dense dashboard chrome, every section relies on generous whitespace, tight display tracking, and tactile micro-motion (`--ease-silky` and `--ease-glide`) to signal engineering craft.

Interactive affordances feel light and responsive: buttons and links lift subtly on hover (`-2px`) and settle on press (`+1px`), the sticky navbar glides in smoothly on scroll, and reading pages stage their entry with a calm 70ms stagger (`reveal-in`). Standalone labs such as *Muraja'ah at-Taisir* shift into a secondary calm cobalt palette (`#0e4da0`) to separate focused study tools from the main portfolio.

**Key Characteristics:**
- Pure white canvas with high-contrast charcoal typography and one emerald primary accent.
- Generous breathing room with restrained component density (one primary CTA in Hero, clean horizontal green cards in *Proyek Pilihan*).
- Signature silky micro-motion (`cubic-bezier(0.5, 0.5, 0, 1)`) across buttons, links, cards, and navigation.
- Editorial monospace accents (`Overpass Mono`) for brand mark, code, and subtle action links.

## Colors

A disciplined high-contrast light palette anchored by pure white, charcoal ink, and one emerald accent, with a calm cobalt secondary reserved for study labs.

### Primary
- **Emerald Craft** (`#028141`, `--accent` / `--text-accent`): Primary CTAs, highlighted hero/section words (`GreenText`), featured project cards, and contact banner surfaces.
- **Emerald Hover** (`#028845`, `--accent-hover` / `--accent-active`): Hover and active state for emerald buttons and links.

### Secondary
- **Calm Cobalt** (`#0e4da0`, `--calm`), **Calm Cobalt Hover** (`#1156af`, `--calm-hover`), and **Calm Cobalt Text** (`#05408d`, `--text-calm`): Reserved for focused reading/study labs (e.g., `/lab/murajaah-at-taisir`).

### Neutral
- **Canvas White** (`#ffffff`, `--background`): Primary page background and elevated card text on emerald surfaces.
- **Ink Charcoal** (`#1e1e1e`, `--foreground`): Primary headings and body copy.
- **Ink Muted** (`#434343`, `--text-gray`): Secondary prose, article metadata, and TOC links.
- **Lab Surface** (`#f6f6f6`): Outer backdrop for mobile-framed lab containers (`.mobile-container`).

### Named Rules
**The One-Accent Rule.** Emerald (`#028141`) carries all primary emphasis on the public portfolio. Do not introduce competing accent hues, decorative card stripes, or multi-colored status pills on homepage sections.

## Typography

**Display / Body Font:** `Inter` (`--font-inter-sans`, weights 300–900, normal & italic) — clean neo-grotesque with tight display tracking that keeps headlines punchy without needing a separate display typeface.
**Mono / Code Font:** `Overpass Mono` (`--font-overpass-mono`) — used for `<hirahmat.dev/>`, inline code/pre blocks, and understated action links like `Unduh CV ↗`.
**Arabic Script Font:** `Amiri Quran` (`--font-amiri-quran`) — automatically applied to `[dir="rtl"]` elements in Qur'an labs.

### Hierarchy
- **Display** (Bold 700, `36px/40px` mobile → `48px/54px` desktop, tracking `-1.5px` / `-2px`): Hero primary headline only.
- **Headline** (Bold 700, `24px/36px` mobile → `36px/44px` desktop, tracking `-0.5px` / `-1px`): Section headings (`Proyek Pilihan`, `Siapa Saya?`, article titles).
- **Title** (Semibold 600, `20px/24px`, tracking `-0.35px`): Featured project card titles and compact banner headings.
- **Body** (Regular 400, `16px–18px`, line-height `1.5`, tracking `-0.2px`, measure `60ch` max): Descriptions, bio paragraphs, and article prose.
- **Label / Mono** (Medium–Bold 500–700, `12px–14px`): Buttons, nav items, metadata chips, and monospace utility links.

## Layout

Three responsive container widths defined as Tailwind v4 utilities in `app/styles/utilities.css`, each centered with `24px` mobile (`px-6`) and `40px` tablet+ (`sm:px-10`) horizontal padding:
- **Standard Container (`.container`):** max-width `960px` (`md:max-w-240`) for main homepage sections and grids.
- **Wider Container (`.container-wider`):** max-width `1120px` (`md:max-w-280`) for the top navigation bar.
- **Reading Container (`.container-for-reading`):** max-width `720px` (`md:max-w-180`) for comfortable long-form article prose.
- **Mobile Lab Container (`.mobile-container`):** max-width `430px` (`--max-width-mobile`) centered over `#f6f6f6`.

Homepage sections breathe vertically (`py-6` to `py-8`, internal `space-y-8`), and horizontal carousels bleed edge-to-edge on small screens (`-mx-6 sm:-mx-10`) with hidden scrollbars and leading/trailing spacers.

## Elevation & Depth

`hirahmat.dev` stays mostly flat on a white canvas, using elevation sparingly to separate floating navigation, primary CTAs, and signature featured cards.

**Shadow Vocabulary:**
- **Subtle Floating Bar (`shadow-xs`):** Scrolled sticky navbar (`bg-background/70 backdrop-blur-xs`).
- **Tactile CTA Lift (`shadow-md`):** Primary emerald `.cta-button`.
- **Featured Card Depth (`shadow-xl` / `shadow-2xl`):** Emerald project cards and their layered, slightly rotated preview screenshots (`-rotate-2` blurred backdrop + `rotate-2` sharp foreground).

## Shapes

Soft, approachable geometry without harsh sharp corners or overly bubbly pills on containers:
- **Pill CTAs (`22px` / `20px` radius):** `.cta-button` (`rounded-[22px]`) and `.white-outline-button` (`rounded-[20px]`).
- **Featured Cards & Banners (`24px` / `20px` radius):** Emerald project cards (`rounded-3xl`) and contact banner (`rounded-[20px]`).
- **Layered Media Previews (`6px` radius):** Tilted screenshot previews inside project cards (`rounded-md`).

## Components

### Primary CTA Button (`.cta-button`)
Crisp emerald pill with leading icon and silky upward lift on hover.
- **Anatomy:** `40px` mobile / `44px` desktop height, `16px` horizontal padding, `22px` radius, `#028141` fill, `#ffffff` semibold `14px` text, `shadow-md`.
- **States:** Hover lifts `-2px` (`animate-hover`) and shifts fill to `#028845` via `@apply transition`; active presses down `+1px` with `#028845`.

### White Outline Button (`.white-outline-button`)
Quiet secondary action designed exclusively for emerald surfaces.
- **Anatomy:** `34px` min-height, `16px` horizontal padding, `20px` radius, transparent fill, `1px solid #ffffff` border, `#ffffff` semibold `14px` text.
- **States:** Paired with `animate-hover` for the same `-2px` / `+1px` silky lift.

### Featured Project Card (`SelectedProjectCard`)
Signature emerald horizontal card (`439px × 217px`) pairing crisp left-aligned copy with a layered, tilted dual-image preview on the right.
- **Anatomy:** `#028141` fill, `24px` radius, `20px` padding, title + concise 2–3 line description + `.white-outline-button` on the left; blurred `-rotate-2` echo behind sharp `rotate-2` cover image on the right.

### Adaptive Sticky Navbar (`Navbar`)
Minimal static header that transitions into a translucent blurred bar (`bg-background/70 backdrop-blur-xs`) on scroll.
- **Motion:** Enters via `navbarSlideDown` with `--ease-glide`, exits via `navbarSlideUp` with `--ease-silky`.

### Staggered Reading Header & TOC (`reveal-in`)
Calm entry choreography for article pages: elements slide in horizontally (`20px → 0`) over `600ms` (`cubic-bezier(0.215, 0.61, 0.355, 1)`) in `70ms` `--reveal-order` slots, with `group-back-hover` on the back link and `animate-hover` on TOC items.

## Do's and Don'ts

### Do:
- **Do** preserve `animate-hover`, `group-animate-hover`, and `group-back-hover` using Tailwind's `translate` utilities (`translate-y-0 hover:-translate-y-0.5 active:translate-y-px transition-transform ease-silky`).
- **Do** keep `.cta-button` on `@apply transition` so background color and hover lift animate together smoothly.
- **Do** keep the homepage calm and uncluttered — one primary CTA in Hero, clean emerald cards in *Proyek Pilihan*, and generous white space.
- **Do** preserve per-item `reveal-in` stagger (`70ms` slots) on article metadata and TOC links, and honor `prefers-reduced-motion: reduce`.
- **Do** preserve the Hero's three emerald highlights (`<GreenText>Hi</GreenText>`, `<GreenText>Rahmat</GreenText>`, `Frontend <GreenText>Dev</GreenText>eloper`) as the subliminal **`Hi · Rahmat · Dev`** callback to `<HiRahmat.Dev/>`.

### Don't:
- **Don't** mix CSS `translate` (`translate-y-0` / `active:translate-y-px`) with `transform: translateY(...)` inside hover utilities, or gate `animate-hover` behind `@media (hover: hover) and (pointer: fine)` (which disables hover animations on Windows/hybrid pointer devices).
- **Don't** combine `animate-hover` with `transition-colors` on the same element (it overrides `transition-transform` and kills the silky lift).
- **Don't** add filter tabs with counters, multi-badge card grids, tech-stack chip walls, or extra navbar pills onto the homepage without explicit approval.
- **Don't** remove or replace the `<hirahmat.dev/>` brand mark or introduce competing accent colors on the public site.
