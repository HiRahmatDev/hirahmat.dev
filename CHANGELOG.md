# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.32.1] - 2027-01-01

### Fixed

- Derived the footer copyright year range automatically from build-time `NEXT_PUBLIC_BUILD_YEAR` with post-hydration client year synchronization (`2025–present`) so new-year rollovers update without requiring a rebuild or causing hydration mismatches

## [0.32.0] - 2026-12-29

### Changed

- Migrated `ngopi.hirahmat.dev` private notes and media storage to a dedicated private GitHub repository (`NGOPI_GITHUB_REPO` + `NGOPI_GITHUB_TOKEN`, with `NGOPI_LOCAL_DIR` local-dev fallback), backed by Next.js 16 `"use cache: remote"` (`cacheTag("ngopi")`) and instant on-demand `revalidateTag("ngopi", { expire: 0 })` from Studio without triggering site rebuilds
- Externalized WhatsApp contact redirect phone number (`WHATSAPP_PHONE_NUMBER`) and Brain proxy upstream origin (`BRAIN_UPSTREAM_ORIGIN`) to server-only environment variables with fail-closed `503` responses when unconfigured, plus SSRF/HTTPS hardening on `buildBrainUpstreamUrl` and strict magic-byte MIME validation on `/ngopi/media/[filename]`
- Replaced machine-specific local home directory paths in repository agent/verification docs with portable `$HOME` guidance and documented new environment variables in `.env.example`

## [0.31.0] - 2026-12-28

### Added

- Refreshed 2026 `Selected Projects` carousel with interactive Base UI `ProjectDetailDialog`, subtle idle stacked echo peek + hover/focus-within fan-out and card lift, and dedicated `16:10` (`1600×1000`) Studio & Brain MCP cover (`hirahmat-dev-studio-brain-mcp-cover.webp`)
- Unified horizontal carousel scroll arrows (`HorizontalCarouselControls.tsx`) across Selected Projects and Blog with Blog-aligned edge positioning (`left-0 -translate-x-1/2`, `right-0 translate-x-1/2`), smart `canScrollLeft`/`canScrollRight` 150ms edge-hide, `onClick`, `focus-visible`, and `prefers-reduced-motion` support
- Progressive 7-stop `ease-out` CSS `mask-image` edge fades (`horizontal-carousel.css`, `useHorizontalScrollBounds.ts`, `horizontal-scroll.ts`) on Selected Projects, Blog, and `GalleryLightbox` thumbnail strip (`gallery-lightbox.css`) — zero Mach banding, zero React re-renders per scroll frame, desktop + mobile
- Keyboard `ArrowUp` / `ArrowDown` zoom shortcuts in `GalleryLightbox` (with updated `(+ / ↑)` and `(- / ↓)` tooltips, zero extra buttons)
- `vercel.json` with `"git": { "deploymentEnabled": false }` so Git branch pushes act purely as remote backups without triggering Vercel auto-deployments

### Changed

- Aligned the `/resume` back button (`ResumeView.tsx`) 1:1 with the article detail back button (`ArticleDetailView.tsx`)
- Unified Landing Page secondary CTA (`View Resume` / `Lihat Resume`) and `About Me` section (metadata `<dl>`, `Download CV` CTA with `ArrowUpRight`, and `01`–`04` journey numbers with `tabular-nums`) onto primary `Inter` sans typography

## [0.30.2] - 2026-12-26

### Changed

- Redesigned the Visual 3 HiRahmat Brain MCP explainer MP4 (`migrasi-notion-ke-cms-brain-mcp-flow.mp4`) and matching static poster WebP to mobile-friendly `4:3` (`1280×960`, pure content with top header chrome removed, enlarged edge-to-edge layout + 2×2 poster grid) and slowed pacing to `18.0s` (`4.5s`/beat with calmer transitions and longer reading holds)

## [0.30.1] - 2026-12-26

### Added

- 4-beat `1600×900` 30fps H.264 `+faststart` motion graphics explainer MP4 (`migrasi-notion-ke-cms-brain-mcp-flow.mp4`) and matching `1600×900` 4-stage static poster WebP for the HiRahmat Brain 1-door MCP workflow diagram, while reverting the 2-column workflow comparison visual to static WebP and removing the unused comparison MP4

### Fixed

- Studio Visual Editor media node scroll-snap and inconsistent controls toggle in `LocalImageView` and `LocalVideoView`: unified visibility on `controlsOpen`, prevented ProseMirror focus/scroll jumps via `onMouseDown` `preventDefault` and non-drag `stopEvent` in `extensions.ts`, added outside-click and `Escape` dismissal (preserving open dialogs), and kept `Alt` input caret position intact during edits

## [0.30.0] - 2026-12-26

### Added

- Local looping video embed support (`<LocalVideo />`) across MDX parsing (`isSafeVideoSrc` restricted to `/images/*.{mp4,webm}` & `/content/*.{mp4,webm}`, linear-time parser), public `<LocalVideoPlayer />` (`autoPlay loop muted playsInline`, viewport-aware `IntersectionObserver`, `prefers-reduced-motion: reduce` fallback to static `poster`, excluded from `ArticleGallery`, zero Studio bundle overhead), lossless Tiptap Studio node (`LocalVideoView` with strict attr validation), and RFC 7233 single byte-range (`200`/`206`/`416`) + magic-byte ISO-BMFF/WebM validation in `GET /api/studio/media/raw`
- Transparent 2-phase upload progress in Studio `MediaPickerModal` (`XMLHttpRequest` `0–100%` file upload progress transitioning to `Saving to GitHub…` commit status, instant local object-URL thumbnail preview, and modal/grid lock during active uploads)
- Content-addressed `sha` thumbnail caching for Studio media (`GET /api/studio/media` exposes Git blob `sha`, `toStudioPreviewSrc` appends `?v=<sha>` for 40-char hex SHAs, and `GET /api/studio/media/raw` returns `ETag`/`304` + `Cache-Control: private, max-age=31536000, immutable` on exact Git blob SHA-1 match without `proxy.ts` clobbering the header)

## [0.29.1] - 2026-12-25

### Fixed

- Pointed the `Back to Home` CTA in `app/global-not-found.tsx` to the absolute apex URL (`https://hirahmat.dev`) so 404 pages on unknown wildcard subdomains (`*.hirahmat.dev`) and locked `ngopi.hirahmat.dev` return visitors to the main site instead of looping back to the same subdomain's 404, while keeping `(main)` and `(id)` 404 links relative

## [0.29.0] - 2026-12-25

### Added

- Secret personal notes space at `ngopi.hirahmat.dev` (`#NulisAjaDulu`) migrating all 8 posts from `rahmat-hidayatullah` into local MDX (`content/notes/*.mdx`, zero Notion dependency) with cookie-gated WebP media (`content/notes-media/` via `/ngopi/media/[filename]`), safe `<YouTube />` embed support, `noindex, nofollow`, `robots.txt: Disallow: /`, and zero public analytics
- Subliminal `Hi → Rahmat → Dev` Easter-Egg gate on `HeroSection` (zero added visual controls on the homepage) issuing a 5-minute signed HMAC-SHA256 handoff token into a 30-day host-only `HttpOnly` unlock cookie, plus per-slug HMAC invite links (`?k=`) scoped strictly to the invited note
- Wildcard unknown subdomain (`*.hirahmat.dev`) custom `404` handling in `proxy.ts` with 100% response, header, and `robots.txt` anti-fingerprinting parity against locked `ngopi.hirahmat.dev`
- Studio `Catatan` (`/studio/notes`) CRUD with Tiptap WYSIWYG editor, isolated `scope="ngopi"` media uploads, and one-click per-note invite link generator
- Studio `Brain` (`/studio/brain`) memory viewer and lightweight editor backed by `hirahmat-brain` (`/internal/memories` via `STUDIO_BRAIN_API_TOKEN`) with `Preview | Raw` Markdown rendering, tag/search filtering, and `expected_version` optimistic locking, plus a balanced 3×2 mobile Studio navigation bar

## [0.28.1] - 2026-12-25

### Added

- First-party analytics support for `?utm_source=` and `?ref=` query parameters with alias normalization (`ig`/`instagram`, `li`/`linkedin`, `wa`/`whatsapp`, `tg`/`telegram`, `x`/`twitter`, `gh`/`github`, `yt`/`youtube`, `threads`, `tiktok`, `fb`, `dc`/`discord`, `cv`/`resume`, `email`, etc.) plus clean custom slugs so visits from in-app browsers that strip `document.referrer` still attribute accurately in Studio Analytics

## [0.28.0] - 2026-12-25

### Added

- Auto-Gallery Image Previewer on `/articles/[slug]` and `/id/articles/[slug]`: automatically collects the article cover and all inline `<LocalImage>` items in reading order without changing any MDX files
- Fullscreen `@base-ui/react` lightbox with FLIP shared-element morph (`transform` + `opacity`), centered thumbnail filmstrip with emerald active ring, `Overpass Mono` counter, `alt` caption that fades during zoom, keyboard navigation (`←`/`→`/`Home`/`End`/`+`/`-`/`0`/`Esc`), zoom & pan, and 1:1 touch swipe/pinch/drag-to-dismiss gestures while keeping Studio `previewMode` untouched

## [0.27.5] - 2026-12-24

### Fixed

- Added `data-nosnippet` on `ContactCTASection` so Google Search snippets no longer pull footer CTA copy on `/labs` and `/articles`
- Expanded `/articles`, `/id/articles`, `/labs`, and `/id/labs` meta descriptions (~149–154 chars) to prevent search engines from replacing overly short descriptions with body text
- Added host-aware `app/robots.ts` (`Allow: /` + `Sitemap: https://hirahmat.dev/sitemap.xml` on `hirahmat.dev`; `Disallow: /` on `preview`, `studio`, and `brain` hosts)

## [0.27.4] - 2026-12-24

### Added

- Read-only server-to-server Bearer token authentication (`STUDIO_BRAIN_API_TOKEN`) scoped strictly to `GET /api/studio/analytics` on `studio.hirahmat.dev` so `hirahmat-brain` MCP can expose site statistics without loosening Studio session auth or host isolation

## [0.27.3] - 2026-12-24

### Fixed

- Resolved `/images/*` previews in `studio.hirahmat.dev` through the authenticated `/api/studio/media/raw` GitHub proxy (matching `/content/*` behavior) so newly committed draft images under `public/images/` render immediately in Studio Visual, Cover preview, and Media Picker before a production deploy

## [0.27.2] - 2026-12-24

### Added

- Dedicated `brain.hirahmat.dev` host proxy in `proxy.ts` (`app/lib/brain-host.ts`) forwarding MCP and OAuth traffic to the private `hirahmat-brain` Cloudflare Worker with `x-brain-public-origin: https://brain.hirahmat.dev`, leaving public `hirahmat.dev` pages and `studio.hirahmat.dev` untouched

## [0.27.1] - 2026-12-23

### Changed

- Enabled AVIF + WebP optimization (`formats: ["image/avif", "image/webp"]`) and 31-day `minimumCacheTTL` in `next.config.ts`
- Tuned responsive `sizes`, `quality`, and `fetchPriority` across homepage Hero, Selected Projects (`q=25` → `q=80`), Latest Articles (`q=10` → `q=80`), `/articles`, `/articles/[slug]` cover + inline `<LocalImage>`, and `/labs` for faster loads with sharper visuals
- Converted 6 oversized opaque source PNGs (`12.4 MB` → `1.1 MB` at full original pixel dimensions) to visually lossless WebP/JPEG (`mengenal-git.jpg` for OpenGraph compatibility) and updated bilingual MDX references

## [0.26.4] - 2026-12-22

### Added

- Analytics-free production mirror host support for `preview.hirahmat.dev`: attaches `X-Robots-Tag: noindex, nofollow` across pages and redirects on preview hosts, skips mounting first-party D1 `<AnalyticsTracker />` and Vercel `<Analytics />` / `<SpeedInsights />` via `<PublicTelemetry />`, and explicitly rejects preview hosts at `POST /api/collect` while keeping `/studio` blocked (`404`) and `hirahmat.dev` static generation & SEO untouched

## [0.26.3] - 2026-12-22

### Added

- Standalone PWA support isolated strictly to `studio.hirahmat.dev` (`manifest.webmanifest` with `display: "standalone"`, `start_url: "/"`, `scope: "/"`, crisp emerald `H` PNG icons in `192×192`, `512×512`, `maskable`, and `180×180` Apple Touch Icon, `appleWebApp` metadata, `#ffffff` status bar theme color, and `interactive-widget=resizes-content` viewport handling)

## [0.26.2] - 2026-12-22

### Fixed

- Made Studio `ArticleEditor` `<article>` canvas bleed edge-to-edge on narrow mobile viewports (`< sm`) with exact `px-6` (`24px`) horizontal padding matching published `.container` / `.container-for-reading` 1:1 without double inset

## [0.26.1] - 2026-12-20

### Changed

- Restored full `max-w-7xl` Studio chrome width on `ArticleEditor` (top action bar, status banners, collapsible `Details` panel, card container, and sticky formatting toolbar) so only the live article header, cover, and prose column stay centered at `780px` reading width

## [0.26.0] - 2026-12-20

### Added

- Upgraded `studio.hirahmat.dev` `ArticleEditor` to a single-column live Tiptap/ProseMirror WYSIWYG document canvas (`max-w-[780px]`) matching public article typography 1:1, with sticky single-row formatting toolbar, floating selection bubble menu, collapsible `Details` drawer, inline cover controls, and interactive NodeViews for `<LocalImage>`, `<Callout>`, and syntax-tagged code blocks
- Bidirectional pure-TypeScript MDX ↔ Tiptap JSON converter (`app/lib/studio/mdx-tiptap.ts`) with variable-length backtick code fences, safe JSX attribute entity round-tripping, lossy-MDX auto-guard (`Visual | MDX` lock + amber notice), zero Tiptap footprint on public routes, and WYSIWYG `<InlineMarkdown />` rendering for blurred article Title & Description fields

## [0.25.1] - 2026-12-20

### Security

- Upgraded `next` and `eslint-config-next` (`16.3.1` → `16.5.3`), `react` and `react-dom` (`19.2.8` → `19.3.1`), and `serialize-javascript` (`7.0.2` → `7.1.5`)
- Refreshed production transitive dependencies (`sharp@0.35.6`, `zod@4.6.7`, `source-map-js@1.3.0`, `browserslist@4.29.6`, `semver`, `baseline-browser-mapping`, `@babel/core`) bringing `pnpm audit --prod` to zero known vulnerabilities

### Changed

- Updated safe minor/patch runtime and tooling packages (`tailwindcss@4.3.5`, `eslint@10.17.0`, `@base-ui/react@1.10.0`, `gsap@3.15.1`, `swr@2.5.1`, `tailwind-merge@3.7.3`) and aligned Next.js 16.5 / React 19.3 ESLint compatibility

## [0.25.0] - 2026-12-19

### Added

- Cookie-less, privacy-first first-party analytics (`POST /api/collect` + Cloudflare D1 backend with IP-only daily salted rate limiting, path cardinality bounding, DNT/GPC & bot filtering, and strict D1 timeouts) while keeping Vercel Analytics intact
- Studio Statistik dashboard (`studio.hirahmat.dev/studio/analytics` + `GET /api/studio/analytics`) with traffic trends, top pages, referrers, and event breakdowns protected by Studio session auth

## [0.24.0] - 2026-12-19

### Added

- English translations (`<slug>.en.mdx`) for all 7 articles alongside the original Indonesian `<slug>.mdx` files, served natively on `/articles/[slug]` (EN) and `/id/articles/[slug]` (ID) with accurate `<article lang>` and paired `hreflang`/sitemap entries
- Compact `EN | ID` Base UI `Tabs` switcher in `studio.hirahmat.dev` `ArticleEditor` and bilingual `GET`/`PUT`/`DELETE /api/studio/articles/[slug]` support sharing core frontmatter metadata across both locales

## [0.23.0] - 2026-12-18

### Added

- Site-wide English-primary (`/`) and Indonesian-prefixed (`/id/...`) localization with dedicated `<html lang>`, `hreflang` alternates, localized sitemap, canonical `/en/*` redirects, and `hirahmat_locale` preference cookie routing
- Compact EN/ID toggle in the desktop and mobile Navbar preserving the active route and query string
- Calm language labels (`Indonesian` / `Written in Indonesian`) for Indonesian articles viewed on English routes
- Expanded `verify-hirahmat-dev` verification skill and feature map to cover the public site and i18n flows

## [0.22.1] - 2026-12-18

### Fixed

- Eliminated horizontal layout shift when native OS/browser scrollbars appear or disappear across public pages and `studio.hirahmat.dev` (`html { scrollbar-gutter: stable }` with `@media print` reset to `auto`, plus stable gutters on dynamic Studio scroll panes)

## [0.22.0] - 2026-12-18

### Added

- Public bilingual `/resume` page (ID/EN) backed by `content/resume.json` with a clean single-column ATS layout and A4 `@media print` PDF export
- `SmartContactPopover` (`@base-ui/react` + `sonner`) unified across Hero, Navbar, and `ContactCTASection` with WhatsApp (`Respons tercepat`), 1-click Copy Email, Email, and LinkedIn actions
- Thin server redirect route `GET /api/contact/whatsapp` (`307`, `no-store`) so the WhatsApp number stays out of static HTML and client bundles
- Quiet `Lihat Resume ↗` link in Hero and `Resume` link in Navbar

### Changed

- Updated Hero subtitle and site metadata to highlight AI Orchestrator positioning while keeping the `Hi · Rahmat · Dev` green highlight callback
- Refreshed `AboutMeSection` to an editorial sticky 2-column layout with 4 journey nodes and updated `NERA` copy, pointing `Unduh CV ↗` to `/resume`
- Updated `<CTAButton />` icon to `MessageSquare` and mobile label to `Hubungi Saya`

## [0.21.2] - 2026-12-14

### Added

- Studio deploy dirty state (`GET/POST /api/studio/deploy`) comparing `main` HEAD against the latest successful production deploy, with `Pending deploy` and `Deploying…` header indicators

### Fixed

- Allow publishing already-saved changes from Articles, Projects, and Resume without creating redundant commits, while disabling Publish when both editor and production are up to date

## [0.21.1] - 2026-12-14

### Added

- Shared `@base-ui/react` and `sonner` UI primitives (`Button`, `Input`, `Textarea`, `Label`, `Select`, `Switch`, `Tabs`, `AlertDialog`, `Dialog`, `Drawer`, `Toaster`) for `studio.hirahmat.dev`
- Dirty-state tracking and unsaved-changes guards (`beforeunload` and in-app confirmation dialogs) across Articles, Projects, and Resume editors
- Mobile-native Studio UX with `16px` mobile inputs, `>= 44px` touch targets, safe-area sticky action bars, and 1:1 swipe-to-dismiss bottom sheets

### Changed

- Simplified `studio.hirahmat.dev/login` to a minimal sign-in card with generic error copy
- Public-host `/studio/*` requests now render the standard `hirahmat.dev` 404 page while `/api/studio/*` returns 404 JSON

## [0.21.0] - 2026-12-13

### Added

- Local MDX and JSON content repository (`content/articles`, `content/projects.json`, `content/resume.json`) with custom Markdown renderer
- Online content management console at `studio.hirahmat.dev` with GitHub OAuth (`read:user`), single-repo fine-grained PAT integration, media upload, and `workflow_dispatch` publishing
- Snapshot kit for archiving the v1 site (`v1.hirahmat.dev`)

### Changed

- Migrated all published articles off Notion to repository-backed MDX files
- Scoped Vercel Analytics and Speed Insights to public and `/lab` routes only

### Removed

- `@notionhq/client` dependency and Notion API renderer

## [0.20.1] - 2026-11-07

### Changed

- Smoother UI animations that respect reduced-motion settings
- Article content shows up right on page load instead of waiting for scripts
- Faster table of contents loading on article pages

## [0.20.0] - 2026-10-10

### Added

- Labs page ("/labs")

## [0.19.0] - 2026-05-30

### Added

- Scroll controls in blog section

### Changed

- More responsive when filtering articles in "/articles" page

## [0.18.2] - 2026-04-21

### Fixed

- Selected ayah do not autofocus after button "Mulai Murajaah" or "Mulai Latihan" is clicked

## [0.18.1] - 2026-04-18

### Changed

- Better spacing in article list and article detail page
- Better layout and style of bottom sheet in "/lab/murajaah-at-taisir" page
- Set default to true (first mobile) in `useIsMobile` hooks

## [0.18.0] - 2026-04-16

### Added

- Button "Terapkan" on bottom sheet in "/lab/murajaah-at-taisir" page for better UX
- Info button in "/lab/murajaah-at-taisir" page for mobile display

### Changed

- Better spacing on bottom sheet in "/lab/murajaah-at-taisir" page

## [0.17.0] - 2026-02-23

### Added

- Add back to "/articles" page in article detail

### Changed

- Enhance hover animation of filter button in "/articles" page

## [0.16.2] - 2026-02-19

### Changed

- Enhance more fancy animation in hero landing page and more responsive for the rest

## [0.16.1] - 2026-02-18

### Changed

- Improve speed insights

## [0.16.0] - 2026-02-17

### Added

- Add entrance animation and loading skeleton in homepage
- Add entrance animation in article list page
- Add entrance animation in article detail page

### Fixed

- Fix flickering issue of surah selection in "/lab/murajaah-at-taisir" page

## [0.15.1] - 2026-02-09

### Changed

- Enhance navigation in navbar and enhance hero image
- Enhance articles page with date formatting and improved layout
- Enhance Murajaah at-Taisir page with logo and author attribution (Ust. Adi Hidayat)

### Fixed

- Fix font light not works

## [0.15.0] - 2026-02-07

### Added

- New hero image in homepage for mobile display

### Changed

- Refactor articles page structure to using streaming fetch
- Update revalidate time home, articles, and article detail pages to 1 minute
- Hide scrollbar and enhance horizontal spacing of overflow in homepage

### Fixed

- Overlapping in article detail page

## [0.14.9] - 2026-02-01

### Removed

- Entrance animation in landing page
- Smooth scrolling

### Changed

- Adjust consistent padding in murajaah-at-taisir page

## [0.14.8] - 2026-02-01

### Changed

- Update typography and spacing

## [0.14.7] - 2026-01-29

### Changed

- Upgrade Next.js to v16.1.6 with running command `pnpx @next/codemod upgrade latest`

## [0.14.6] - 2026-01-25

### Changed

- Update actions/checkout to v6 and pnpm/action-setup to v4 in github workflow file

## [0.14.5] - 2026-01-21

### Changed

- Update container max-widths and spacing for improved layout consistency

## [0.14.4] - 2026-01-17

### Changed

- Update line height for improved readability

## [0.14.3] - 2026-01-17

### Changed

- Update line height in BulletedListItem component for improved readability

### Fixed

- Remove vertical scroll in selected blogs section

## [0.14.2] - 2026-01-17

### Changed

- Adjust padding and gap in `AboutMeSection`, `SelectedBlogsList`, and `SelectedProjectsSection` for improved layout
- Adjust padding in `BottomActionBar`, `MenuButton`, and `QuranPageRenderer` components for improved layout
- Adjust padding and gap in `Callout` component for improved layout
- Update category background color in `ArticlesList` and adjust main container padding in `ArticlesPage`
- Adjust heading and paragraph styles for `Articles` and `ArticleDetail` pages
- Update font weight for `BulletedListItem` component
- Update `Navbar` component layout and adjust button font weight
- Update padding for container utility in `utilities.css`

## [0.14.1] - 2026-01-17

### Changed

- Update header font sizes and tracking for `AboutMeSection`, `SelectedBlogsHeader`, and `SectionHeader` components
- Adjust spacing and typography for various components in `NotionRenderer`

### Removed

- Remove `OrbBackground` component

## [0.14.0] - 2026-01-17

### Changed

- Update copywriting in landing page
- Update typography's font weight in landing page
- Update spacing between contents in landing page
- Update theme accent color
- Update backdrop blur effect in navbar

## [0.13.2] - 2026-01-09

### Added

- New `/lab/project-aidah` page (flagged off)

### Fixed

- CVE-2025-66478 (critical): Remote code execution via crafted RSC payload
- CVE-2025-55184 (high): DoS via malicious HTTP request causing server to hang and consume CPU
- CVE-2025-55183 (medium): Compiled Server Action source code can be exposed via malicious request
- CVE-2025-67779 (high): Incomplete fix for CVE-2025-55184 DoS via malicious RSC payload causing infinite loop

## [0.13.1] - 2025-11-23

### Changed

- Update `jsonLd` object in `app/(main)/page.tsx`

## [0.13.0] - 2025-11-23

### Added

- New `/articles` page

### Changed

- Limit selected projects/blogs to 3 and add 'See more' links
- Update category badge's style
- Update code's style

## [0.12.1] - 2025-11-22

### Added

- Images for new blog post

## [0.12.0] - 2025-11-22

### Added

- Animated gradient orb background effect to hero section
- Scroll animations to `AboutMeSection`, `SelectedBlogSection`, and `ContactCTA`

## [0.11.1] - 2025-11-22

### Added

- GitHub Actions workflow for automated Vercel deployment on tags.

## [0.11.0] - 2025-11-16

### Added

- Speech-to-text Alquran app in "/lab/stt-alquran" [#1](https://github.com/HiRahmatDev/hirahmat.dev/pull/1), [#6](https://github.com/HiRahmatDev/hirahmat.dev/pull/6)

### Changed

- Splitted layout between home (main) and lab [#5](https://github.com/HiRahmatDev/hirahmat.dev/pull/5)
- Murajaah At-Taisir Mobile UI Optimization [#7](https://github.com/HiRahmatDev/hirahmat.dev/pull/7)
- Release Murajaah At-Taisir app v0.4.0, see details in [app/lab/murajaah-at-taisir/CHANGELOG.md](app/lab/murajaah-at-taisir/CHANGELOG.md).

## [0.10.8] - 2025-11-14

### Fixed

- Duplicate ayah detection

## [0.10.7] - 2025-11-12

### Changed

- Release hotfix Murajaah At-Taisir app v0.3.2, see details in [app/lab/murajaah-at-taisir/CHANGELOG.md](app/lab/murajaah-at-taisir/CHANGELOG.md).

## [0.10.6] - 2025-11-11

### Changed

- Release Murajaah At-Taisir app v0.3.1, see details in [app/lab/murajaah-at-taisir/CHANGELOG.md](app/lab/murajaah-at-taisir/CHANGELOG.md).

## [0.10.5] - 2025-11-9

### Changed

- Release Murajaah At-Taisir app v0.3.0, see details in [app/lab/murajaah-at-taisir/CHANGELOG.md](app/lab/murajaah-at-taisir/CHANGELOG.md).

## [0.10.4] - 2025-11-8

### Fixed

- Improved ayah display logic and layout shifting in murajaah-at-taisir, with refactored code for better readability. See details in [app/lab/murajaah-at-taisir/CHANGELOG.md](app/lab/murajaah-at-taisir/CHANGELOG.md).

## [0.10.3] - 2025-11-5

### Added

- Add promotional images for murajaah-at-taisir blog and app in `public/images` to support marketing content.

## [0.10.2] - 2025-11-5

### Fixed

- Prevent unwanted scroll when navigating to ayah page in `lab/murajaah-at-taisir/layout.tsx` by passing `{ scroll: false }` to `router.replace`.

## [0.10.1] - 2025-11-4

### Fixed

- Fix ayah highlighting and ornament opacity in QuranPageRenderer for murajaah-at-taisir (see details in app/lab/murajaah-at-taisir/components/QuranPageRenderer.tsx).

## [0.10.0] - 2025-11-4

### Added

- Initial release of `murajaah-at-taisir` in `lab/murajaah-at-taisir`.  
  See details in [app/lab/murajaah-at-taisir/CHANGELOG.md](app/lab/murajaah-at-taisir/CHANGELOG.md).

### Changed

- Global styles: support Amiri Quran font for RTL in `globals.css`.
- Layout: import and apply Amiri Quran font for RTL in `layout.tsx`.
- Clean up `next.config.ts` by removing unused image remotePatterns.

## [0.9.1] - 2025-11-2

### Changed

- Update date format in `formatDate` (in `app/lib/dayjs.tsx`) to use "DD MMM YYYY" for consistency.
- Refine article detail page date display (in `app/articles/[slug]/page.tsx`): improved wording and formatting for published/updated dates.

## [0.9.0] - 2025-11-1

### Added

- Floating and parallax animation for hero section accent images using GSAP.
- Mousemove-based parallax effect for hero section accent images.

### Changed

- Refactor accent image refs and animation logic in `HeroSection` for improved interactivity and code clarity.
- Refactor GSAP animation logic in HeroSection and SectionHeader for improved readability and maintainability.
- Extract project card into its own component and added GSAP animation for image load in SelectedProjectCards.
- Updat cta-button default shadow style in `globals.css` to use `shadow-md` for consistency with hover/active states.
- Adjust heading font sizes in Notion renderer components (`Heading1`, `Heading2`, `Heading3`) for improved visual hierarchy and consistency

## [0.8.2] - 2025-10-31

### Changed

- Improve layout, typography, and styles for article, hero section, and notion renderer components

## [0.8.1] - 2025-10-31

### Added

- Images for "Next.js v16 Sudah Rilis Gan!" blog

### Changed

- Better spacing in TOC and `BulletedListItem.tsx`

## [0.8.0] - 2025-10-31

### Added

- JSON-LD schema script in landing page

### Changed

- Add hover and animation styles in TOC links
- Fix layout shrink issue in selected blog cards

## [0.7.0] - 2025-10-30

### Added

- Images for "Mengenal Git dan GitHub" blog
- Better favicon.ico, icon.ico, and apple-icon.png

### Changed

- Better style of `Callout.tsx` and `RichText.tsx` component

## [0.6.1] - 2025-10-29

### Fixed

- Remove unwanted horizontal overflow on the article detail page

## [0.6.0] - 2025-10-29

### Added

- Support articles filtering based on the running environment. New `NEXT_PUBLIC_APP_ENV` env needed.
- Image assets for the "Mengenal Git dan GitHub" blog.
- Support for Notion block renderer of type "code" with `NotionRenderer/common/CodeBlock.tsx` component.
- Support `maxWidth` attribute for <LocalImage> tag in notion.
- Local images for blog with title: "Mengenal Git dan GitHub."
- Handle rendering block type "callout" from Notion.

### Changed

- Smaller text of footer.

### Fixed

- Render titles and descriptions correctly in `SelectedBlogSection.tsx` and on the article detail page.

## [0.5.2] - 2025-10-25

### Fixed

- Correct the Notion API filter logic in `app/services/notion.ts` to properly filter by `status: "Published"` AND (`category: "Jurnal Proyek"` OR `category: "Blog"`), ensuring accurate post retrieval.

## [0.5.1] - 2025-10-25

### Fixed

- An issue where the sitemap included only selected projects. The sitemap now correctly lists all articles by using `fetchAllArticles` instead of `fetchSelectedProjects` in `app/sitemap.ts`.

## [0.5.0] - 2025-10-25

### Added

- Vercel Analytics and Speed Insights

## [0.4.1] - 2025-10-24

### Fixed

- Hero image too large
- Smooth scroll always trigger between page

## [0.4.0] - 2025-10-24

### Changed

- Upgrade to Next.js 16, React 19.2, and ESLint 9.38
- Refine ESLint and TypeScript config compatibility
- Remove Turbopack from build/dev scripts

### Added

- Improve accessibility for HeroSection images

### Removed

- Simplify date/time formatting utilities

## [0.3.0] - 2025-10-24

### Added

- Featured blog section and blog fetch API
- Internal image and GIF parsing support

### Changed

- Improve Notion content rendering and styles
- Update color palette and visual elements
- Enhance article and project metadata handling

## [0.2.0] - 2025-10-22

### Added

- Table of Contents in article detail page
- `Heading3` component for notion renderer

## [0.1.5] - 2025-10-21

### Added

- Animation with gsap in landing page

### Fixed

- OG Image for better SEO

## [0.1.4] - 2025-10-21

### Added

- sitemap.xml

### Removed

- Dark mode

## [0.1.3] - 2025-10-19

### Changed

- Add `common/Blockquote.tsx` for notion renderer

## [0.1.2] - 2025-10-19

### Changed

- Better line height and font size for article and landing page

### Fixed

- CTA in contact cta near footer can't be clicked in mobile display

## [0.1.1] - 2025-10-19

### Changed

- Update page layout and visual styles for better consistency.
- Refactore components and cleaned up code structure.

## [0.1.0] - 2025-10-17

**Initial release**

### Added

- First public version of the project.
- Core features implemented.
- Basic project setup and documentation.
