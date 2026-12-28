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

<!-- impeccable:design-map -->
Name: hirahmat.dev
Colors: primary: emerald-craft #028141; secondary: calm-cobalt #0e4da0; neutral: canvas-white #ffffff; primary: emerald-hover #028845; secondary: calm-cobalt-hover #1156af (+4 more in the sidecar)
Fonts: Inter (display, headline, title, body); Overpass Mono (mono)
Type sizes: display 3rem, headline 2.25rem, title 1.25rem, body 1rem, mono 0.875rem
Spacing: gutter-mobile 24px, gutter-desktop 40px, section-gap 32px
Radius: card-media 6px, popover-row 14px, banner 20px, pill-cta 22px, card-feature 24px, pill-full 9999px
North Star: "The Crisp Craftsman's Desk"
Rules:
- The One-Accent Rule. Emerald (`#028141`) carries all primary emphasis on the public portfolio.
Elevation:
- Subtle Floating Bar (shadow-xs): Scrolled sticky navbar (bg-background/70 backdrop-blur-xs), active LocaleToggle chip, and Resume print button.
- Tactile CTA Lift (shadow-md): Primary emerald .cta-button.
- Interactive Popover (`shadow-xl`): SmartContactPopover
- Featured Card Depth (shadow-xl / shadow-2xl): Emerald project cards and their dual-image previews (delicate -4px, +2px, -0.5deg stacked echo peek behind a straight 0deg cover at rest; -2px card lift and fan-out to -10px, +6px, -2deg blurred echo + 2deg sharp cover on hover/focus-within).
Don't:
- Don't mix CSS `translate` (`translate-y-0` / `active:translate-y-px`) with `transform: translateY(...)` inside hover utilities, or gate `animate-hover` behind `@media (hover: hover) and (pointer: fine)` (which disables hover on Windows/hybrid pointer devices).
- Don't combine `animate-hover` with `transition-colors` on the same element (it overrides `transition-transform` and kills the silky lift).
- Don't add filter tabs with counters, multi-badge card grids, tech-stack chip walls, or extra navbar pills onto the homepage without explicit approval.
- Don't remove `<hirahmat.dev/>`, introduce competing accent hues on the public site, or leak Studio styles onto public pages.
Do:
- Do preserve `animate-hover`, `group-animate-hover`, and `group-back-hover` using Tailwind's `translate` utilities (`translate-y-0 hover:-translate-y-0.5 active:translate-y-px transition-transform ease-silky`).
- Do keep `.cta-button` on `@apply transition` so background color and hover lift animate smoothly together.
- Do keep the article gallery calm: quiet `.gallery-trigger` buttons only and FLIP morph on `transform` + `opacity`.
- (+3 more)
Components (11): Studio Workspace (`studio.hirahmat.dev`), Secret Notes (`ngopi.hirahmat.dev` & Easter-Egg Gate), Primary CTA Button, Smart Contact Popover, Locale Toggle Pill, White Outline Button, Adaptive Sticky Navbar, Featured Project Card, Project Detail Dialog, Compact Contact Banner, Article Image Gallery
Map: app/styles/utilities.css
Map: app/styles/resume-print.css
Map: app/globals.css
Map: app/studio/studio.css
Map: app/ngopi/ngopi.css
Map: app/(main)/components/sections/HeroSection/ngopi-gate.css
Map: app/(main)/components/HorizontalCarouselControls.tsx
Map: app/(main)/components/horizontal-carousel.css
Map: app/(main)/components/sections/SelectedProjectsSection/selected-projects.css
Map: app/(main)/components/sections/SelectedProjectsSection/SelectedProjectCards.tsx
Map: app/(main)/components/sections/SelectedBlogSection/SelectedBlogsList.tsx
Map: app/components/article-gallery/GalleryLightbox.tsx
Map: app/components/article-gallery/gallery-lightbox.css
Map: app/components/LocalVideoPlayer.tsx
Map: app/lib/article-gallery.ts
Map: app/studio/components/ArticleEditor.tsx
Map: app/studio/components/MediaPickerModal.tsx
Map: app/studio/components/editor/LocalVideoView.tsx
Map: app/studio/components/NoteEditor.tsx
Map: app/studio/brain/page.tsx
Map: app/(main)/components/cta/cta-popover.css
Map: content/resume.json
Map: app/studio/analytics/page.tsx
Full: .impeccable/design-full.md (read a section when you need its detail)
