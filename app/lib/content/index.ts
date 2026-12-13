import { LocalMdxContentRepository } from "./local-mdx-repository";
import type { ContentRepository } from "./repository";

/**
 * Active content repository instance.
 * Swap this binding to switch storage backends (e.g., Cloudflare D1 + R2)
 * without touching pages or UI components.
 */
export const contentRepo: ContentRepository = new LocalMdxContentRepository();

export type {
  Article,
  ArticleCategory,
  ArticleFilterCategory,
  ArticleFrontmatter,
  ArticleStatus,
  ArticleSummary,
  ListArticlesOptions,
  LocalizedText,
  Project,
  ResumeCapabilityGroup,
  ResumeData,
  ResumeEducation,
  ResumeExperience,
  ResumeSelectedSystem,
  TOCItem,
} from "./types";
export type { ContentRepository } from "./repository";
export { isValidSlug, parseArticleMdx, serializeArticleMdx } from "./frontmatter";
export {
  extractTocFromMarkdown,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  stripInlineMarkdown,
} from "./markdown";
