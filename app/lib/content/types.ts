export type ArticleLocale = "en" | "id";

export type ArticleCategory = "Blog" | "Jurnal Proyek";

export type ArticleFilterCategory = "All" | ArticleCategory;

export type ArticleStatus = "published" | "draft";

export interface ArticleFrontmatter {
  slug: string;
  title: string;
  desc: string;
  cover: string;
  coverAlt: string;
  category: ArticleCategory;
  status: ArticleStatus;
  publishedOn: string;
  updatedOn: string;
}

export interface ArticleSummary extends ArticleFrontmatter {
  plainTitle: string;
  plainDesc: string;
  contentLocale: ArticleLocale;
  availableLocales: ArticleLocale[];
}

export interface TOCItem {
  title: string;
  level: 1 | 2 | 3;
  children: TOCItem[];
}

export interface Article extends ArticleSummary {
  body: string;
  toc: TOCItem[];
}

export interface LocalizedText {
  en: string;
  id: string;
}

export interface Project {
  id: string;
  kind: "personal" | "work";
  featured: boolean;
  status: "live" | "active" | "maintenance" | "archived";
  year: string;
  cover?: string;
  liveUrl?: string;
  articleSlug?: string;
  stack: string[];
  title: LocalizedText;
  role: LocalizedText;
  summary: LocalizedText;
  outcome: LocalizedText;
}

export interface ResumeExperience {
  company: string;
  role: LocalizedText;
  period: LocalizedText;
  location: LocalizedText;
  highlights: {
    en: string[];
    id: string[];
  };
}

export interface ResumeEducation {
  institution: string;
  program: LocalizedText;
  notes: LocalizedText;
}

export interface ResumeCapabilityGroup {
  group: LocalizedText;
  items: string[];
}

export interface ResumeSelectedSystem {
  name: string;
  scope: LocalizedText;
}

export interface ResumeData {
  name: string;
  handle: string;
  headline: LocalizedText;
  location: LocalizedText;
  summary: LocalizedText;
  links: { label: string; url: string }[];
  experience: ResumeExperience[];
  education: ResumeEducation[];
  capabilities: ResumeCapabilityGroup[];
  selectedSystems: ResumeSelectedSystem[];
}

export interface ListArticlesOptions {
  category?: ArticleFilterCategory;
  includeDrafts?: boolean;
  limit?: number;
  locale?: ArticleLocale;
}
