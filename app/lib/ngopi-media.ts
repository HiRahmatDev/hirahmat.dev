import { parseMarkdownBlocks } from "@/app/lib/content/markdown";
import { noteRepo, type NoteRepository } from "@/app/lib/content/notes";

export const NGOPI_MEDIA_URL_PREFIX = "/ngopi/media/";

const NGOPI_MEDIA_FILENAME_RE = /^[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i;

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export function isValidNgopiMediaFilename(filename: string): boolean {
  return (
    typeof filename === "string" &&
    filename.length > 0 &&
    !filename.includes("..") &&
    NGOPI_MEDIA_FILENAME_RE.test(filename)
  );
}

export function getNgopiMediaContentTypeFromExtension(
  ext: string,
): string | null {
  return EXT_TO_CONTENT_TYPE[ext.toLowerCase()] ?? null;
}

/**
 * Checks whether `filename` is referenced by at least one published note
 * inside the caller's invited `slugs` allowlist.
 */
export async function isNgopiMediaAllowedForSlugs(
  filename: string,
  slugs: string[],
  repo: NoteRepository = noteRepo,
): Promise<boolean> {
  if (!isValidNgopiMediaFilename(filename) || slugs.length === 0) {
    return false;
  }

  const expectedSrc = `${NGOPI_MEDIA_URL_PREFIX}${filename}`;
  for (const slug of slugs) {
    const note = await repo.getNoteBySlug(slug);
    if (!note) continue;
    const blocks = parseMarkdownBlocks(note.body);
    if (
      blocks.some(
        (block) => block.type === "local_image" && block.src === expectedSrc,
      )
    ) {
      return true;
    }
  }
  return false;
}
