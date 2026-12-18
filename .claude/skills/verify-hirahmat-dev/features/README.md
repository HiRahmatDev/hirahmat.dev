# Verification map (`hirahmat.dev` & `studio.hirahmat.dev`)

This directory is the maintained behavior-level source for verifying both the public `hirahmat.dev` site (EN primary at `/` and ID at `/id/...`) and `studio.hirahmat.dev`. Read this index before driving the app, then follow the matching feature file as the literal recipe.

## Baseline preconditions

- Launch an isolated local server at `http://127.0.0.1:3147` (`--mode dev` for Studio + public routes, or `--mode start` after `pnpm build` for public-site production verification) using `.claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs launch`.
- Run `.claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs doctor --state-dir <state-dir>` and require exit `0` (`process_alive`, `repo_root_match`, `git_head_match`, `port_owned`, `public_host_isolation`, `public_home_en`, `public_home_id`, plus `unauth_session_401` and `auth_session_local_fs` in `dev` mode).
- Baseline repository content contains the 7 published MDX articles under `content/articles/`, `content/projects.json` (9 projects), `content/resume.json`, and existing images under `public/images/`.
- Save all proof artifacts outside the repository and outside `--state-dir`, such as `/tmp/verify-hirahmat-dev-proof/`.
- Never drive an instance that was not started by this verification run.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions state otherwise.
- Prefix `studio-ctl.mjs` invocations with `HOME=/Users/hirahmatdev` when Volta/Node live under `/Users/hirahmatdev` and the shell `$HOME` points elsewhere.
- Prefer ARIA roles, accessible names, and visible labels over CSS paths or pixel coordinates.
- Treat every command as literal. Keep quoted labels, slugs, and flags unchanged unless substituting your run's unique smoke suffix or proof directory.
- Run browser actions through `.claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser`.
- Run raw HTTP and header checks through `.claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs http`.
- Use unique throwaway slugs (`verify-smoke-<id>`, lowercase alphanumeric and single hyphens only) and throwaway filenames (`verify-smoke-<id>.png`) for create/upload tests, and back up `content/projects.json` or `content/resume.json` before mutating them so cleanup never clobbers real user edits.
- Never remove proof artifacts during cleanup.

## Proof and skip reporting

- Capture both the user action and the resulting state, not only the final screen.
- UI proof includes an ARIA snapshot (`*.aria.txt`) and a PNG screenshot (`*.png`) with Studio identity visible (minimalist `Studio` + `Sign in with GitHub` on login, or `Studio hirahmat.dev` + `@HiRahmatDev` + `local fs` in the shell).
- HTTP proof includes the request method/path/Host, HTTP status, relevant headers (`Location`, `Set-Cookie`, security headers), and saved response body or headers file.
- Mutation proof includes a read-only second view of the persisted change (page reload, list reopen, or separate authenticated `GET`).
- Record the feature ID and entry point used alongside each artifact.
- Report any unreachable path with the attempted command and the unmet precondition.
- Do not report a skipped live-only boundary (real GitHub OAuth callback exchange, GitHub Contents API commits, live `workflow_dispatch` deploy, or production-only HSTS/`Secure` cookie flags) as verified through local-fs mode.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with studio-ctl` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Public Site & EN/ID Localization](./public-site-i18n.md) covers EN-primary `/` and ID-prefixed `/id/...` routing, `<html lang>` and `hreflang` metadata, localized sitemap, bilingual Home & Selected Projects, `/resume` & `/id/resume` (plus `?lang=` backward compatibility), `/articles` & `/articles/[slug]` with the calm Indonesian language label in EN UI, `/labs` & `/id/labs`, `SmartContactPopover` EN/ID + WhatsApp redirect locale, EN/ID toggle persistence across reload/navigation, and existing link compatibility.
- [Studio Auth and Host Isolation](./studio-auth-and-host-isolation.md) covers public host `/studio` 404 isolation, `studio.hirahmat.dev` and localhost routing, the login screen, identity-only GitHub OAuth redirect (`scope=read:user`), allowlist enforcement, session cookie and logout, CSRF Origin enforcement, and Studio security headers.
- [Studio Articles](./studio-articles.md) covers the article list, status/search filters, creating, editing, and deleting MDX articles via UI and API, frontmatter and live Markdown preview, Save vs Publish separation in local-fs mode, and persistence verified on a second read.
- [Studio Media](./studio-media.md) covers the Media Picker modal, listing existing assets, image upload validation and size/type enforcement, the authenticated raw media proxy `/api/studio/media/raw`, and inserting media into an article.
- [Studio Projects and Resume](./studio-projects-and-resume.md) covers listing, adding, editing, reordering, deleting, and saving projects to `content/projects.json`, plus editing and saving the bilingual resume in Form and JSON modes to `content/resume.json`, with persistence verified on a second read.
