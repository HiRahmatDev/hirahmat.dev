import type { Metadata } from "next";

import { BASE_URL, SITE_NAME } from "@/app/config/constants";
import type { Article } from "@/app/lib/content/types";
import { type Locale, localizePath } from "./config";

export function buildPageAlternates(
  canonicalPath: string,
  locale: Locale,
): NonNullable<Metadata["alternates"]> {
  const enPath = localizePath(canonicalPath, "en");
  const idPath = localizePath(canonicalPath, "id");

  return {
    canonical: locale === "en" ? enPath : idPath,
    languages: {
      en: enPath,
      id: idPath,
      "x-default": enPath,
    },
  };
}

export function getRootMetadata(locale: Locale): Metadata {
  if (locale === "id") {
    const title =
      "Hi, Saya Rahmat Hidayatullah, Frontend Developer & AI Orchestrator.";
    const description =
      "Saya mengarahkan agen AI dan membangun aplikasi web yang rapi, responsif, dan nyaman digunakan.";

    return {
      metadataBase: new URL(BASE_URL),
      title,
      description,
      alternates: buildPageAlternates("/", "id"),
      openGraph: {
        title,
        description,
        siteName: SITE_NAME,
        url: "/id",
        images: "/opengraph-image.png",
        locale: "id_ID",
        alternateLocale: ["en_US"],
        type: "website",
      },
    };
  }

  const title =
    "Hi, I'm Rahmat Hidayatullah — Frontend Developer & AI Orchestrator";
  const description =
    "I orchestrate AI agents and craft clean, responsive, and dependable web applications.";

  return {
    metadataBase: new URL(BASE_URL),
    title,
    description,
    alternates: buildPageAlternates("/", "en"),
    openGraph: {
      title,
      description,
      siteName: SITE_NAME,
      url: "/",
      images: "/opengraph-image.png",
      locale: "en_US",
      alternateLocale: ["id_ID"],
      type: "website",
    },
  };
}

export function getArticlesMetadata(locale: Locale): Metadata {
  const title = locale === "id" ? "Artikel | HiRahmat.Dev" : "Articles | HiRahmat.Dev";
  const description =
    locale === "id"
      ? "Kumpulan tulisan, blog, dan jurnal proyek."
      : "Writing, engineering notes, and project journals.";

  return {
    title,
    description,
    alternates: buildPageAlternates("/articles", locale),
    openGraph: {
      title,
      description,
      siteName: SITE_NAME,
      url: localizePath("/articles", locale),
      locale: locale === "id" ? "id_ID" : "en_US",
      type: "website",
    },
  };
}

export function getArticleDetailMetadata(
  article: Article | null,
  locale: Locale,
  slug: string,
): Metadata {
  const fallbackTitle = locale === "id" ? "Artikel" : "Article";
  const title = article?.plainTitle || fallbackTitle;
  const desc = article?.plainDesc || "";
  const canonicalPath = `/articles/${article?.slug || slug}`;

  return {
    title: `${title} | HiRahmat.Dev`,
    description: desc,
    alternates: buildPageAlternates(canonicalPath, locale),
    openGraph: {
      title: `${title} | HiRahmat.Dev`,
      description: desc,
      siteName: SITE_NAME,
      url: localizePath(canonicalPath, locale),
      images: article?.cover || undefined,
      locale: locale === "id" ? "id_ID" : "en_US",
      type: "article",
    },
  };
}

export function getLabsMetadata(locale: Locale): Metadata {
  const title = "Labs | HiRahmat.Dev";
  const description =
    locale === "id"
      ? "Eksperimen web interaktif dan alat belajar sederhana."
      : "Small interactive web experiments and study tools.";

  return {
    title,
    description,
    alternates: buildPageAlternates("/labs", locale),
    openGraph: {
      title,
      description,
      siteName: SITE_NAME,
      url: localizePath("/labs", locale),
      locale: locale === "id" ? "id_ID" : "en_US",
      type: "website",
    },
  };
}

export function getResumeMetadata(locale: Locale): Metadata {
  const title = "Resume — Rahmat Hidayatullah";
  const description =
    locale === "id"
      ? "Resume Rahmat Hidayatullah — Frontend Developer & AI Orchestrator. Tersedia dalam bahasa Indonesia dan Inggris serta siap cetak A4."
      : "Resume of Rahmat Hidayatullah — Frontend Developer & AI Orchestrator. Available in English and Indonesian with a print-ready A4 layout.";

  return {
    title,
    description,
    alternates: buildPageAlternates("/resume", locale),
    openGraph: {
      title,
      description,
      siteName: SITE_NAME,
      url: localizePath("/resume", locale),
      locale: locale === "id" ? "id_ID" : "en_US",
      type: "profile",
    },
  };
}
