# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** Engineering leads, founders, product teams, and prospective collaborators evaluating Rahmat's craft in frontend engineering and multi-agent AI orchestration.
- **Secondary:** Fellow developers reading technical articles (*Jurnal Proyek* & *Blog*) or trying interactive web experiments in `/labs` (such as *Muraja'ah at-Taisir*).
- **Internal operator:** Rahmat himself managing articles, projects, and resume data online via `studio.hirahmat.dev`.

## Product Purpose

`hirahmat.dev` is Rahmat Hidayatullah's personal portfolio, technical journal, interactive lab space, and repo-backed publishing studio. It exists to showcase real shipped work and interactive web craft clearly, publish long-form technical writing without third-party CMS lock-in, and open direct collaboration conversations.

## Positioning

Moving from a traditional *Frontend Developer* portfolio to an **AI Orchestrator with strong Frontend craft** — grounded in a calm, builder/craftsman voice with zero AI hype. Pairs open personal orchestration systems (such as multi-agent workflows and AI game localization pipelines) with high-level public outcomes from product engineering work at Kulina and NERA.

## Operating Context

- Visitors arrive on desktop or mobile via direct links, GitHub, LinkedIn, or shared articles/labs, scanning quickly for proof of craft before reading deeper or reaching out.
- Content is authored and published through `studio.hirahmat.dev`, which commits directly to the GitHub repository (`content/`) and triggers production deploys on explicit Publish (`workflow_dispatch`), while code releases deploy via `v*` tags (`pnpm release`).

## Capabilities and Constraints

- **Repo-backed content (`content/`):** Articles (`content/articles/*.mdx`), projects (`content/projects.json`), and resume data (`content/resume.json`) sit behind a `ContentRepository` adapter (`app/lib/content/`) with zero Notion dependency, structured so a future move to a database + object storage swaps only the adapter.
- **Hostname-isolated Studio:** `studio.hirahmat.dev` is routed via `proxy.ts` and protected by a single-account GitHub OAuth allowlist (`HiRahmatDev`, `read:user` only) plus a server-side Fine-Grained PAT (`STUDIO_GITHUB_TOKEN`). Direct `/studio` hits on `hirahmat.dev` return a real 404.
- **Incremental refinement over full overhaul:** Keep the current live visual identity, calm spacing, and micro-motion intact; apply updates incrementally under Rahmat's direction rather than replacing the layout wholesale.
- **Archived v1:** The earlier `v0.20.1` snapshot is preserved separately at `v1.hirahmat.dev` (`docs/v1-archive.md`).
- **Open / planned (not yet implemented on `main`):** English/Indonesian language toggle, native in-site `/resume` view (clean best-practice A4 printable layout), and subtle CTA/brief improvements — to be introduced step by step when requested.

## Brand Commitments

- **Brand mark:** Always preserve `<hirahmat.dev/>`.
- **Voice:** Calm, direct, builder/craftsman tone; Indonesian primary on the current live site; zero AI buzzwords or hype.
- **Work privacy boundary:** Personal projects may be documented openly in detail; company/client work (NERA / Kulina) is presented at high-level public role and outcome only.

## Evidence on Hand

- `content/articles/` — 7 published MDX articles covering project journals (Kulina Ops Dashboard, Mimo AI Recruiter, Muraja'ah at-Taisir, Behind the Scene `hirahmat.dev`) and engineering blog posts.
- `content/projects.json` — 9 structured project entries (personal systems and product work).
- `content/resume.json` — Structured experience, skills, and education data.
- `app/lab/` — 3 live interactive experiments (`murajaah-at-taisir`, `project-aidah`, `stt-alquran`).
- No fabricated testimonials, client logos, or invented metrics.

## Product Principles

1. **Craft shows in restraint:** Generous whitespace, clear hierarchy, and smooth micro-interactions speak louder than dense badges or decorative chrome.
2. **Preserve what already works:** Never trade away existing tactile motion or layout clarity when adding new content or features.
3. **Own the content stack:** Keep all writing, showcase data, and publishing workflows portable inside the repository.
4. **Honest builder voice:** Show real shipped systems and real trade-offs without inflated claims.

## Accessibility & Inclusion

- Semantic landmarks, keyboard focus visibility, and full respect for `prefers-reduced-motion: reduce` (CSS animations/transitions and GSAP scroll reveals fall back cleanly, plus `<noscript>` reveal failsafe).
- Arabic Qur'an script support (`Amiri Quran`, `dir="rtl"`) for `/lab/murajaah-at-taisir`.
