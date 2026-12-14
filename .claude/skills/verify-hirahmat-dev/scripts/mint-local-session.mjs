#!/usr/bin/env node
/**
 * Mint a short-lived local-only Studio session cookie for verification runs.
 *
 * Refuses to run unless STUDIO_LOCAL_FS=true and NODE_ENV !== "production".
 * Uses the same AES-256-GCM framing and AAD as app/lib/studio/auth.ts without
 * modifying any production code.
 */

import crypto from "node:crypto";

const SESSION_COOKIE_NAME = "studio_session";
const SESSION_AAD = Buffer.from("hirahmat-studio-session-v1", "utf8");
const SESSION_VERSION = "v1";
const DEFAULT_TTL_SECONDS = 15 * 60; // 15 minutes
const MAX_TTL_SECONDS = 60 * 60; // 1 hour hard cap for local verification

function parseArgs(argv) {
  const opts = {
    cookieHeader: false,
    ttlSeconds: DEFAULT_TTL_SECONDS,
    githubId: undefined,
    login: undefined,
    name: "Local Verify",
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cookie-header") {
      opts.cookieHeader = true;
    } else if (arg === "--ttl-seconds" && argv[i + 1]) {
      opts.ttlSeconds = Number(argv[++i]);
    } else if (arg === "--github-id" && argv[i + 1]) {
      opts.githubId = Number(argv[++i]);
    } else if (arg === "--login" && argv[i + 1]) {
      opts.login = argv[++i];
    } else if (arg === "--name" && argv[i + 1]) {
      opts.name = argv[++i];
    } else if (arg === "--help" || arg === "-h") {
      console.error(
        "Usage: mint-local-session.mjs [--cookie-header] [--ttl-seconds 900] [--github-id <id>] [--login <login>] [--name <name>]",
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return opts;
}

function main() {
  if (process.env.NODE_ENV === "production") {
    console.error("Refusing to mint local session when NODE_ENV=production.");
    process.exit(1);
  }
  if (process.env.STUDIO_LOCAL_FS !== "true") {
    console.error("Refusing to mint local session unless STUDIO_LOCAL_FS=true.");
    process.exit(1);
  }

  const secret = process.env.STUDIO_SESSION_SECRET?.trim() || "";
  if (secret.length < 32) {
    console.error("STUDIO_SESSION_SECRET must be set and at least 32 characters.");
    process.exit(1);
  }

  const opts = parseArgs(process.argv.slice(2));
  const rawId =
    opts.githubId !== undefined
      ? String(opts.githubId)
      : process.env.STUDIO_ALLOWED_GITHUB_ID?.trim() || "";
  if (!/^\d+$/.test(rawId) || Number(rawId) <= 0) {
    console.error("STUDIO_ALLOWED_GITHUB_ID (or --github-id) must be a positive integer.");
    process.exit(1);
  }

  const login = (
    opts.login ||
    process.env.STUDIO_ALLOWED_GITHUB_LOGIN?.trim() ||
    "HiRahmatDev"
  ).trim();
  if (!login) {
    console.error("STUDIO_ALLOWED_GITHUB_LOGIN (or --login) is required.");
    process.exit(1);
  }

  const ttlSeconds = Number.isFinite(opts.ttlSeconds)
    ? Math.max(1, Math.min(Math.floor(opts.ttlSeconds), MAX_TTL_SECONDS))
    : DEFAULT_TTL_SECONDS;

  const now = Date.now();
  const payload = {
    githubId: Number(rawId),
    login,
    name: opts.name,
    iat: now,
    exp: now + ttlSeconds * 1000,
  };

  const key = crypto.createHash("sha256").update(secret, "utf8").digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(SESSION_AAD);

  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const token = [
    SESSION_VERSION,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");

  process.stdout.write(
    opts.cookieHeader ? `${SESSION_COOKIE_NAME}=${token}\n` : `${token}\n`,
  );
}

main();
