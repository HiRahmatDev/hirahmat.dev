import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { parseResumeLang } from "../app/(main)/resume/labels";
import {
  buildWhatsAppRedirectUrl,
  DEFAULT_WHATSAPP_GREETING,
  DEFAULT_WHATSAPP_GREETING_EN,
} from "../app/lib/contact/whatsapp-server";
import { LocalMdxContentRepository } from "../app/lib/content/local-mdx-repository";
import { formatDate } from "../app/lib/dayjs";
import {
  buildLocaleSwitchHref,
  isLocalizedPublicPath,
  localizePath,
  resolveLocaleRedirect,
  stripLocalePrefix,
} from "../app/lib/i18n/config";
import { DICTIONARIES, getCategoryLabel } from "../app/lib/i18n/dictionary";
import {
  buildPageAlternates,
  getArticleDetailMetadata,
  getArticlesMetadata,
  getLabsMetadata,
  getResumeMetadata,
  getRootMetadata,
} from "../app/lib/i18n/metadata";
import { resolveSelectedProjects } from "../app/lib/i18n/projects";
import { buildRobotsForHost } from "../app/lib/seo/robots";
import sitemap from "../app/sitemap";

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("EN-primary / ID-prefixed locale routing & redirect helpers", () => {
  it("strips and applies locale prefixes cleanly while keeping /lab, /api, /studio untouched", () => {
    assert.deepEqual(stripLocalePrefix("/"), { locale: "en", pathname: "/" });
    assert.deepEqual(stripLocalePrefix("/articles"), {
      locale: "en",
      pathname: "/articles",
    });
    assert.deepEqual(stripLocalePrefix("/id"), { locale: "id", pathname: "/" });
    assert.deepEqual(stripLocalePrefix("/id/resume"), {
      locale: "id",
      pathname: "/resume",
    });
    assert.deepEqual(stripLocalePrefix("/en/articles"), {
      locale: "en",
      pathname: "/articles",
    });

    assert.equal(localizePath("/", "en"), "/");
    assert.equal(localizePath("/", "id"), "/id");
    assert.equal(localizePath("/resume", "id"), "/id/resume");
    assert.equal(localizePath("/id/resume", "en"), "/resume");
    assert.equal(
      localizePath("/articles?category=Jurnal+Proyek", "id"),
      "/id/articles?category=Jurnal+Proyek",
    );
    assert.equal(
      localizePath("/lab/murajaah-at-taisir", "id"),
      "/lab/murajaah-at-taisir",
    );
    assert.equal(
      localizePath("/api/contact/whatsapp", "id"),
      "/api/contact/whatsapp",
    );
    assert.equal(
      localizePath("https://example.com/test", "id"),
      "https://example.com/test",
    );
  });

  it("preserves current route & non-lang query params when toggling locale and strips legacy ?lang=", () => {
    assert.equal(buildLocaleSwitchHref("/", "", "id"), "/id");
    assert.equal(buildLocaleSwitchHref("/id", "", "en"), "/");
    assert.equal(
      buildLocaleSwitchHref("/articles", "category=Blog", "id"),
      "/id/articles?category=Blog",
    );
    assert.equal(
      buildLocaleSwitchHref("/id/articles", "category=Jurnal+Proyek", "en"),
      "/articles?category=Jurnal+Proyek",
    );
    assert.equal(
      buildLocaleSwitchHref("/resume", "lang=id", "en"),
      "/resume",
    );
    assert.equal(
      buildLocaleSwitchHref("/resume", "lang=en", "id"),
      "/id/resume",
    );
  });

  it("resolves proxy locale redirects without interfering with Studio, API, Lab, or first-time EN visits", () => {
    // First-time visitors (no cookie) on EN routes never redirect
    assert.equal(
      resolveLocaleRedirect({ pathname: "/", search: "", cookieLocale: null }),
      null,
    );
    assert.equal(
      resolveLocaleRedirect({
        pathname: "/articles",
        search: "",
        cookieLocale: "en",
      }),
      null,
    );

    // Canonicalize explicit /en and /en/* to unprefixed EN routes (308)
    assert.deepEqual(
      resolveLocaleRedirect({ pathname: "/en", search: "", cookieLocale: null }),
      { pathname: "/", search: "", status: 308, varyCookie: false },
    );
    assert.deepEqual(
      resolveLocaleRedirect({
        pathname: "/en/articles",
        search: "?category=Blog",
        cookieLocale: null,
      }),
      {
        pathname: "/articles",
        search: "?category=Blog",
        status: 308,
        varyCookie: false,
      },
    );

    // Saved ID preference redirects unprefixed public routes to /id/* with 307 + Vary: Cookie
    assert.deepEqual(
      resolveLocaleRedirect({ pathname: "/", search: "", cookieLocale: "id" }),
      { pathname: "/id", search: "", status: 307, varyCookie: true },
    );
    assert.deepEqual(
      resolveLocaleRedirect({
        pathname: "/resume",
        search: "",
        cookieLocale: "id",
      }),
      { pathname: "/id/resume", search: "", status: 307, varyCookie: true },
    );

    // Direct ?lang=en override on /resume is never fought by ID preference cookie
    assert.equal(
      resolveLocaleRedirect({
        pathname: "/resume",
        search: "?lang=en",
        cookieLocale: "id",
      }),
      null,
    );

    // Already on /id/* or non-localized surfaces never redirect
    assert.equal(
      resolveLocaleRedirect({
        pathname: "/id/resume",
        search: "",
        cookieLocale: "en",
      }),
      null,
    );
    for (const nonLocalized of [
      "/studio",
      "/studio/login",
      "/api/studio/session",
      "/lab/murajaah-at-taisir",
      "/images/mimo.jpg",
      "/__studio-not-found__",
    ]) {
      assert.equal(isLocalizedPublicPath(nonLocalized), false, nonLocalized);
      assert.equal(
        resolveLocaleRedirect({
          pathname: nonLocalized,
          search: "",
          cookieLocale: "id",
        }),
        null,
        nonLocalized,
      );
    }
  });
});

describe("<html lang>, hreflang alternates, and localized sitemap", () => {
  it("sets explicit <html lang> per route group via DocumentShell", () => {
    const enLayout = readRepoFile("app/(main)/layout.tsx");
    const idLayout = readRepoFile("app/(id)/layout.tsx");
    const shell = readRepoFile("app/components/DocumentShell.tsx");
    const globalNotFound = readRepoFile("app/global-not-found.tsx");

    assert.match(shell, /<html lang=\{lang\}>/);
    assert.match(enLayout, /<DocumentShell lang="en">/);
    assert.match(idLayout, /<DocumentShell lang="id">/);
    assert.match(globalNotFound, /<DocumentShell lang="en">/);
  });

  it("produces en, id, and x-default hreflang alternates on all public metadata builders", () => {
    assert.deepEqual(buildPageAlternates("/", "en"), {
      canonical: "/",
      languages: { en: "/", id: "/id", "x-default": "/" },
    });
    assert.deepEqual(buildPageAlternates("/", "id"), {
      canonical: "/id",
      languages: { en: "/", id: "/id", "x-default": "/" },
    });
    assert.deepEqual(buildPageAlternates("/resume", "id"), {
      canonical: "/id/resume",
      languages: { en: "/resume", id: "/id/resume", "x-default": "/resume" },
    });

    const rootEn = getRootMetadata("en");
    const rootId = getRootMetadata("id");
    assert.equal(rootEn.openGraph?.locale, "en_US");
    assert.equal(rootId.openGraph?.locale, "id_ID");
    assert.equal(getArticlesMetadata("en").alternates?.canonical, "/articles");
    assert.equal(getArticlesMetadata("id").alternates?.canonical, "/id/articles");
    assert.equal(getLabsMetadata("en").alternates?.canonical, "/labs");
    assert.equal(getLabsMetadata("id").alternates?.canonical, "/id/labs");
    assert.equal(getResumeMetadata("en").alternates?.canonical, "/resume");
    assert.equal(getResumeMetadata("id").alternates?.canonical, "/id/resume");
  });

  it("includes both EN and ID URLs with hreflang alternates in app/sitemap.ts", async () => {
    const entries = await sitemap();
    const urls = new Set(entries.map((entry) => entry.url));

    for (const expected of [
      "https://hirahmat.dev",
      "https://hirahmat.dev/id",
      "https://hirahmat.dev/articles",
      "https://hirahmat.dev/id/articles",
      "https://hirahmat.dev/resume",
      "https://hirahmat.dev/id/resume",
      "https://hirahmat.dev/labs",
      "https://hirahmat.dev/id/labs",
      "https://hirahmat.dev/articles/mengenal-git-dan-github",
      "https://hirahmat.dev/id/articles/mengenal-git-dan-github",
    ]) {
      assert.ok(urls.has(expected), `Missing sitemap URL: ${expected}`);
    }

    const homeEntry = entries.find((e) => e.url === "https://hirahmat.dev");
    assert.deepEqual(homeEntry?.alternates?.languages, {
      en: "https://hirahmat.dev",
      id: "https://hirahmat.dev/id",
      "x-default": "https://hirahmat.dev",
    });
  });

  it("provides descriptive SEO meta descriptions, data-nosnippet on ContactCTASection, and host-aware robots.txt", () => {
    for (const meta of [
      getArticlesMetadata("en"),
      getArticlesMetadata("id"),
      getLabsMetadata("en"),
      getLabsMetadata("id"),
    ]) {
      const desc = typeof meta.description === "string" ? meta.description : "";
      assert.ok(
        desc.length >= 100 && desc.length <= 165,
        `Expected descriptive meta length (100-165), got ${desc.length}: "${desc}"`,
      );
    }

    const ctaSource = readRepoFile(
      "app/(main)/components/sections/ContactCTASection.tsx",
    );
    assert.match(ctaSource, /data-nosnippet/);
    assert.match(ctaSource, /alt=""/);
    assert.match(ctaSource, /aria-hidden="true"/);

    assert.deepEqual(buildRobotsForHost("hirahmat.dev"), {
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/studio/"],
      },
      sitemap: "https://hirahmat.dev/sitemap.xml",
    });

    for (const privateHost of [
      "preview.hirahmat.dev",
      "studio.hirahmat.dev",
      "brain.hirahmat.dev",
    ]) {
      assert.deepEqual(buildRobotsForHost(privateHost), {
        rules: {
          userAgent: "*",
          disallow: "/",
        },
      });
    }
  });
});

describe("Bilingual projects, resume guardrails, copy locks, and WhatsApp locale", () => {
  const repo = new LocalMdxContentRepository();

  it("resolves featured bilingual projects from content/projects.json in EN and ID", async () => {
    const projects = await repo.listProjects();
    const expectedCount = Math.min(
      3,
      projects.filter(
        (p) => p.featured && Boolean(p.cover) && Boolean(p.articleSlug || p.liveUrl),
      ).length,
    );
    const en = resolveSelectedProjects(projects, "en", 3);
    const id = resolveSelectedProjects(projects, "id", 3);

    assert.ok(expectedCount >= 1);
    assert.equal(en.items.length, expectedCount);
    assert.equal(id.items.length, expectedCount);
    assert.equal(en.hasMore, true);
    assert.equal(id.hasMore, true);

    const enKulina = en.items.find((p) => p.id === "kulina-ops-dashboard");
    const idKulina = id.items.find((p) => p.id === "kulina-ops-dashboard");
    assert.equal(enKulina?.title, "Kulina Ops Dashboard");
    assert.equal(idKulina?.title, "Aplikasi Dashboard Operasional Kulina");
    assert.equal(
      enKulina?.href,
      "/articles/aplikasi-dashboard-operasional-kulina",
    );
    assert.equal(
      idKulina?.href,
      "/id/articles/aplikasi-dashboard-operasional-kulina",
    );
  });

  it("preserves content/resume.json truth and ?lang= fallback parsing", async () => {
    const resume = await repo.getResume();
    assert.equal(resume.experience.length, 3);
    assert.equal(resume.experience[0]?.company, "NERA (Parent of Kulina)");
    assert.equal(resume.education.length, 1);
    assert.match(resume.education[0]?.institution ?? "", /Pijar Camp/);

    assert.equal(parseResumeLang(undefined, "en"), "en");
    assert.equal(parseResumeLang(undefined, "id"), "id");
    assert.equal(parseResumeLang("id", "en"), "id");
    assert.equal(parseResumeLang("en", "id"), "en");
  });

  it("preserves Hero GreenText callback, SmartContactPopover copy, and EN articles language label", () => {
    const heroSource = readRepoFile(
      "app/(main)/components/sections/HeroSection/index.tsx",
    );
    assert.match(heroSource, /<GreenText>Hi<\/GreenText>/);
    assert.match(heroSource, /<GreenText>Rahmat<\/GreenText>/);
    assert.match(heroSource, /Frontend <GreenText>Dev<\/GreenText>eloper/);
    assert.equal(DICTIONARIES.en.hero.greetingMiddle, ", I'm ");
    assert.equal(DICTIONARIES.id.hero.greetingMiddle, ", saya ");

    assert.equal(DICTIONARIES.en.cta.popover.whatsappSub, "Fastest reply");
    assert.equal(DICTIONARIES.id.cta.popover.whatsappSub, "Respons tercepat");

    assert.equal(DICTIONARIES.en.articles.languageTag, "Indonesian");
    assert.equal(DICTIONARIES.en.articles.languageNote, "Written in Indonesian");
    assert.equal(DICTIONARIES.id.articles.languageTag, null);
    assert.equal(getCategoryLabel("Jurnal Proyek", "en"), "Project Journal");
    assert.equal(getCategoryLabel("Jurnal Proyek", "id"), "Jurnal Proyek");

    // Date formatting respects locale without global mutation races
    assert.equal(formatDate("2025-10-16", "en"), "16 Oct 2025");
    assert.equal(formatDate("2025-10-16", "id"), "16 Okt 2025");

    // WhatsApp server helper supports lang=en while staying backward-compatible
    assert.equal(
      buildWhatsAppRedirectUrl(null, "en"),
      `https://wa.me/6281316123639?text=${encodeURIComponent(DEFAULT_WHATSAPP_GREETING_EN)}`,
    );
    assert.equal(
      buildWhatsAppRedirectUrl(null, "id"),
      `https://wa.me/6281316123639?text=${encodeURIComponent(DEFAULT_WHATSAPP_GREETING)}`,
    );
  });

  it("serves localized EN and ID articles with paired hreflang metadata and hides 'Written in Indonesian' when EN exists", async () => {
    const enArticle = await repo.getArticleBySlug("trunk-based-development-solo-dev", {
      locale: "en",
    });
    const idArticle = await repo.getArticleBySlug("trunk-based-development-solo-dev", {
      locale: "id",
    });
    assert.ok(enArticle && idArticle);
    assert.equal(enArticle.contentLocale, "en");
    assert.equal(idArticle.contentLocale, "id");
    assert.equal(enArticle.title, "Solo Developers Don't Need Gitflow");
    assert.equal(idArticle.title, "Solo Developer Nggak Butuh Gitflow");

    const enMeta = getArticleDetailMetadata(enArticle, "en", enArticle.slug);
    const idMeta = getArticleDetailMetadata(idArticle, "id", idArticle.slug);
    assert.equal(enMeta.title, "Solo Developers Don't Need Gitflow | HiRahmat.Dev");
    assert.equal(idMeta.title, "Solo Developer Nggak Butuh Gitflow | HiRahmat.Dev");
    assert.deepEqual(enMeta.alternates, {
      canonical: "/articles/trunk-based-development-solo-dev",
      languages: {
        en: "/articles/trunk-based-development-solo-dev",
        id: "/id/articles/trunk-based-development-solo-dev",
        "x-default": "/articles/trunk-based-development-solo-dev",
      },
    });
    assert.deepEqual(idMeta.alternates, {
      canonical: "/id/articles/trunk-based-development-solo-dev",
      languages: {
        en: "/articles/trunk-based-development-solo-dev",
        id: "/id/articles/trunk-based-development-solo-dev",
        "x-default": "/articles/trunk-based-development-solo-dev",
      },
    });

    const detailSource = readRepoFile("app/(main)/articles/[slug]/ArticleDetailView.tsx");
    assert.match(detailSource, /<article lang=\{article\.contentLocale\}>/);
    assert.match(detailSource, /article\.contentLocale === "id"/);

    const cardSource = readRepoFile("app/(main)/articles/ArticleCard.tsx");
    assert.match(cardSource, /article\.contentLocale === "id"/);
  });
});
