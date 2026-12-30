# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** Engineering leads, founders, product teams, and prospective collaborators (English and Indonesian) evaluating Rahmat's craft in frontend engineering and multi-agent AI orchestration.
- **Secondary:** Fellow developers reading bilingual technical articles (*Project Journal* / *Jurnal Proyek* & *Blog*), reviewing or printing the native `/resume`, or trying interactive web experiments in `/labs` (such as *Muraja'ah at-Taisir*).
- **Internal operator:** Rahmat himself managing bilingual articles, projects, resume data, and first-party site analytics (`Statistik`) online via `studio.hirahmat.dev`.

## Product Purpose

`hirahmat.dev` is Rahmat Hidayatullah's personal portfolio, bilingual technical journal, printable resume, interactive lab space, and repo-backed publishing studio. It exists to showcase real shipped work and interactive web craft clearly, publish long-form technical writing without third-party CMS lock-in, measure site signal privately without cookies, and open direct collaboration conversations.

## Positioning

An **AI Orchestrator with strong Frontend craft** — grounded in a calm, builder/craftsman voice with zero AI hype. Pairs open personal orchestration systems (such as multi-agent workflows and AI game localization pipelines) with high-level public outcomes from product engineering work at Kulina and NERA. English is the primary public experience (`/`), paired with natural Indonesian routes (`/id/...`).

## Operating Context

- Visitors arrive on desktop or mobile via direct links, GitHub, LinkedIn, or shared articles/labs, scanning quickly for proof of craft before reading deeper, viewing/printing `/resume`, or reaching out through `SmartContactPopover`.
- Content is authored and published through `studio.hirahmat.dev`, which commits directly to the GitHub repository (`content/`) and triggers production deploys on explicit Publish (`workflow_dispatch`), while code releases deploy via `v*` tags (`pnpm release`).
- First-party traffic and conversion events are collected without cookies via `POST /api/collect` into Cloudflare D1 (`hirahmat-analytics`) and inspected in `studio.hirahmat.dev/analytics` (`Statistik`), while Vercel Analytics and Speed Insights remain active on public and `/lab` routes.

## Capabilities and Constraints

- **EN-primary (`/`) + ID-prefixed (`/id/...`) localization:** Public routes live under `app/(main)/` (EN) and `app/(id)/` (ID) with dedicated `<html lang>`, paired `hreflang` alternates (`en`, `id`, `x-default`) via `app/lib/i18n/metadata.ts`, localized `app/sitemap.ts`, canonical `308` `/en/*` redirects, `hirahmat_locale` preference cookie routing (`307` with `Vary: Cookie`) in `proxy.ts`, and a compact `LocaleToggle` pill in desktop and mobile `Navbar` that preserves route and query string.
- **Bilingual repo-backed content (`content/`):** Published bilingual articles paired in English (`content/articles/<slug>.en.mdx`) and Indonesian (`content/articles/<slug>.mdx`), curated projects (`content/projects.json`), and bilingual resume data (`content/resume.json`) live in this public repo behind `ContentRepository` (`app/lib/content/local-mdx-repository.ts`), while the 8 private Indonesian personal notes and their media live in a dedicated private GitHub repository (`HiRahmatDev/hirahmat-notes`, configured via `NGOPI_GITHUB_REPO` + `NGOPI_GITHUB_TOKEN`, with local-dev fallback `NGOPI_LOCAL_DIR`) behind `NoteRepository` (`app/lib/content/notes.ts`) using Next.js `"use cache: remote"` (`cacheTag("ngopi")`) and instant on-demand `revalidateTag("ngopi", { expire: 0 })` from Studio without rebuilding `hirahmat.dev` (zero Notion dependency), structured so a future move to a database + object storage swaps only the adapter.
- **Curated `Selected Projects` carousel & calm Detail Dialog:** Homepage `SelectedProjectsSection` surfaces 4 curated 2026-first projects (3 personal, 1 work) on uniform emerald cards with a resting straight (`0°`) stacked preview that fans out (`-2°` / `+2°`) on hover or keyboard focus-within. Destination resolution is draft-aware: published `articleSlug` links to the article, unpublished/missing `articleSlug` falls back to `liveUrl` or opens an accessible `@base-ui/react/dialog` Project Detail Dialog showing the enlarged cover, metadata (`year · status · kind`), role, summary, outcome, and stack.
- **Native printable `/resume` & `/id/resume`:** Single-column ATS layout (`VariantClassicAts`) backed by `content/resume.json` with A4 `@media print` PDF export (`app/styles/resume-print.css`), reachable from the Hero (`View Resume ↗` / `Lihat Resume ↗`), `Navbar`, and `AboutMeSection`.
- **Unified `SmartContactPopover`:** Shared `@base-ui/react` popover across Hero, Navbar, and `ContactCTASection` offering WhatsApp (`Fastest reply` / `Respons tercepat`, routed via server `GET /api/contact/whatsapp` `307` `no-store` backed by server-only `WHATSAPP_PHONE_NUMBER` env var so the phone number stays out of static HTML, source code, and client bundles), 1-click Copy Email (with `ClipboardFallbackBox` and `sonner` toast), Email compose, and LinkedIn.
- **Hostname-isolated Studio (`studio.hirahmat.dev`):** Routed via `proxy.ts` and protected by a single-account GitHub OAuth allowlist (`HiRahmatDev`, `read:user` only) plus a server-side Fine-Grained PAT (`STUDIO_GITHUB_TOKEN`). Direct `/studio/*` hits on `hirahmat.dev` return a real 404 page (`/api/studio/*` returns 404 JSON). Includes a single-column live visual WYSIWYG `ArticleEditor` powered by Tiptap (ProseMirror) with 1:1 public article fidelity, inline title/description/cover editing, collapsible `Details` drawer, interactive `<LocalImage>`, `<LocalVideo>`, `<Callout>`, and code block views, `Visual | MDX` source toggle, and a compact `EN | ID` Base UI `Tabs` switcher — plus **Catatan** (`studio.hirahmat.dev/notes`, `NoteEditor`, and signed per-slug invite link generation for `ngopi.hirahmat.dev`), **Brain** (`studio.hirahmat.dev/brain`, master-detail Markdown reader & editor bridged via server-side `/api/studio/brain/*` to `hirahmat-brain` with optimistic version locking and `409` conflict recovery), Projects and Resume editors with unsaved-changes guards and deploy status tracking (`GET/POST /api/studio/deploy`), Media manager (2-phase XHR upload progress with instant thumbnail preview, GitHub commit feedback, Git blob `sha`-versioned private immutable thumbnail caching + `ETag`/`304`, and authenticated `206 Partial Content` byte-range proxying for `/images/*` and `/content/*` MP4/WebM previews), and `Statistik` (`studio.hirahmat.dev/analytics` + `GET /api/studio/analytics`, `TrafficChart`).
- **Secret personal notes (`ngopi.hirahmat.dev` / `#NulisAjaDulu`) + Easter-Egg gate + wildcard subdomain anti-fingerprinting:** Hostname-isolated private journal carrying the warm `#NulisAjaDulu` identity (`app/ngopi/`, isolated CSS & fonts, zero analytics/telemetry, strict `noindex, nofollow` + `private, no-store`, `robots.txt` `Disallow: /`, excluded from `sitemap.xml`). Locked by default with a real HTTP 404 on `ngopi.hirahmat.dev` (and `/ngopi/*` always 404 on public `hirahmat.dev` / `preview.hirahmat.dev`). Any unknown wildcard `*.hirahmat.dev` subdomain returns the exact same custom 404 page, security headers, `robots.txt` (`Disallow: /`), `/sitemap.xml` & `/api/*` 404 behavior, and zero telemetry as a locked `ngopi.hirahmat.dev`, enabling wildcard `*.hirahmat.dev` DNS without exposing `ngopi` in `crt.sh` or subdomain probes. Unlocked either through the quiet `Hi → Rahmat → Dev` tap/click sequence on the Hero's three existing `<GreenText>` spans (minting a short-lived HMAC-SHA256 handoff token via `POST /api/ngopi/unlock` that sets an `HttpOnly` unlock cookie at `/enter`) or per-slug HMAC invite links (`?k=<sig>`) scoped to that single note. Local dev, LAN, and Tailscale preview hosts expose `/ngopi/*` under the exact same 404 gate for end-to-end testing.
- **Cookie-less first-party analytics:** `POST /api/collect` writes to Cloudflare D1 (`hirahmat-analytics`, `app/lib/analytics/d1-repository.ts`, strict read/write timeouts) with strict Host/Origin allowlist, 4 KB payload cap, IP-only daily-salted SHA-256 rate limiting (`app/lib/analytics/rate-limit.ts`) plus Vercel WAF `60 req/60s` edge rate limit, path cardinality bounding (unknown routes bucketed to `/other`), and `DNT: 1`, `Sec-GPC: 1`, and bot/prefetch filtering. Vercel Analytics stays intact on public/lab routes.
- **Zero scrollbar layout shift:** `html { scrollbar-gutter: stable }` (reset to `auto` in `@media print`) in `app/globals.css`, plus stable gutters on dynamic vertical scroll panes in `app/studio/studio.css`.
- **Verification harness:** `.claude/skills/verify-hirahmat-dev/` verifies both the public EN/ID site (`public-site-i18n.md`) and `studio.hirahmat.dev` (auth/host isolation, articles, media, projects, resume) end-to-end against an isolated local instance.
- **Incremental refinement over full overhaul:** Keep the current live visual identity, calm spacing, and micro-motion intact; apply updates incrementally under Rahmat's direction rather than replacing the layout wholesale.
- **Archived v1:** The earlier `v0.20.1` snapshot is preserved separately at `v1.hirahmat.dev` (`docs/v1-archive.md`).
- **Open / next items (not yet implemented on `main`):** `/articles/[slug]` & `/labs` reading polish, and remaining Studio polish.

## Brand Commitments

- **Brand mark:** Always preserve `<hirahmat.dev/>`.
- **Hero subliminal callback:** Always keep `<GreenText>Hi</GreenText>, I'm <GreenText>Rahmat</GreenText>` / `<GreenText>Hi</GreenText>, saya <GreenText>Rahmat</GreenText>` paired with `Frontend <GreenText>Dev</GreenText>eloper` so the three emerald highlights echo **`Hi · Rahmat · Dev`** from `<HiRahmat.Dev/>`, carrying `AI Orchestrator` positioning in the Hero subtitle.
- **Voice:** Calm, direct, builder/craftsman tone; English primary (`/`) with natural Indonesian (`/id/...`); zero AI buzzwords or hype.
- **Work privacy boundary:** Personal projects and systems may be documented openly in detail; company/client work (NERA / Kulina) is presented at high-level public role and outcome only.

## Evidence on Hand

- `content/articles/` — Published bilingual articles (`<slug>.en.mdx` + `<slug>.mdx`) covering project journals (Kulina Ops Dashboard, Muraja'ah at-Taisir, Behind the Scene `hirahmat.dev`) and engineering blog posts (including Studio/Brain MCP migration, Agent Bridge/WebMCP, Trunk-Based Development, Next.js v16, and Git/GitHub), with outdated drafts archived as `status: "draft"`.
- `HiRahmatDev/hirahmat-notes` (private repo) — 8 migrated Indonesian personal notes (`#NulisAjaDulu`) and private media (`content/notes-media/`, served via cookie-gated `/ngopi/media/[filename]`), decoupled from the public `hirahmat.dev` repository with zero Notion dependency.
- `content/projects.json` — 4 curated bilingual featured project entries in 2026-first order (3 personal systems and 1 production operations dashboard in maintenance mode).
- `content/resume.json` — Structured bilingual (EN/ID) experience, selected systems, capabilities, and education data powering `/resume` and `/id/resume`.
- `app/lab/` — 3 live interactive experiments (`murajaah-at-taisir`, `project-aidah`, `stt-alquran`).
- `.claude/skills/verify-hirahmat-dev/` — Local verification CLI and 5 feature specs covering public site i18n and Studio CMS.
- No fabricated testimonials, client logos, or invented metrics.

## Product Principles

1. **Craft shows in restraint:** Generous whitespace, clear hierarchy, and smooth micro-interactions speak louder than dense badges or decorative chrome.
2. **Preserve what already works:** Never trade away existing tactile motion or layout clarity when adding new content or features.
3. **Own the content stack:** Keep all writing, showcase data, analytics, and publishing workflows portable and privacy-respecting.
4. **Honest builder voice:** Show real shipped systems and real trade-offs without inflated claims.

## Accessibility & Inclusion

- Semantic landmarks, keyboard focus visibility, and full respect for `prefers-reduced-motion: reduce` (CSS animations/transitions and GSAP scroll reveals fall back cleanly, plus `<noscript>` reveal failsafe).
- Clean A4 print stylesheet (`app/styles/resume-print.css`) with page-break guards and hidden site chrome on `/resume` and `/id/resume`.
- Arabic Qur'an script support (`Amiri Quran`, `dir="rtl"`) for `/lab/murajaah-at-taisir`.
- Browser privacy signals (`DNT: 1` and `Sec-GPC: 1`) respected by `POST /api/collect` without persisting data.
