<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# hirahmat.dev — Agent Guide

Personal portfolio, technical journal, interactive labs, and repo-backed Studio (`studio.hirahmat.dev`) for Rahmat Hidayatullah.

Read `PRODUCT.md` (product truth, positioning, constraints) and `DESIGN.md` (compact design map; full detail in `.impeccable/design-full.md`) before modifying any UI or copy.

## Architecture & Surfaces

- **`app/(main)/`** — Public portfolio (`hirahmat.dev`): homepage (`HeroSection`, `SelectedProjectsSection`, `AboutMeSection`, `LatestArticlesSection`, `ContactCTASection`), `/articles`, `/articles/[slug]`, `/labs`.
- **`app/studio/` + `app/api/studio/`** — Self-hosted CMS served on `studio.hirahmat.dev` via hostname routing in `proxy.ts` (requests to `/studio` on `hirahmat.dev` return a real 404). Uses GitHub OAuth (`read:user` allowlist for `HiRahmatDev`) + server-side Fine-Grained PAT (`STUDIO_GITHUB_TOKEN`). Uses `@base-ui/react` + `sonner`.
- **`app/lab/`** — Standalone interactive experiments (`/lab/murajaah-at-taisir`, `/lab/project-aidah`, `/lab/stt-alquran`). Leave `/lab/murajaah-at-taisir`'s 3 `react-aria-components` files untouched unless explicitly asked.
- **`content/` + `app/lib/content/`** — Single source of truth for content (`content/articles/*.mdx`, `content/projects.json`, `content/resume.json`) behind the `ContentRepository` adapter (`local-mdx-repository.ts`). Zero Notion dependency.
  - **Shared Editorial Voice (`hirahmat-brain`):** Before creating, editing, or polishing any article draft for `hirahmat.dev`, ALWAYS read `writing_style` and `content_strategy` from `hirahmat-brain` first (via MCP `memory_get`, or fallback `wrangler d1 execute hirahmat-brain --remote` in your local `$HOME/arsip-kerja/hirahmat-brain` checkout) so Antigravity and Gemini Cloud stay aligned on Rahmat's living voice.

## Commands & Verification

```bash
pnpm dev                    # Local dev server
pnpm lint                   # ESLint
pnpm exec tsc --noEmit      # TypeScript check
pnpm test                   # Node test runner (tests/*.test.ts)
pnpm build                  # Production build (must pass before merging/releasing)
pnpm release                # Bump version + v* tag (triggers prod deploy)
```

- Run live behavior checks using `.claude/skills/verify-hirahmat-dev/` when touching Studio or public flows.
- **Keep Impeccable docs & slop guard in sync:** any branch that adds or reshapes UI pages, components, tokens, or product surfaces must update `PRODUCT.md`, `DESIGN.md` (and `.impeccable/design-full.md`), and `.impeccable/design.json` in the same branch, pass `impeccable doctor --json` (`findings: []`), and run `impeccable detect --changed` (plus a rendered URL pass on changed routes, desktop + `--viewport 390x844` mobile, respecting `.impeccable/config.json`) with zero unresolved primary findings before merging to `main`. Do not overwrite these docs silently during unrelated code/copy fixes.

## Non-Negotiable UI & Motion Guardrails

1. **Preserve the calm, airy minimalism of `main`.** Refine incrementally; do not pile extra buttons, pill badges, filter tabs, or dense multi-badge grids onto the homepage unless explicitly requested.
2. **Never break or remove existing micro-animations:**
   - Keep `animate-hover`, `group-animate-hover`, and `group-back-hover` in `app/styles/utilities.css` using Tailwind's `translate` utilities (`translate-y-0 hover:-translate-y-0.5 active:translate-y-px transition-transform ease-silky`). Do **not** mix `translate` with `transform: translateY(...)` and do **not** gate them behind `@media (hover: hover) and (pointer: fine)` (which disables hover on hybrid/Windows setups).
   - Keep `.cta-button` in `app/styles/components.css` on `@apply transition;` (not `transition-colors`) and never pair `animate-hover` with `transition-colors` (which clobbers `transition-transform`).
   - Preserve `--ease-silky`, `--ease-glide`, staggered `.reveal-in` (`--reveal-order` 70ms slots) on article headers/TOC, and GSAP `.reveal-on-scroll` timelines.
3. **Keep `<hirahmat.dev/>` brand mark and Hero subliminal callback intact:** always keep `<GreenText>Hi</GreenText>, saya <GreenText>Rahmat</GreenText>` paired with `Frontend <GreenText>Dev</GreenText>eloper` so the three emerald highlights echo **`Hi · Rahmat · Dev`** from `<HiRahmat.Dev/>` (carry `AI Orchestrator` positioning in the Hero subtitle instead).

## Git & Release Rules

- **Trunk-based directly to `main`** (solo personal repo — work in a branch/worktree if needed, verify cleanly, then squash-merge to `main`).
- **Pure-backup branch pushes (zero auto-deploys):** `vercel.json` disables all Git auto-deploys (`git.deploymentEnabled: false`, so `0` Vercel Preview deploys / `0` GitHub Actions on branch pushes; prod deploys remain solely via `v*` tag / `workflow_dispatch`). Feature branches are always pushed to `origin` as pure backup and deleted from `origin` after merging to `main`.
- **Production deploys ONLY via `v*` tag** (`pnpm release`) or Studio Publish (`workflow_dispatch`). Pushing to `main` does not deploy. Write the `CHANGELOG.md` version heading by hand.
- **Zero AI attribution:** never add `Co-Authored-By: Claude`, `Generated with Claude Code`, or any AI attribution to commits, PRs, or code comments.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
