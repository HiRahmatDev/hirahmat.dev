#!/usr/bin/env node
/**
 * Lifecycle, HTTP, and headless Chrome CDP driver for local studio.hirahmat.dev verification.
 *
 * Zero external dependencies: uses Node 24 built-in http/net/crypto/WebSocket and
 * local Google Chrome / Playwright Chromium via Chrome DevTools Protocol.
 */

import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MINT_SCRIPT = path.join(__dirname, "mint-local-session.mjs");
const DEFAULT_PORT = 3147;
const DEFAULT_STATE_DIR =
  process.env.STUDIO_VERIFY_STATE_DIR || "/tmp/verify-hirahmat-dev-state";
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fail(message, detail) {
  const out = detail ? { ok: false, error: message, detail } : { ok: false, error: message };
  process.stderr.write(`${JSON.stringify(out, null, 2)}\n`);
  process.exit(1);
}

function printJson(obj) {
  process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
}

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  const multi = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    const isBoolFlag =
      next === undefined ||
      next.startsWith("--") ||
      [
        "auth",
        "no-origin",
        "cookie-header",
        "aria",
        "full-page",
        "gone",
        "accept-confirm",
        "dismiss-confirm",
      ].includes(key);

    if (isBoolFlag) {
      flags[key] = true;
    } else {
      flags[key] = next;
      if (!multi[key]) multi[key] = [];
      multi[key].push(next);
      i++;
    }
  }
  return { positional, flags, multi };
}

function getStateDir(flags) {
  return path.resolve(flags["state-dir"] || DEFAULT_STATE_DIR);
}

function stateFilePath(stateDir) {
  return path.join(stateDir, "state.json");
}

function readState(stateDir) {
  const file = stateFilePath(stateDir);
  if (!fs.existsSync(file)) {
    fail(`No active verification state found at ${file}. Run launch first.`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeState(stateDir, state) {
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const file = stateFilePath(stateDir);
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
}

function isProcessAlive(pid) {
  if (!pid || typeof pid !== "number") return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, "127.0.0.1");
  });
}

function getGitHead(cwd) {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function mintSessionFromState(state, extraArgs = []) {
  const out = execFileSync(process.execPath, [MINT_SCRIPT, ...extraArgs], {
    env: {
      ...process.env,
      NODE_ENV: "development",
      STUDIO_LOCAL_FS: "true",
      STUDIO_SESSION_SECRET: state.secret,
      STUDIO_ALLOWED_GITHUB_ID: state.allowedGithubId,
      STUDIO_ALLOWED_GITHUB_LOGIN: state.allowedGithubLogin,
    },
    encoding: "utf8",
  });
  return out.trim();
}

function rawHttpRequest({
  port,
  method = "GET",
  reqPath = "/",
  headers = {},
  body = null,
  timeoutMs = 15000,
}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: reqPath,
        method: method.toUpperCase(),
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            bodyBuffer: buf,
            bodyText: buf.toString("utf8"),
          });
        });
      },
    );
    req.on("timeout", () => {
      req.destroy(new Error(`HTTP request timed out after ${timeoutMs}ms`));
    });
    req.on("error", reject);
    if (body !== null && body !== undefined) {
      req.write(body);
    }
    req.end();
  });
}

async function cmdLaunch(flags) {
  const stateDir = getStateDir(flags);
  const port = Number(flags.port || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    fail(`Invalid port: ${flags.port}`);
  }

  const existingFile = stateFilePath(stateDir);
  if (fs.existsSync(existingFile)) {
    const prev = JSON.parse(fs.readFileSync(existingFile, "utf8"));
    if (isProcessAlive(prev.pid)) {
      fail(
        `A verification instance is already running for state-dir ${stateDir} (pid ${prev.pid}, port ${prev.port}). Run cleanup first.`,
      );
    }
  }

  const portFree = await isPortAvailable(port);
  if (!portFree) {
    fail(
      `Port 127.0.0.1:${port} is already in use. Refusing to double-drive an existing process. Pick another --port or stop the conflicting process.`,
    );
  }

  const repoRoot = process.cwd();
  const nextBin = path.join(repoRoot, "node_modules", "next", "dist", "bin", "next");
  if (!fs.existsSync(nextBin)) {
    fail(
      `Missing ${nextBin}. Install dependencies first (e.g. HOME=/Users/hirahmatdev pnpm install --frozen-lockfile).`,
    );
  }

  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const runId = flags["run-id"] || `run-${Date.now().toString(36)}`;
  const secret = crypto.randomBytes(32).toString("hex");
  const logFile = path.join(stateDir, "next-dev.log");
  const logFd = fs.openSync(logFile, "a", 0o600);

  const allowedGithubId = "55150659";
  const allowedGithubLogin = "HiRahmatDev";
  const clientId = "local-verify-client";

  const child = spawn(
    process.execPath,
    [nextBin, "dev", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      cwd: repoRoot,
      detached: true,
      stdio: ["ignore", logFd, logFd],
      env: {
        ...process.env,
        NODE_ENV: "development",
        STUDIO_LOCAL_FS: "true",
        STUDIO_SESSION_SECRET: secret,
        STUDIO_ALLOWED_GITHUB_ID: allowedGithubId,
        STUDIO_ALLOWED_GITHUB_LOGIN: allowedGithubLogin,
        STUDIO_GITHUB_CLIENT_ID: clientId,
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  child.unref();
  fs.closeSync(logFd);

  const state = {
    runId,
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    pid: child.pid,
    pgid: child.pid,
    repoRoot,
    gitHead: getGitHead(repoRoot),
    secret,
    allowedGithubId,
    allowedGithubLogin,
    clientId,
    logFile,
    createdAt: new Date().toISOString(),
  };
  writeState(stateDir, state);

  const deadline = Date.now() + 60_000;
  let lastReason = "waiting for server";

  while (Date.now() < deadline) {
    if (!isProcessAlive(child.pid)) {
      const logTail = fs.existsSync(logFile)
        ? fs.readFileSync(logFile, "utf8").slice(-1500)
        : "";
      fail("Next.js dev server exited prematurely during launch.", { logTail });
    }

    try {
      const loginRes = await rawHttpRequest({
        port,
        method: "GET",
        reqPath: "/studio/login",
        headers: { Host: `127.0.0.1:${port}` },
        timeoutMs: 5000,
      });

      if (
        loginRes.status === 200 &&
        loginRes.bodyText.includes("HiRahmat Studio") &&
        String(loginRes.headers["x-robots-tag"] || "").includes("noindex")
      ) {
        const cookieHeader = mintSessionFromState(state, ["--cookie-header"]);
        const sessionRes = await rawHttpRequest({
          port,
          method: "GET",
          reqPath: "/api/studio/session",
          headers: {
            Host: `127.0.0.1:${port}`,
            Cookie: cookieHeader,
          },
          timeoutMs: 5000,
        });

        if (sessionRes.status === 200) {
          const parsed = JSON.parse(sessionRes.bodyText);
          if (parsed.authenticated === true && parsed.storageMode === "local-fs") {
            printJson({
              ok: true,
              runId: state.runId,
              port: state.port,
              baseUrl: state.baseUrl,
              pid: state.pid,
              stateDir,
              logFile: state.logFile,
              gitHead: state.gitHead,
              storageMode: parsed.storageMode,
              authenticatedUser: parsed.user?.login,
            });
            return;
          }
        }
        lastReason = `session check returned HTTP ${sessionRes.status}`;
      } else {
        lastReason = `/studio/login returned HTTP ${loginRes.status}`;
      }
    } catch (err) {
      lastReason = err instanceof Error ? err.message : String(err);
    }

    await sleep(500);
  }

  // Timed out — clean up our spawned server before failing
  try {
    process.kill(-state.pgid, "SIGTERM");
  } catch {
    // ignore
  }
  const logTail = fs.existsSync(logFile)
    ? fs.readFileSync(logFile, "utf8").slice(-1500)
    : "";
  fail(`Timed out waiting for Studio server to become usable: ${lastReason}`, {
    logTail,
  });
}

async function cmdDoctor(flags) {
  const stateDir = getStateDir(flags);
  const state = readState(stateDir);
  const checks = [];

  const pidAlive = isProcessAlive(state.pid);
  checks.push({ name: "process_alive", ok: pidAlive, pid: state.pid });

  const cwd = process.cwd();
  const repoMatch = state.repoRoot === cwd;
  checks.push({ name: "repo_root_match", ok: repoMatch, expected: state.repoRoot, actual: cwd });

  const currentHead = getGitHead(cwd);
  const headMatch = !state.gitHead || currentHead === state.gitHead;
  checks.push({ name: "git_head_match", ok: headMatch, expected: state.gitHead, actual: currentHead });

  if (!pidAlive) {
    printJson({ ok: false, stateDir, baseUrl: state.baseUrl, checks });
    process.exit(1);
  }

  // 1. Public host isolation
  const pubRes = await rawHttpRequest({
    port: state.port,
    method: "GET",
    reqPath: "/studio",
    headers: { Host: "hirahmat.dev" },
  });
  const pubOk =
    pubRes.status === 404 &&
    String(pubRes.headers["x-robots-tag"] || "") === "noindex, nofollow";
  checks.push({
    name: "public_host_isolation",
    ok: pubOk,
    status: pubRes.status,
    xRobotsTag: pubRes.headers["x-robots-tag"] || null,
  });

  // 2. Unauthenticated session fails closed
  const unauthRes = await rawHttpRequest({
    port: state.port,
    method: "GET",
    reqPath: "/api/studio/session",
    headers: { Host: `127.0.0.1:${state.port}` },
  });
  checks.push({
    name: "unauth_session_401",
    ok: unauthRes.status === 401,
    status: unauthRes.status,
  });

  // 3. Authenticated local-fs session works
  const cookieHeader = mintSessionFromState(state, ["--cookie-header"]);
  const authRes = await rawHttpRequest({
    port: state.port,
    method: "GET",
    reqPath: "/api/studio/session",
    headers: {
      Host: `127.0.0.1:${state.port}`,
      Cookie: cookieHeader,
    },
  });
  let authBody = {};
  try {
    authBody = JSON.parse(authRes.bodyText);
  } catch {
    // ignore
  }
  const authOk =
    authRes.status === 200 &&
    authBody.authenticated === true &&
    authBody.storageMode === "local-fs" &&
    authBody.user?.login === state.allowedGithubLogin;
  checks.push({
    name: "auth_session_local_fs",
    ok: authOk,
    status: authRes.status,
    storageMode: authBody.storageMode || null,
    login: authBody.user?.login || null,
  });

  const allOk = checks.every((c) => c.ok);
  printJson({
    ok: allOk,
    runId: state.runId,
    baseUrl: state.baseUrl,
    port: state.port,
    pid: state.pid,
    stateDir,
    checks,
  });
  if (!allOk) process.exit(1);
}

async function cmdHttp(positional, flags, multi) {
  const [method, reqPath] = positional;
  if (!method || !reqPath) {
    fail("Usage: studio-ctl.mjs http <METHOD> <PATH> [--auth] [--host ...] [--origin ...] [--no-origin] [--json ...] [--upload-file ...]");
  }

  const stateDir = getStateDir(flags);
  const state = readState(stateDir);
  const host = flags.host || `127.0.0.1:${state.port}`;
  const headers = { Host: host };

  const upperMethod = method.toUpperCase();
  if (flags.origin) {
    headers.Origin = flags.origin;
  } else if (
    !flags["no-origin"] &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(upperMethod)
  ) {
    headers.Origin = `http://${host}`;
  }

  if (flags.auth) {
    headers.Cookie = mintSessionFromState(state, ["--cookie-header"]);
  } else if (flags.cookie) {
    headers.Cookie = flags.cookie;
  }

  for (const rawHeader of multi.header || []) {
    const idx = rawHeader.indexOf(":");
    if (idx > 0) {
      headers[rawHeader.slice(0, idx).trim()] = rawHeader.slice(idx + 1).trim();
    }
  }

  let body = null;
  if (flags["upload-file"]) {
    const filePath = path.resolve(flags["upload-file"]);
    const fileBytes = fs.readFileSync(filePath);
    const filename = flags["upload-filename"] || path.basename(filePath);
    const mime = flags["upload-mime"] || "application/octet-stream";
    const boundary = `----StudioVerifyBoundary${crypto.randomBytes(8).toString("hex")}`;
    const prefix = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`,
      "utf8",
    );
    const suffix = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
    body = Buffer.concat([prefix, fileBytes, suffix]);
    headers["Content-Type"] = `multipart/form-data; boundary=${boundary}`;
    headers["Content-Length"] = String(body.length);
  } else if (flags.json !== undefined) {
    body = Buffer.from(flags.json, "utf8");
    headers["Content-Type"] = "application/json";
    headers["Content-Length"] = String(body.length);
  } else if (flags["json-file"]) {
    body = fs.readFileSync(path.resolve(flags["json-file"]));
    headers["Content-Type"] = "application/json";
    headers["Content-Length"] = String(body.length);
  }

  const res = await rawHttpRequest({
    port: state.port,
    method: upperMethod,
    reqPath,
    headers,
    body,
  });

  if (flags["save-headers"]) {
    const outPath = path.resolve(flags["save-headers"]);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const lines = [
      `${upperMethod} ${reqPath} (Host: ${host})`,
      `HTTP ${res.status}`,
      ...Object.entries(res.headers).map(([k, v]) =>
        Array.isArray(v) ? v.map((item) => `${k}: ${item}`).join("\n") : `${k}: ${v}`,
      ),
    ];
    fs.writeFileSync(outPath, `${lines.join("\n")}\n`, "utf8");
  }

  if (flags["save-body"]) {
    const outPath = path.resolve(flags["save-body"]);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, res.bodyBuffer);
  }

  let parsedJson = null;
  const contentType = String(res.headers["content-type"] || "");
  if (contentType.includes("application/json")) {
    try {
      parsedJson = JSON.parse(res.bodyText);
    } catch {
      // ignore
    }
  }

  printJson({
    status: res.status,
    headers: res.headers,
    ...(parsedJson !== null
      ? { json: parsedJson }
      : {
          bodyLength: res.bodyBuffer.length,
          bodyPreview: contentType.startsWith("image/")
            ? `<binary ${contentType}, ${res.bodyBuffer.length} bytes>`
            : res.bodyText.slice(0, 500),
        }),
  });
}

function findChromeBinary() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  candidates.push(
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  );

  const cacheRoots = [
    path.join(os.homedir(), "Library/Caches/ms-playwright"),
    "/Users/hirahmatdev/Library/Caches/ms-playwright",
  ];
  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue;
    const dirs = fs
      .readdirSync(root)
      .filter((d) => d.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const dir of dirs) {
      candidates.push(
        path.join(
          root,
          dir,
          "chrome-mac-arm64",
          "Google Chrome for Testing.app",
          "Contents",
          "MacOS",
          "Google Chrome for Testing",
        ),
        path.join(
          root,
          dir,
          "chrome-mac",
          "Chromium.app",
          "Contents",
          "MacOS",
          "Chromium",
        ),
      );
    }
  }

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

async function ensureChromePage(stateDir, state) {
  if (state.chromePid && state.chromePort && isProcessAlive(state.chromePid)) {
    try {
      const targets = await fetch(`http://127.0.0.1:${state.chromePort}/json/list`).then((r) =>
        r.json(),
      );
      const page =
        targets.find((t) => t.id === state.chromePageId && t.webSocketDebuggerUrl) ||
        targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) {
        if (page.id !== state.chromePageId) {
          state.chromePageId = page.id;
          writeState(stateDir, state);
        }
        return page.webSocketDebuggerUrl;
      }
    } catch {
      // relaunch below
    }
  }

  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    fail("Could not locate Google Chrome or Chromium binary. Set CHROME_PATH.");
  }

  const profileDir = path.join(stateDir, "chrome-profile");
  fs.mkdirSync(profileDir, { recursive: true, mode: 0o700 });
  const chromeLog = path.join(stateDir, "chrome.log");
  const chromeLogFd = fs.openSync(chromeLog, "a", 0o600);

  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      "--window-size=1280,900",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    {
      detached: true,
      stdio: ["ignore", chromeLogFd, "pipe"],
    },
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let stderrBuf = "";
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for Chrome DevTools socket. stderr: ${stderrBuf}`));
    }, 15_000);

    proc.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      fs.writeSync(chromeLogFd, text);
      stderrBuf += text;
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early with code ${code}. stderr: ${stderrBuf}`));
    });
  });

  proc.stderr.destroy();
  proc.unref();
  fs.closeSync(chromeLogFd);

  const parsedWs = new URL(wsUrl);
  const chromePort = Number(parsedWs.port);

  const targets = await fetch(`http://127.0.0.1:${chromePort}/json/list`).then((r) => r.json());
  const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
  if (!page) {
    fail("Chrome launched but no page target was available.");
  }

  state.chromePid = proc.pid;
  state.chromePort = chromePort;
  state.chromePageId = page.id;
  writeState(stateDir, state);
  return page.webSocketDebuggerUrl;
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (err) => reject(err));
      this.ws.addEventListener("message", (event) => {
        const msg = JSON.parse(String(event.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(`CDP ${msg.error.message || JSON.stringify(msg.error)}`));
          else res(msg.result);
        } else if (msg.method && this.listeners.has(msg.method)) {
          for (const fn of this.listeners.get(msg.method)) {
            fn(msg.params);
          }
        }
      });
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalValue(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          "Browser evaluation error",
      );
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

function formatAriaTree(nodes) {
  const byId = new Map();
  for (const n of nodes) byId.set(n.nodeId, n);
  const lines = [];

  function walk(nodeId, depth) {
    const node = byId.get(nodeId);
    if (!node) return;
    const role = node.role?.value || "";
    const name = node.name?.value || "";
    const value = node.value?.value;

    const skipRole =
      node.ignored ||
      role === "none" ||
      role === "generic" ||
      role === "InlineTextBox";

    if (!skipRole && (role !== "StaticText" || name.trim())) {
      const indent = "  ".repeat(depth);
      const parts = [role];
      if (name) parts.push(JSON.stringify(name));
      if (value !== undefined && value !== "" && value !== name) {
        parts.push(`value=${JSON.stringify(value)}`);
      }
      const props = (node.properties || [])
        .filter((p) =>
          ["disabled", "checked", "selected", "expanded", "modal", "required", "readonly"].includes(
            p.name,
          ),
        )
        .filter((p) => p.value?.value === true || p.value?.value === "true")
        .map((p) => p.name);
      if (props.length > 0) parts.push(`[${props.join(", ")}]`);
      lines.push(`${indent}- ${parts.join(" ")}`);
    }

    const nextDepth = skipRole ? depth : depth + 1;
    for (const childId of node.childIds || []) {
      walk(childId, nextDepth);
    }
  }

  if (nodes.length > 0) walk(nodes[0].nodeId, 0);
  return lines.join("\n");
}

async function waitForText(cdp, text, { gone = false, timeoutMs = 10_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  const needle = String(text || "").toLowerCase();
  while (Date.now() < deadline) {
    const bodyText = await cdp.evalValue("document.body ? document.body.innerText : ''");
    const has = String(bodyText || "").toLowerCase().includes(needle);
    if (gone ? !has : has) return true;
    await sleep(150);
  }
  return false;
}

async function cmdBrowser(positional, flags) {
  const [action, arg1] = positional;
  if (!action) {
    fail(
      "Usage: studio-ctl.mjs browser <auth|clear-cookies|goto|click|fill|select|upload|wait|snapshot|screenshot|url> [args...]",
    );
  }

  const stateDir = getStateDir(flags);
  const state = readState(stateDir);
  if (!isProcessAlive(state.pid)) {
    fail("Studio server is not running. Run launch first.");
  }

  const wsUrl = await ensureChromePage(stateDir, state);
  const cdp = new CdpClient(wsUrl);
  await cdp.connect();

  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("DOM.enable");

    if (action === "auth") {
      const token = mintSessionFromState(state);
      const setRes = await cdp.send("Network.setCookie", {
        name: "studio_session",
        value: token,
        url: state.baseUrl,
        httpOnly: true,
        sameSite: "Lax",
        path: "/",
      });
      printJson({ ok: Boolean(setRes.success), url: state.baseUrl, cookie: "studio_session" });
      return;
    }

    if (action === "clear-cookies") {
      await cdp.send("Network.clearBrowserCookies");
      printJson({ ok: true, cleared: true });
      return;
    }

    if (action === "url") {
      const info = await cdp.evalValue(
        "({ url: window.location.href, title: document.title })",
      );
      printJson({ ok: true, ...info });
      return;
    }

    if (action === "goto") {
      if (!arg1) fail("Usage: studio-ctl.mjs browser goto <path-or-url> [--wait-text <text>]");
      const targetUrl = arg1.startsWith("http")
        ? arg1
        : `${state.baseUrl}${arg1.startsWith("/") ? arg1 : `/${arg1}`}`;
      const timeoutMs = Number(flags.timeout || 15_000);

      await cdp.send("Page.navigate", { url: targetUrl });
      const loadDeadline = Date.now() + timeoutMs;
      while (Date.now() < loadDeadline) {
        const ready = await cdp.evalValue("document.readyState");
        if (ready === "complete") break;
        await sleep(100);
      }

      if (flags["wait-text"]) {
        const found = await waitForText(cdp, flags["wait-text"], { timeoutMs });
        if (!found) {
          const info = await cdp.evalValue(
            "({ url: window.location.href, text: (document.body?.innerText || '').slice(0, 600) })",
          );
          fail(`Timed out waiting for text ${JSON.stringify(flags["wait-text"])}`, info);
        }
      } else {
        await sleep(300);
      }

      const info = await cdp.evalValue(
        "({ url: window.location.href, title: document.title })",
      );
      printJson({ ok: true, ...info });
      return;
    }

    if (action === "wait") {
      if (!flags.text) fail("Usage: studio-ctl.mjs browser wait --text <text> [--gone] [--timeout 10000]");
      const ok = await waitForText(cdp, flags.text, {
        gone: Boolean(flags.gone),
        timeoutMs: Number(flags.timeout || 10_000),
      });
      if (!ok) {
        const snippet = await cdp.evalValue("(document.body?.innerText || '').slice(0, 600)");
        fail(
          `Timed out waiting for text ${JSON.stringify(flags.text)} (${flags.gone ? "to disappear" : "to appear"})`,
          { snippet },
        );
      }
      printJson({ ok: true, text: flags.text, gone: Boolean(flags.gone) });
      return;
    }

    if (action === "click") {
      const role = flags.role || "";
      const name = flags.name || "";
      const text = flags.text || "";
      const selector = flags.selector || "";
      const index = Number(flags.index || 0);
      const timeoutMs = Number(flags.timeout || 10_000);

      if (!role && !text && !selector) {
        fail("click requires --role/--name, --text, or --selector");
      }

      let dialogSeen = null;
      if (flags["accept-confirm"] || flags["dismiss-confirm"]) {
        cdp.on("Page.javascriptDialogOpening", (params) => {
          dialogSeen = params.message;
          void cdp.send("Page.handleJavaScriptDialog", {
            accept: Boolean(flags["accept-confirm"]),
          });
        });
      }

      const deadline = Date.now() + timeoutMs;
      let clicked = null;
      while (Date.now() < deadline) {
        clicked = await cdp.evalValue(`(() => {
          const isVisible = (el) => {
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          };
          const accName = (el) => (
            el.getAttribute('aria-label') ||
            el.textContent ||
            el.getAttribute('title') ||
            ''
          ).replace(/\\s+/g, ' ').trim();

          const role = ${JSON.stringify(role)};
          const name = ${JSON.stringify(name)};
          const text = ${JSON.stringify(text)};
          const selector = ${JSON.stringify(selector)};
          const index = ${index};

          let candidates = [];
          if (selector) {
            candidates = Array.from(document.querySelectorAll(selector)).filter(isVisible);
          } else if (role) {
            const roleSelectors = {
              button: 'button, [role="button"], input[type="button"], input[type="submit"]',
              link: 'a[href], [role="link"]',
              checkbox: 'input[type="checkbox"], [role="checkbox"]',
              tab: '[role="tab"]',
            };
            const q = roleSelectors[role] || '[role="' + role + '"]';
            candidates = Array.from(document.querySelectorAll(q)).filter(isVisible);
            if (name) {
              const exact = candidates.filter((el) => accName(el) === name);
              candidates = exact.length > 0
                ? exact
                : candidates.filter((el) => accName(el).includes(name));
            }
          } else if (text) {
            candidates = Array.from(document.querySelectorAll('button, a, label, [role="button"], [role="link"]'))
              .filter(isVisible)
              .filter((el) => accName(el) === text || accName(el).includes(text));
          }

          const target = candidates[index];
          if (!target) return null;
          target.scrollIntoView({ block: 'center', inline: 'center' });
          target.click();
          return { tag: target.tagName.toLowerCase(), label: accName(target) };
        })()`);
        if (clicked) break;
        await sleep(150);
      }

      if (!clicked) {
        fail("Element not found for click", { role, name, text, selector, index });
      }
      await sleep(250);
      printJson({ ok: true, clicked, ...(dialogSeen ? { dialogMessage: dialogSeen } : {}) });
      return;
    }

    if (action === "fill") {
      const label = flags.label || "";
      const placeholder = flags.placeholder || "";
      const selector = flags.selector || "";
      const value = flags.value ?? "";
      const index = Number(flags.index || 0);
      const timeoutMs = Number(flags.timeout || 10_000);

      if (!label && !placeholder && !selector) {
        fail("fill requires --label, --placeholder, or --selector");
      }

      const deadline = Date.now() + timeoutMs;
      let filled = null;
      while (Date.now() < deadline) {
        filled = await cdp.evalValue(`(() => {
          const isVisible = (el) => {
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          };
          const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
          const label = ${JSON.stringify(label)};
          const placeholder = ${JSON.stringify(placeholder)};
          const selector = ${JSON.stringify(selector)};
          const value = ${JSON.stringify(value)};
          const index = ${index};

          let candidates = [];
          if (selector) {
            candidates = Array.from(document.querySelectorAll(selector)).filter(isVisible);
          } else if (placeholder) {
            candidates = Array.from(document.querySelectorAll('input, textarea')).filter(
              (el) => isVisible(el) && norm(el.getAttribute('placeholder')).includes(placeholder)
            );
          } else if (label) {
            const labels = Array.from(document.querySelectorAll('label')).filter(
              (l) => isVisible(l) && (norm(l.textContent) === label || norm(l.textContent).includes(label))
            );
            for (const l of labels) {
              if (l.htmlFor) {
                const byId = document.getElementById(l.htmlFor);
                if (byId && isVisible(byId)) candidates.push(byId);
              }
              const nested = l.querySelector('input, textarea');
              if (nested && isVisible(nested)) candidates.push(nested);
              if (l.parentElement) {
                const sibling = l.parentElement.querySelector('input:not([type="checkbox"]):not([type="file"]), textarea');
                if (sibling && isVisible(sibling)) candidates.push(sibling);
              }
            }
            if (candidates.length === 0) {
              candidates = Array.from(document.querySelectorAll('input, textarea')).filter(
                (el) => isVisible(el) && norm(el.getAttribute('aria-label')).includes(label)
              );
            }
          }

          const unique = Array.from(new Set(candidates));
          const target = unique[index];
          if (!target) return null;

          target.focus();
          const proto = target.tagName === 'TEXTAREA'
            ? window.HTMLTextAreaElement.prototype
            : window.HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
          if (setter) setter.call(target, value);
          else target.value = value;

          target.dispatchEvent(new Event('input', { bubbles: true }));
          target.dispatchEvent(new Event('change', { bubbles: true }));
          return { tag: target.tagName.toLowerCase(), value: target.value };
        })()`);
        if (filled) break;
        await sleep(150);
      }

      if (!filled) {
        fail("Input not found for fill", { label, placeholder, selector, index });
      }
      printJson({ ok: true, filled });
      return;
    }

    if (action === "select") {
      const label = flags.label || "";
      const selector = flags.selector || "";
      const value = flags.value ?? "";
      const timeoutMs = Number(flags.timeout || 10_000);

      if (!label && !selector) fail("select requires --label or --selector");

      const deadline = Date.now() + timeoutMs;
      let selected = null;
      while (Date.now() < deadline) {
        selected = await cdp.evalValue(`(() => {
          const isVisible = (el) => {
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          };
          const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
          const label = ${JSON.stringify(label)};
          const selector = ${JSON.stringify(selector)};
          const value = ${JSON.stringify(value)};

          let target = null;
          if (selector) {
            target = Array.from(document.querySelectorAll(selector)).find(isVisible) || null;
          } else {
            const l = Array.from(document.querySelectorAll('label')).find(
              (el) => isVisible(el) && (norm(el.textContent) === label || norm(el.textContent).includes(label))
            );
            if (l?.parentElement) {
              target = l.parentElement.querySelector('select');
            }
          }
          if (!target) return null;
          const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
          if (setter) setter.call(target, value);
          else target.value = value;
          target.dispatchEvent(new Event('change', { bubbles: true }));
          return { value: target.value };
        })()`);
        if (selected) break;
        await sleep(150);
      }

      if (!selected) fail("Select element not found", { label, selector });
      printJson({ ok: true, selected });
      return;
    }

    if (action === "upload") {
      if (!flags.file) fail("Usage: studio-ctl.mjs browser upload --file <abs-path> [--selector <css>]");
      const absFile = path.resolve(flags.file);
      if (!fs.existsSync(absFile)) fail(`File does not exist: ${absFile}`);
      const selector = flags.selector || 'input[type="file"]';

      const doc = await cdp.send("DOM.getDocument", { depth: -1 });
      const found = await cdp.send("DOM.querySelector", {
        nodeId: doc.root.nodeId,
        selector,
      });
      if (!found.nodeId) fail(`File input not found for selector: ${selector}`);
      await cdp.send("DOM.setFileInputFiles", {
        nodeId: found.nodeId,
        files: [absFile],
      });
      await sleep(500);
      printJson({ ok: true, uploaded: absFile, selector });
      return;
    }

    if (action === "snapshot") {
      if (!flags.path) fail("Usage: studio-ctl.mjs browser snapshot --aria --path <file>");
      const outPath = path.resolve(flags.path);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      await cdp.send("Accessibility.enable");
      const [tree, pageInfo] = await Promise.all([
        cdp.send("Accessibility.getFullAXTree"),
        cdp.evalValue("({ url: window.location.href, title: document.title })"),
      ]);
      const header = [
        `URL: ${pageInfo.url}`,
        `Title: ${pageInfo.title}`,
        `CapturedAt: ${new Date().toISOString()}`,
        "---",
      ].join("\n");
      const content = `${header}\n${formatAriaTree(tree.nodes || [])}\n`;
      fs.writeFileSync(outPath, content, "utf8");
      printJson({
        ok: true,
        path: outPath,
        url: pageInfo.url,
        title: pageInfo.title,
        nodeCount: (tree.nodes || []).length,
      });
      return;
    }

    if (action === "screenshot") {
      if (!flags.path) fail("Usage: studio-ctl.mjs browser screenshot --path <file> [--full-page]");
      const outPath = path.resolve(flags.path);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      const shot = await cdp.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: Boolean(flags["full-page"]),
      });
      const buf = Buffer.from(shot.data, "base64");
      fs.writeFileSync(outPath, buf);
      const pageInfo = await cdp.evalValue("({ url: window.location.href, title: document.title })");
      printJson({
        ok: true,
        path: outPath,
        bytes: buf.length,
        url: pageInfo.url,
        title: pageInfo.title,
      });
      return;
    }

    if (action === "eval") {
      if (!flags.expr) fail("Usage: studio-ctl.mjs browser eval --expr <js>");
      const value = await cdp.evalValue(flags.expr);
      printJson({ ok: true, value });
      return;
    }

    fail(`Unknown browser action: ${action}`);
  } finally {
    cdp.close();
  }
}

function cmdBackup(positional, flags) {
  const [relPath] = positional;
  if (!relPath) fail("Usage: studio-ctl.mjs backup <repo-relative-path>");
  const stateDir = getStateDir(flags);
  const state = readState(stateDir);
  const absSrc = path.resolve(state.repoRoot, relPath);
  if (!absSrc.startsWith(path.resolve(state.repoRoot) + path.sep)) {
    fail("Backup path must stay inside repository root.");
  }
  const dest = path.join(stateDir, "backups", relPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
  if (!fs.existsSync(dest)) {
    fs.copyFileSync(absSrc, dest);
  }
  printJson({ ok: true, backedUp: relPath, backupPath: dest });
}

function cmdRestore(positional, flags) {
  const [relPath] = positional;
  if (!relPath) fail("Usage: studio-ctl.mjs restore <repo-relative-path>");
  const stateDir = getStateDir(flags);
  const state = readState(stateDir);
  const absDest = path.resolve(state.repoRoot, relPath);
  const backupPath = path.join(stateDir, "backups", relPath);
  if (!fs.existsSync(backupPath)) {
    fail(`No backup recorded for ${relPath} at ${backupPath}`);
  }
  fs.copyFileSync(backupPath, absDest);
  printJson({ ok: true, restored: relPath });
}

async function terminateProcessGroup(pid, pgid) {
  if (!isProcessAlive(pid)) return;
  try {
    process.kill(pgid ? -pgid : pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      return;
    }
  }

  const deadline = Date.now() + 4000;
  while (Date.now() < deadline && isProcessAlive(pid)) {
    await sleep(100);
  }
  if (isProcessAlive(pid)) {
    try {
      process.kill(pgid ? -pgid : pid, "SIGKILL");
    } catch {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        // ignore
      }
    }
    await sleep(200);
  }
}

async function cmdCleanup(flags, multi) {
  const stateDir = getStateDir(flags);
  const file = stateFilePath(stateDir);
  const summary = {
    ok: true,
    stateDir,
    stoppedServerPid: null,
    stoppedChromePid: null,
    deletedArticles: [],
    deletedMedia: [],
    restoredFiles: [],
    removedStateDir: false,
  };

  let state = null;
  if (fs.existsSync(file)) {
    state = JSON.parse(fs.readFileSync(file, "utf8"));
  }
  const repoRoot = state?.repoRoot || process.cwd();

  // 1. Stop headless Chrome started by this run
  if (state?.chromePid) {
    await terminateProcessGroup(state.chromePid, state.chromePid);
    summary.stoppedChromePid = state.chromePid;
  }

  // 2. Stop Next.js server process group started by this run
  if (state?.pid) {
    await terminateProcessGroup(state.pid, state.pgid || state.pid);
    summary.stoppedServerPid = state.pid;
  }

  // 3. Delete explicitly listed throwaway articles
  for (const slug of multi["delete-article"] || []) {
    if (!SLUG_PATTERN.test(slug)) {
      fail(`Refusing to delete invalid slug: ${slug}`);
    }
    const mdxPath = path.join(repoRoot, "content", "articles", `${slug}.mdx`);
    if (fs.existsSync(mdxPath)) {
      fs.unlinkSync(mdxPath);
      summary.deletedArticles.push(slug);
    }
  }

  // 4. Delete explicitly listed throwaway media files
  for (const filename of multi["delete-media"] || []) {
    if (!/^[A-Za-z0-9._-]+$/.test(filename) || filename.includes("..")) {
      fail(`Refusing to delete unsafe media filename: ${filename}`);
    }
    const mediaPath = path.join(repoRoot, "public", "content", filename);
    if (fs.existsSync(mediaPath)) {
      fs.unlinkSync(mediaPath);
      summary.deletedMedia.push(filename);
    }
  }
  const publicContentDir = path.join(repoRoot, "public", "content");
  if (fs.existsSync(publicContentDir) && fs.readdirSync(publicContentDir).length === 0) {
    fs.rmdirSync(publicContentDir);
  }

  // 5. Restore any explicitly backed-up files (never clobbers unrelated user edits)
  for (const relPath of multi["restore-file"] || []) {
    const backupPath = path.join(stateDir, "backups", relPath);
    if (fs.existsSync(backupPath)) {
      fs.copyFileSync(backupPath, path.resolve(repoRoot, relPath));
      summary.restoredFiles.push(relPath);
    }
  }

  // 6. Remove scratch state directory (never touches proof artifacts)
  if (fs.existsSync(stateDir)) {
    fs.rmSync(stateDir, { recursive: true, force: true });
    summary.removedStateDir = true;
  }

  if (state?.port) {
    const portFree = await isPortAvailable(state.port);
    summary.portFree = portFree;
    if (!portFree) {
      fail(`Port ${state.port} is still bound after cleanup.`, summary);
    }
  }

  printJson(summary);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h") {
    console.error(
      [
        "Usage: studio-ctl.mjs <command> [options]",
        "",
        "Commands:",
        "  launch [--port 3147] [--run-id <id>] [--state-dir <dir>]",
        "  doctor [--state-dir <dir>]",
        "  session-cookie [--cookie-header] [--state-dir <dir>]",
        "  http <METHOD> <PATH> [--auth] [--host <h>] [--origin <o>|--no-origin] [--json <str>] [--upload-file <p>]",
        "  browser <auth|clear-cookies|goto|click|fill|select|upload|wait|snapshot|screenshot|url|eval> [...]",
        "  backup <repo-rel-path> [--state-dir <dir>]",
        "  restore <repo-rel-path> [--state-dir <dir>]",
        "  cleanup [--state-dir <dir>] [--delete-article <slug>] [--delete-media <file>] [--restore-file <path>]",
      ].join("\n"),
    );
    process.exit(0);
  }

  const { positional, flags, multi } = parseFlags(rest);

  if (command === "launch") {
    await cmdLaunch(flags);
  } else if (command === "doctor") {
    await cmdDoctor(flags);
  } else if (command === "session-cookie") {
    const state = readState(getStateDir(flags));
    const extra = [];
    if (flags["cookie-header"]) extra.push("--cookie-header");
    if (flags["github-id"]) extra.push("--github-id", String(flags["github-id"]));
    if (flags.login) extra.push("--login", String(flags.login));
    if (flags["ttl-seconds"]) extra.push("--ttl-seconds", String(flags["ttl-seconds"]));
    process.stdout.write(`${mintSessionFromState(state, extra)}\n`);
  } else if (command === "http") {
    await cmdHttp(positional, flags, multi);
  } else if (command === "browser") {
    await cmdBrowser(positional, flags);
  } else if (command === "backup") {
    cmdBackup(positional, flags);
  } else if (command === "restore") {
    cmdRestore(positional, flags);
  } else if (command === "cleanup") {
    await cmdCleanup(flags, multi);
  } else {
    fail(`Unknown command: ${command}`);
  }
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
});
