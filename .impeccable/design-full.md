---
name: hirahmat.dev
description: Calm bilingual editorial portfolio with crisp emerald accents and silky tactile micro-motion.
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
  popover-row: "14px"
  banner: "20px"
  pill-cta: "22px"
  card-feature: "24px"
  pill-full: "9999px"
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
  locale-toggle:
    backgroundColor: "{colors.lab-surface}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.pill-full}"
    padding: "2px"
  contact-popover:
    backgroundColor: "{colors.canvas-white}"
    textColor: "{colors.ink-charcoal}"
    rounded: "{rounded.banner}"
    padding: "6px"
    width: "316px"
---

# Design System: hirahmat.dev

## Overview

**Creative North Star: "The Crisp Craftsman's Desk"**

`hirahmat.dev` is a light-only (`#ffffff`), uncluttered bilingual editorial portfolio built on pure white paper, deep charcoal ink (`#1e1e1e`), and a single disciplined emerald accent (`#028141`). Rather than chasing visual noise, badges, or dense dashboard chrome, every public surface—homepage, bilingual articles, and native A4-printable `/resume`—relies on generous whitespace, tight display tracking, stable scrollbar gutters, and tactile micro-motion (`--ease-silky` and `--ease-glide`) to signal craft.

Interactive affordances feel crisp and responsive: buttons and links lift subtly on hover (`-2px`) and settle on press (`+1px`), `SmartContactPopover` scales cleanly from its anchor, the sticky navbar glides in on scroll, and article headers stage in with a calm 70ms stagger (`reveal-in`). Standalone labs such as *Muraja'ah at-Taisir* shift into calm cobalt (`#0e4da0`), while the isolated `studio.hirahmat.dev` workspace uses neutral zinc chrome with emerald status and chart signals.

**Key Characteristics:**
- Pure white canvas with high-contrast charcoal typography and one emerald primary accent.
- Generous breathing room with restrained density (one primary CTA + quiet `View Resume ↗` in Hero, clean emerald cards in *Selected Projects*).
- Signature silky micro-motion (`cubic-bezier(0.5, 0.5, 0, 1)`) across buttons, links, cards, and navigation, with zero horizontal scrollbar shift.
- Editorial monospace accents (`Overpass Mono`) for `<hirahmat.dev/>`, code, `LocaleToggle`, and resume metadata.

## Colors

A disciplined high-contrast light palette anchored by pure white, charcoal ink, and one emerald accent, with calm cobalt reserved for study labs.

### Primary
- **Emerald Craft** (`#028141`, `--accent` / `--text-accent`): Primary CTAs, Hero/section word highlights (`GreenText`), featured project cards, contact banner, active `LocaleToggle` text, resume section kickers, and Studio `TrafficChart` highlights.
- **Emerald Hover** (`#028845`, `--accent-hover` / `--accent-active`): Hover and active fill for emerald controls.

### Secondary
- **Calm Cobalt** (`#0e4da0`, `--calm`), **Calm Cobalt Hover** (`#1156af`, `--calm-hover`), **Calm Cobalt Text** (`#05408d`, `--text-calm`): Reserved for study labs (`/lab/murajaah-at-taisir`).

### Neutral
- **Canvas White** (`#ffffff`, `--background`): Primary page background, popover surfaces, active `LocaleToggle` chip, and text on emerald surfaces.
- **Ink Charcoal** (`#1e1e1e`, `--foreground`): Primary headings, body copy, and Studio active nav pills.
- **Ink Muted** (`#434343`, `--text-gray`): Secondary prose, article metadata, TOC links, and quiet utility labels.
- **Lab Surface** (`#f6f6f6`): Outer backdrop for `.mobile-container`, `LocaleToggle` pill track, and `SmartContactPopover` icon discs/hover rows.

### Named Rules
**The One-Accent Rule.** Emerald (`#028141`) carries all primary emphasis on the public portfolio. Do not introduce competing accent hues, decorative card stripes, or multi-colored status pills on homepage sections.

## Typography

**Display / Body Font:** `Inter` (`--font-inter-sans`, weights 300–900, normal & italic) — clean neo-grotesque with tight display tracking.
**Mono / Code Font:** `Overpass Mono` (`--font-overpass-mono`) — `<hirahmat.dev/>`, code blocks, `LocaleToggle`, and resume metadata/section headings.
**Arabic Script Font:** `Amiri Quran` (`--font-amiri-quran`) — applied to `[dir="rtl"]` elements in Qur'an labs.

### Hierarchy
- **Display** (Bold 700, `36px/40px` mobile → `48px/54px` desktop, tracking `-1.5px` / `-2px`): Hero primary headline only.
- **Headline** (Bold 700, `24px/36px` mobile → `36px/44px` desktop, tracking `-0.5px` / `-1px`): Section headings (`Selected Projects`, `About Me`, article and resume masthead titles).
- **Title** (Semibold 600, `20px/24px`, tracking `-0.35px`): Featured project card titles and contact banner heading.
- **Body** (Regular 400, `16px–18px`, line-height `1.5`, tracking `-0.2px`, measure `60ch` max): Descriptions, bio journey nodes, and article prose.
- **Label / Mono** (Medium–Bold 500–700, `12px–14px`): Buttons, nav items, `LocaleToggle` (`12px` uppercase), and resume uppercase kickers.

## Layout

Responsive containers defined in `app/styles/utilities.css` with `24px` mobile (`px-6`) and `40px` tablet+ (`sm:px-10`) gutters:
- **Standard Container (`.container`):** max-width `960px` (`md:max-w-240`) for homepage sections (including `AboutMeSection`'s sticky 5/7 editorial 12-column grid with 4 numbered journey nodes).
- **Wider Container (`.container-wider`):** max-width `1120px` (`md:max-w-280`) for `Navbar`.
- **Reading Container (`.container-for-reading`):** max-width `720px` (`md:max-w-180`) for article prose; **Resume Sheet:** max-width `780px` (`A4` `13mm 15mm` print margins in `app/styles/resume-print.css`).
- **Mobile Lab (`.mobile-container`):** max-width `430px` (`--max-width-mobile`) over `#f6f6f6`; **Studio Shell (`StudioShell`):** max-width `1280px` (`max-w-7xl`), with `ArticleEditor` chrome, collapsible `Details`, card frame, and sticky toolbar spanning full Studio width (`max-w-7xl`) while only the live article header, cover, and prose column center at `780px` (`max-w-[780px]`); on narrow mobile viewports (`< sm`), the `<article>` canvas bleeds edge-to-edge (`-mx-4 rounded-none border-x-0`) with `px-6` (`24px`) horizontal inset matching `.container` / `.container-for-reading` 1:1.
- **Stable Scrollbar Gutters:** `html { scrollbar-gutter: stable }` (reset to `auto` in `@media print`) in `app/globals.css`, plus `scrollbar-gutter: stable` on dynamic Studio scroll panes in `app/studio/studio.css`.

## Elevation & Depth

`hirahmat.dev` stays mostly flat on white, reserving elevation for floating chrome, popovers, primary CTAs, and featured cards.

**Shadow Vocabulary:**
- **Subtle Floating Bar (`shadow-xs`):** Scrolled sticky navbar (`bg-background/70 backdrop-blur-xs`), active `LocaleToggle` chip, and Resume print button.
- **Tactile CTA Lift (`shadow-md`):** Primary emerald `.cta-button`.
- **Interactive Popover (`shadow-xl`):** `SmartContactPopover` (`border border-black/10 bg-white`).
- **Featured Card Depth (`shadow-xl` / `shadow-2xl`):** Emerald project cards and their dual-image previews (delicate `-4px, +2px, -0.5°` stacked echo peek behind a straight `0°` cover at rest; subtle `-2px` card lift and fan-out to `-10px, +6px, -2°` blurred echo + `2°` sharp cover on hover or keyboard `focus-within`).

## Shapes

Approachable, consistent radii without decorative chrome:
- **Segmented & Utility Pills (`9999px`):** `LocaleToggle`, Resume print button, and `SmartContactPopover` icon discs.
- **Pill CTAs (`22px` / `20px`):** `.cta-button` (`rounded-[22px]`) and `.white-outline-button` (`rounded-[20px]`).
- **Popovers, Banners & Cards (`20px` / `14px` / `24px`):** `SmartContactPopover` & `ContactCTASection` (`20px`), popover rows (`14px`), featured project cards (`24px`).
- **Layered Media Previews (`6px`):** Tilted project screenshots (`rounded-md`).

## Components

### Primary CTA Button (`.cta-button`)
Emerald pill with `MessageSquare` icon and silky upward lift, triggering `SmartContactPopover`.
- **Anatomy:** `40px`/`44px` height, `16px` horizontal padding, `22px` radius, `#028141` fill, `#ffffff` semibold `14px` text, `shadow-md`. Inverted to `#ffffff` fill / `#028141` text inside `ContactCTASection`.
- **States:** Hover lifts `-2px` (`animate-hover`) and shifts to `#028845` via `@apply transition`; active presses `+1px`.

### Smart Contact Popover (`SmartContactPopover`)
Unified `@base-ui/react/popover` menu shared across Hero, Navbar, and `ContactCTASection`.
- **Anatomy:** `316px` width (`max-w-[calc(100vw-2rem)]`), `20px` radius, `6px` padding, `1px solid rgba(0,0,0,0.1)`, `shadow-xl`. Four `14px`-radius rows: WhatsApp (`Fastest reply` / `Respons tercepat` via `GET /api/contact/whatsapp`), Copy Email (blur-masked `Copy` → `Check` swap + `ClipboardFallbackBox` + `sonner` toast), Send Email, LinkedIn.
- **States:** Enters/exits with `--cta-ease-out` (`app/(main)/components/cta/cta-popover.css`), hover fills `#f6f6f6` on fine pointers, press scales `0.98`.

### Locale Toggle Pill (`LocaleToggle`)
Compact `EN | ID` segmented switcher in desktop and mobile `Navbar` preserving route and query string.
- **Anatomy:** `9999px` `#f6f6f6` track (`border-black/10`, `2px` padding) with `12px` uppercase `Overpass Mono` links; active item elevates onto `#ffffff` with `#028141` text and `shadow-xs`.

### White Outline Button (`.white-outline-button`)
Quiet secondary action reserved for emerald surfaces (`34px` min-height, `16px` horizontal padding, `20px` radius, `1px solid #ffffff`, paired with `animate-hover`).

### Featured Project Card (`SelectedProjectCard`)
Emerald horizontal card (`439px × 217px`, `24px` radius, `20px` padding) pairing left copy + `.white-outline-button` with a dual-image stacked preview (`app/(main)/components/sections/SelectedProjectsSection/selected-projects.css`). Both `SelectedProjectCards` and `SelectedBlogsList` share unified horizontal carousel controls (`app/(main)/components/HorizontalCarouselControls.tsx` + `app/(main)/components/horizontal-carousel.css` + `useHorizontalScrollBounds`): container-edge-aligned circular white left/right scroll arrows on `sm+` (`size-12`, `shadow-lg`, `z-20`, `group-animate-hover`, hiding smoothly over `150ms` at scroll boundaries) outside a scrollable viewport masked with a progressive 7-stop ease-out CSS `mask-image` (`--scroll-fade-left` / `--scroll-fade-right`, `40px` mobile / `64px` desktop) so cards and drop shadows dissolve cleanly into the canvas without white overlay fog or Mach banding.
- **Motion:** Both stacked image layers share the same anchor coordinates, with the front cover resting straight (`rotate(0deg)`) while the blurred back echo reveals a delicate stacked peek (`translate3d(-4px, 2px, 0) rotate(-0.5deg)` at `opacity: 0.38`). On card hover or keyboard `:focus-within`, composite-only transitions over `300ms` (`--ease-silky`) lift `.project-card` by `-2px`, fan the back echo to `translate3d(-10px, 6px, 0) rotate(-2deg)` at `opacity: 0.6`, and rotate the sharp front cover to `+2deg`; `prefers-reduced-motion: reduce` disables transitions and keeps the idle stacked pose static.

### Project Detail Dialog (`ProjectDetailDialog`)
Calm `@base-ui/react/dialog` modal opened from `.white-outline-button` on featured projects without a published article or live URL (`ctaKind: "modal"`).
- **Anatomy:** `568px` max-width (`max-h-[min(90dvh,820px)]`), `24px` radius, `#ffffff` surface, `border-black/10`, `shadow-2xl`. Restrained mono metadata header (`year · status · kind`) + circular Close button, scrollable body with framed `16:10` cover image, title, role, summary, soft `#f6f6f6` outcome surface (uniform subtle border, zero left accent stripes), mono stack chips, and quiet Close footer button.
- **Motion:** Backdrop fades (`200ms`) and popup transitions `opacity` + `translateY(8px) scale(0.97) → translateY(0) scale(1)` over `220ms` (`cubic-bezier(0.23, 1, 0.32, 1)`); `prefers-reduced-motion: reduce` drops travel to fade-only.

### Adaptive Sticky Navbar (`Navbar`)
Minimal header (`<hirahmat.dev/>`, `Project Journal`, `Blog`, `Labs`, `Resume`, `LocaleToggle`, `CTAButton`) gliding into a blurred bar on scroll via `navbarSlideDown` (`--ease-glide`) and exiting via `navbarSlideUp` (`--ease-silky`); hidden in `@media print`.

### ATS Printable Resume (`ResumeView` / `VariantClassicAts`)
Single-column `780px` ATS sheet (`content/resume.json`) with a print-hidden utility bar (`Back` + emerald `Print / Save PDF`), subtle `resume-stage-enter` fade, and A4 `@media print` rules (`app/styles/resume-print.css`).

### Staggered Reading Header & TOC (`reveal-in`)
Article entrance sliding `20px → 0` over `600ms` (`cubic-bezier(0.215, 0.61, 0.355, 1)`) in `70ms` `--reveal-order` slots, paired with `group-back-hover` and GSAP `.reveal-on-scroll` (3s CSS failsafe + `<noscript>`).

### Article Image Gallery (`ArticleGalleryProvider` / `GalleryLightbox`)
Zero-clutter auto-gallery on `/articles/[slug]` and `/id/articles/[slug]`. The cover (index 0) and every inline `<LocalImage>` register in reading order through `collectArticleGalleryImages`; no MDX changes. Triggers are quiet `.gallery-trigger` buttons around the existing image (`cursor: zoom-in`, border darkens on hover, emerald `:focus-visible` outline, bilingual `aria-label`); never permanent badges or zoom icons. Studio `previewMode` renders plain images with no triggers.
- Lightbox is `@base-ui/react` Dialog on a dark blurred backdrop (`bg-black/85 backdrop-blur-md`, 12px). Chrome: Overpass Mono counter (`3 / 12`), zoom group (`-`, `1×`, `+` with `(- / ↓)`, `(0)`, `(+ / ↑)` tooltips), Close; desktop prev/next; filmstrip rail with the active thumb in emerald `ring-2` and a progressive 7-stop ease-out CSS `mask-image` edge fade (`app/components/article-gallery/gallery-lightbox.css`, `useHorizontalScrollBounds`, `36px` mobile / `48px` desktop) driven by `--scroll-fade-left` / `--scroll-fade-right` that appears only when overflowing and dissolves seamlessly into the translucent backdrop; caption from `alt` (3-line clamp, fades above 1×).
- Motion: FLIP shared-element morph on `transform` + `opacity` (open 300ms, close 240ms, `--ease-silky`); close morphs to the active slide's source if it is on screen, otherwise 190ms fade + `scale(0.96)`. Slide change 300ms (180ms from keyboard), CSS transitions so drags retarget. Reduced motion: 150ms fade only, no travel, drags still track 1:1.
- Gestures: 1:1 horizontal swipe with edge resistance, vertical drag-to-dismiss with backdrop tracking, double-tap/double-click zoom, pinch, Ctrl/meta wheel, bounded pan; `touch-action: none` on the stage. Keys: `ArrowLeft`/`ArrowRight`, `ArrowUp`/`ArrowDown` (zoom in/out), `Home`, `End`, `+`/`=`, `-`/`_`, `0`, `Esc`.
- Full-resolution files load in the stage (cached thumbnail underneath); adjacent slides stay mounted so they preload; `.gif` stays animated. Inline `<LocalVideo>` editorial motion loops (`app/components/LocalVideoPlayer.tsx`) stay outside the image gallery lightbox, render chromeless with `autoPlay loop muted playsInline`, pause offscreen via `IntersectionObserver`, and fall back cleanly to their static `poster` under `prefers-reduced-motion: reduce`.

### Studio Workspace (`studio.hirahmat.dev`)
Isolated operate-mode CMS (`app/studio/studio.css`, `--studio-ease-out`, `--studio-ease-drawer`) built on `@base-ui/react` + `sonner`, featuring a 6-item navigation shell (`Articles`, `Catatan`, `Brain`, `Projects`, `Resume`, `Statistik`; 3×2 mobile grid with `>= 44px` tap targets and zero overflow at `390px`), a single-column Tiptap (ProseMirror) live visual WYSIWYG `ArticleEditor` (full `max-w-7xl` Studio chrome, action bar, collapsible `Details` panel, card container, and sticky formatting toolbar + `Visual | MDX` source switch, with only the inline title/description/cover and prose reading column centered at `max-w-[780px]`, plus selection bubble menu, custom interactive `LocalImage`, `LocalVideo`, `Callout`, and `CodeBlock` node views, and compact `EN | ID` `Tabs` strictly isolated from public bundles), **Catatan** (`app/studio/notes/`, `NoteEditor` with quick Copy Invite Link generation for `ngopi.hirahmat.dev`), **Brain** (`app/studio/brain/page.tsx`, responsive 2-column master-detail Markdown viewer/editor for `hirahmat-brain` shared memories with `Preview | Raw` tabs, tag filters, dirty guard, and `409` optimistic-lock conflict banner), 1:1 swipe drawers on mobile, `MediaPickerModal` (2-phase upload status card with instant local thumbnail preview, composite-only `scaleX` progress bar, GitHub commit feedback, modal lock during active uploads, and Git blob `sha`-versioned private immutable thumbnail caching), and `Statistik` (`app/studio/analytics/page.tsx`, `TrafficChart`) with emerald/neutral SVG bar-and-line trends.

### Secret Notes (`ngopi.hirahmat.dev` & Easter-Egg Gate)
Private `#NulisAjaDulu` journal isolated under `.ngopi-root` (`app/ngopi/ngopi.css`) with warm off-white paper (`oklch(99.377% 0.00121 107.841)`), light sage surfaces (`oklch(96.807% 0.01818 127.345)`), leaf green display/headings (`oklch(63.974% 0.18638 134.886)`), warm amber `VisualAccent` dots, and `Plus Jakarta Sans` + `Roboto Mono` loaded exclusively by `app/ngopi/layout.tsx` (zero leak into public `hirahmat.dev` bundles and zero analytics mounted). Reached through the invisible `Hi → Rahmat → Dev` tap/click sequence on the Hero's three existing `<GreenText>` spans (`app/(main)/components/sections/HeroSection/ngopi-gate.css`, composite-only pulse + Base UI `NgopiWhisperDialog` fading/scaling cleanly with `prefers-reduced-motion: reduce` fallback) or signed per-slug invite URLs (`?k=`).

## Do's and Don'ts

### Do:
- **Do** preserve `animate-hover`, `group-animate-hover`, and `group-back-hover` using Tailwind's `translate` utilities (`translate-y-0 hover:-translate-y-0.5 active:translate-y-px transition-transform ease-silky`).
- **Do** keep `.cta-button` on `@apply transition` so background color and hover lift animate smoothly together.
- **Do** keep the homepage calm and uncluttered — one primary CTA plus quiet `View Resume ↗` in Hero, clean emerald cards in *Selected Projects*, and generous white space.
- **Do** preserve per-item `reveal-in` stagger (`70ms` slots), GSAP `.reveal-on-scroll`, `html { scrollbar-gutter: stable }` (with `@media print` reset to `auto`), and `prefers-reduced-motion: reduce`.
- **Do** preserve the Hero's three emerald highlights (`<GreenText>Hi</GreenText>`, `<GreenText>Rahmat</GreenText>`, `Frontend <GreenText>Dev</GreenText>eloper`) as the subliminal **`Hi · Rahmat · Dev`** callback to `<HiRahmat.Dev/>`, carrying `AI Orchestrator` in the subtitle.

### Don't:
- Don't add permanent zoom badges or icons over article images, and don't animate `width`/`height`/`top`/`left` in the gallery morph (transform + opacity only).
- **Don't** mix CSS `translate` (`translate-y-0` / `active:translate-y-px`) with `transform: translateY(...)` inside hover utilities, or gate `animate-hover` behind `@media (hover: hover) and (pointer: fine)` (which disables hover on Windows/hybrid pointer devices).
- **Don't** combine `animate-hover` with `transition-colors` on the same element (it overrides `transition-transform` and kills the silky lift).
- **Don't** add filter tabs with counters, multi-badge card grids, tech-stack chip walls, or extra navbar pills onto the homepage without explicit approval.
- **Don't** remove `<hirahmat.dev/>`, introduce competing accent hues on the public site, or leak Studio styles onto public pages.
