import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("vercel.json disables Git auto-deployments for pure-backup branch pushes", () => {
  const raw = readRepoFile("vercel.json");
  const parsed = JSON.parse(raw) as {
    $schema?: string;
    git?: { deploymentEnabled?: boolean };
  };

  assert.equal(parsed.$schema, "https://openapi.vercel.sh/vercel.json");
  assert.equal(parsed.git?.deploymentEnabled, false);
});

test("ResumeView back button matches ArticleDetailView visual and motion contract", () => {
  const resumeView = readRepoFile("app/(main)/resume/ResumeView.tsx");
  const articleView = readRepoFile(
    "app/(main)/articles/[slug]/ArticleDetailView.tsx",
  );

  assert.doesNotMatch(
    resumeView,
    /\bfont-mono\b/,
    "ResumeView top back button must not use font-mono",
  );
  assert.match(resumeView, /print:hidden/);
  assert.match(
    resumeView,
    /className="flex gap-1 sm:gap-1\.5 items-center text-text-accent font-semibold group-back-hover"/,
  );
  assert.match(
    articleView,
    /className="flex gap-1 sm:gap-1\.5 items-center text-text-accent font-semibold group-back-hover"/,
  );
  assert.match(
    resumeView,
    /<ArrowLeft[\s\S]*?className="size-3\.5 sm:size-4 stroke-\[2\.75\]"[\s\S]*?aria-hidden="true"/,
  );
  assert.match(
    resumeView,
    /<span className="text-sm sm:text-base">\{labels\.backHome\}<\/span>/,
  );
});

test("HeroSection secondary CTA and AboutMeSection contain zero font-mono", () => {
  const hero = readRepoFile(
    "app/(main)/components/sections/HeroSection/index.tsx",
  );
  const about = readRepoFile(
    "app/(main)/components/sections/AboutMeSection.tsx",
  );

  assert.doesNotMatch(
    hero,
    /\bfont-mono\b/,
    "HeroSection must not use font-mono",
  );
  assert.doesNotMatch(
    about,
    /\bfont-mono\b/,
    "AboutMeSection must not use font-mono",
  );
  assert.match(
    about,
    /tabular-nums/,
    "AboutMeSection journey numbers should use tabular-nums",
  );
  assert.match(
    about,
    /<ArrowUpRight[\s\S]*?aria-hidden="true"/,
    "AboutMeSection Download CV link should use ArrowUpRight icon",
  );
});
