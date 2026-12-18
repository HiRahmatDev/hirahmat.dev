---
name: verify-hirahmat-dev
description: "Verify hirahmat.dev (public EN/ID site) and studio.hirahmat.dev end-to-end in an isolated local Next.js instance (EN-primary `/` & `/id/...` routes, EN/ID toggle persistence, bilingual Resume, Articles language label, Labs, SmartContactPopover, Studio host isolation, auth/CSRF/security headers, articles CRUD, media upload, projects and resume editors) with durable UI and HTTP proof."
disable-model-invocation: true
---

# Verify `hirahmat.dev` & `studio.hirahmat.dev`

This skill drives both the public `hirahmat.dev` site (EN primary at `/`, ID at `/id/...`) and the `studio.hirahmat.dev` CMS on a disposable local server, proves user-facing behavior through headless Chrome (CDP) and raw HTTP requests, and saves durable proof artifacts outside the repository.

**Scope:** Public site (`/` & `/id`, `/articles`, `/articles/[slug]`, `/labs`, `/resume`, `/id/...`, EN/ID toggle persistence, legacy link compatibility, and `SmartContactPopover`) AND `studio.hirahmat.dev` (Studio auth, host isolation, articles, media, projects, and resume).

**Environment note:** On machines where Volta and `pnpm` live under `/Users/hirahmatdev` while the shell `$HOME` points elsewhere, prefix `node` / `pnpm` commands with `HOME=/Users/hirahmatdev`. If `node_modules` is absent in a fresh worktree, install first with `HOME=/Users/hirahmatdev pnpm install --frozen-lockfile`.

## Launch

Start an isolated local server on disposable port `3147` with per-run state in `/tmp/verify-hirahmat-dev-state`:

- **Studio + public dev mode (`--mode dev`, default, `STUDIO_LOCAL_FS=true`):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs launch \
    --port 3147 \
    --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Public-site production build mode (`--mode start`, requires `HOME=/Users/hirahmatdev pnpm build` first):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs launch \
    --mode start \
    --port 3155 \
    --state-dir /tmp/verify-hirahmat-dev-prod-state
  ```

What `launch` configures and verifies before returning exit `0`:
- Refuses to start if port `3147` is already bound on `127.0.0.1`, `::1`, or any wildcard interface (`0.0.0.0` / `::`), if `--state-dir` points to an unsafe path (`/`, `$HOME`, `/tmp`, repo root/parents, or a proof directory), or if `/tmp/verify-hirahmat-dev-state/state.json` already points to a live PID.
- Generates a fresh 64-character hex `STUDIO_SESSION_SECRET` for this run only (stored mode `0600` inside `/tmp/verify-hirahmat-dev-state/state.json` with marker `tool: "verify-hirahmat-dev"`, never printed to stdout).
- Starts Next.js in development mode on `127.0.0.1:3147` in its own process group with:
  - `NODE_ENV=development`
  - `STUDIO_LOCAL_FS=true`
  - `STUDIO_SESSION_SECRET` set to the freshly generated per-run 64-hex secret
  - `STUDIO_ALLOWED_GITHUB_ID=55150659`
  - `STUDIO_ALLOWED_GITHUB_LOGIN=HiRahmatDev`
  - `STUDIO_GITHUB_CLIENT_ID=local-verify-client`
- Waits until the instance is **truly usable** (not just accepting TCP connections):
  1. `GET /studio/login` returns HTTP `200`, renders `Sign in with GitHub`, and includes `X-Robots-Tag: noindex, nofollow`.
  2. `GET /api/studio/session` with a freshly minted local-only session cookie returns HTTP `200` with `authenticated: true` and `storageMode: "local-fs"`.

To run two verifications concurrently, pass distinct `--port`, `--state-dir`, and optional `--run-id` values on every command.

## Doctor

Run this read-only check before driving any feature to confirm the running instance belongs to this checkout and is healthy:

```bash
HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs doctor \
  --state-dir /tmp/verify-hirahmat-dev-state
```

`doctor` exits `0` only when all read-only checks pass:
1. `process_alive`: recorded server PID is alive.
2. `repo_root_match`: recorded `repoRoot` matches the current working directory.
3. `git_head_match`: recorded `gitHead` is non-empty and matches `git rev-parse HEAD`.
4. `port_owned`: every PID listening on the recorded port belongs to this run's process group (`pgid`).
5. `public_host_isolation`: `GET /studio` with `Host: hirahmat.dev` returns `404`, renders the 404 page (`Page Not Found` via `app/global-not-found.tsx`), and includes `X-Robots-Tag: noindex, nofollow`.
6. `public_home_en`: `GET /` returns `200` with `<html lang="en">`.
7. `public_home_id`: `GET /id` returns `200` with `<html lang="id">`.
8. `unauth_session_401` (`dev` mode): unauthenticated `GET /api/studio/session` fails closed with `401`.
9. `auth_session_local_fs` (`dev` mode): authenticated `GET /api/studio/session` returns `200`, `authenticated: true`, `storageMode: "local-fs"`, and `user.login: "HiRahmatDev"`.

## Drive

Read [features/README.md](./features/README.md) first, then follow the recipe for the feature you are proving:

- [Public Site & EN/ID Localization](./features/public-site-i18n.md)
- [Studio Auth and Host Isolation](./features/studio-auth-and-host-isolation.md)
- [Studio Articles](./features/studio-articles.md)
- [Studio Media](./features/studio-media.md)
- [Studio Projects and Resume](./features/studio-projects-and-resume.md)

Core driving commands (all pass `--state-dir /tmp/verify-hirahmat-dev-state` when using a custom state dir):

- **Inject local browser session cookie:**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser auth --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Navigate and wait for rendered text:**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser goto /studio --wait-text "Articles & Drafts" --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Switch desktop / mobile viewport (CDP device metrics + touch emulation):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser viewport --width 390 --height 844 --mobile --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Click by ARIA role and accessible name via CDP Accessibility tree + real mouse pointer events (also supports `--selector`, `--text`, `--index`, `--timeout`):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser click --role link --name "New Article" --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Fill a labeled input/textarea, placeholder, or `--selector` (supports `--index`, `--timeout`):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser fill --label "Title" --value "Verify Smoke Article" --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Select an option (works on both native `<select>` and ARIA combobox/listbox controls):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser select --label "Category" --value "Jurnal Proyek" --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Upload an image file through a `<input type="file">` (optional `--selector`):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser upload --file /tmp/verify-smoke.png --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Send raw HTTP requests with explicit `Host`, `Origin`, `--auth`, `--json`, `--json-file`, or `--upload-file` (never auto-follows redirects):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs http GET /studio --host hirahmat.dev --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Inspect page state or evaluate an expression (`browser url`, `browser eval --expr "..."`):**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs browser url --state-dir /tmp/verify-hirahmat-dev-state
  ```
- **Snapshot before mutating shared JSON files (`content/projects.json` or `content/resume.json`) so user edits are never clobbered:**
  ```bash
  HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs backup content/projects.json --state-dir /tmp/verify-hirahmat-dev-state
  ```

## Evidence

Write all proof artifacts to a durable directory **outside the repository**, such as `/tmp/verify-hirahmat-dev-proof/` (never inside `/tmp/verify-hirahmat-dev-state/` or the git working tree).

Proof standards:
- **UI journeys:** capture both an ARIA snapshot (for example, `browser snapshot --aria --path /tmp/verify-hirahmat-dev-proof/articles/editor-saved.aria.txt`) and a PNG screenshot (for example, `browser screenshot --path /tmp/verify-hirahmat-dev-proof/articles/editor-saved.png`) showing the Studio identity (`Studio hirahmat.dev` / `@HiRahmatDev` / `local fs`, or the minimalist `Studio` + `Sign in with GitHub` card on login) and resulting state.
- **HTTP/security journeys:** save response headers (`--save-headers`) and bodies (`--save-body`) showing exact status codes, `Location` redirect URLs, `Set-Cookie` attributes, and Studio security headers.
- **Persistence proof:** after every create, edit, reorder, or upload, confirm the change through a **second read-only view** (reload the page, navigate back to the list and reopen the item, or read via a separate authenticated `GET` request). A toast or status banner alone is never sufficient proof.
- **What `STUDIO_LOCAL_FS=true` skips (must be reported honestly):**
  - Real GitHub OAuth code exchange and `/api/studio/auth/callback` user-profile round-trip against `github.com` / `api.github.com`.
  - GitHub Contents API commit creation (`commitSha` and `sha` return `"local"`, `commitUrl` is `""`; real SHA-mismatch `409` concurrency against GitHub is not exercised).
  - Real GitHub Actions `workflow_dispatch` production deploy: clicking `Publish` or `Save & Publish` in local-fs mode still writes the file locally (including `status: "published"` for articles), skips the remote dispatch (`deployed: false`), and shows the saved banner without triggering a live build.
  - Production-only `Strict-Transport-Security` header and `Secure` cookie flag (`NODE_ENV=production` only).
  - Those four boundaries can only be verified live against `https://studio.hirahmat.dev`.

## Cleanup

Stop only the server and headless Chrome PIDs started by this run, remove throwaway verification fixtures, restore any backed-up JSON files, and delete the scratch state directory — **while leaving `/tmp/verify-hirahmat-dev-proof/` intact**:

```bash
HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs cleanup \
  --state-dir /tmp/verify-hirahmat-dev-state \
  --delete-article verify-smoke-article \
  --delete-media "$UPLOADED_NAME" \
  --restore-file content/projects.json \
  --restore-file content/resume.json
```

Omit any `--delete-*` or `--restore-file` flag that was not created/touched in the run. Cleanup refuses unsafe `--state-dir` paths or directories without `state.json` marker `tool: "verify-hirahmat-dev"`, verifies PID start time and command line before signalling (never calls `killall`), refuses to delete git-tracked files or names without the `verify-smoke-` prefix, checks that the disposable port is free **before** removing the known scratch files in `--state-dir` (preserving PID info on retry), and deletes `public/content/` only when empty.

After cleanup, verify all three:
1. Proof artifacts still exist under `/tmp/verify-hirahmat-dev-proof/`.
2. Nothing is listening on `127.0.0.1:3147` (`lsof -iTCP:3147 -sTCP:LISTEN` returns empty).
3. `git status --short` shows no stray changes in `content/` or `public/content/`.

## Helpers

Both scripts under `.claude/skills/verify-hirahmat-dev/scripts/` are executable Node.js ESM CLIs with zero external npm dependencies (requires Node 22+ and local Google Chrome or Playwright-cached Chromium):

1. **`.claude/skills/verify-hirahmat-dev/scripts/mint-local-session.mjs`**
   Mints a short-lived (default 15 min, hard-capped at 1 hour) AES-256-GCM `studio_session` token matching production framing without modifying application code. Refuses to execute unless `STUDIO_LOCAL_FS=true` and `NODE_ENV !== "production"` (this environment check is a local safety rail against accidental misuse, not a security boundary against someone who already holds a production secret). Prefer invoking it indirectly through `studio-ctl.mjs session-cookie` so the per-run secret stays inside `state.json`:
   ```bash
   HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs session-cookie \
     --cookie-header \
     --state-dir /tmp/verify-hirahmat-dev-state
   ```
   Supported flags on `session-cookie` / `mint-local-session.mjs`: `--cookie-header`, `--ttl-seconds <n>`, `--github-id <id>`, `--login <login>`, `--name <name>`.

2. **`.claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs`**
   Manages the isolated Next.js dev server, read-only `doctor`, raw `http` requests (with custom `Host`/`Origin`/`Cookie` and multipart uploads), persistent headless Chrome CDP `browser` automation, pre-mutation `backup`/`restore`, and scoped `cleanup`.
   ```bash
   HOME=/Users/hirahmatdev .claude/skills/verify-hirahmat-dev/scripts/studio-ctl.mjs --help
   ```

## Feature map and upkeep

- Index and rules: [features/README.md](./features/README.md)
- Keep this skill and its feature map accurate as `studio.hirahmat.dev` changes by running `/maintain-verification-skill`.
