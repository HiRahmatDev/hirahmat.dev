import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("app/globals.css reserves stable root scrollbar gutter and resets it for print", () => {
  const css = readRepoFile("app/globals.css");

  assert.match(
    css,
    /html\s*\{[^}]*scrollbar-gutter:\s*stable;/,
    "html must declare scrollbar-gutter: stable to prevent viewport width shift",
  );

  assert.match(
    css,
    /@media\s+print\s*\{\s*html\s*\{[^}]*scrollbar-gutter:\s*auto;/,
    "@media print must reset html scrollbar-gutter to auto for full A4 print width",
  );

  assert.doesNotMatch(
    css,
    /::-webkit-scrollbar/,
    "app/globals.css must keep the native OS/browser scrollbar untouched",
  );
});

test("app/studio/studio.css reserves stable scrollbar gutter on dynamic Studio scroll panes", () => {
  const css = readRepoFile("app/studio/studio.css");

  assert.match(
    css,
    /\.studio-root\s+\.overflow-y-auto,\s*\.studio-dialog-popup\s+\.overflow-y-auto,\s*\.studio-drawer-popup\s+\.overflow-y-auto\s*\{[^}]*scrollbar-gutter:\s*stable;/,
    "Studio dynamic vertical scroll panes must declare scrollbar-gutter: stable",
  );

  assert.doesNotMatch(
    css,
    /::-webkit-scrollbar/,
    "app/studio/studio.css must keep the native OS/browser scrollbar untouched",
  );
});
