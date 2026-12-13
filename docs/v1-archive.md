# `v1.hirahmat.dev` Archive Guide (Zero-Notion Snapshot)

This guide explains how to deploy the frozen v1 site (`a80c79a`) to `v1.hirahmat.dev` without any Notion API credentials or live Notion dependency.

## Included Articles (7 Published)

1. `trunk-based-development-solo-dev` (Blog)
2. `murajaah-at-taisir-ketika-nextjs-bertemu-mushaf` (Blog)
3. `nextjs-v16-sudah-rilis-gan` (Blog)
4. `mengenal-git-dan-github` (Blog)
5. `behind-the-scene-hirahmat-dev` (Blog)
6. `aplikasi-dashboard-rekruter-ai` (Jurnal Proyek)
7. `aplikasi-dashboard-operasional-kulina` (Jurnal Proyek)

## Step 1 — Generate the Static v1 Snapshot JSON

From this branch (Node 22+ runs TypeScript directly):

```bash
node --import ./tests/ts-loader.mjs scripts/build-v1-snapshot.ts /tmp/v1-archive-snapshot.json
```

The output file (`v1-archive-snapshot.json`) contains:

- `articles[]`: every published article's metadata (`blockId`, `slug`, `title`, `rawTitle`, `desc`, `rawDesc`, `cover`, `cover_alt`, `category`, `publishedOn`, `updatedOn`).
- `articles[].blocks`: Notion-compatible `ListBlockChildrenResponse` block arrays (`heading_1`, `heading_2`, `heading_3`, `paragraph`, `<LocalImage />`, `quote`, `bulleted_list_item`, `code`, `callout`) ready to feed straight into `v1`'s `NotionRenderer`.

## Step 2 — Create the Frozen `archive/v1` Branch from `a80c79a`

```bash
git checkout -b archive/v1 a80c79a
mkdir -p app/data
cp /tmp/v1-archive-snapshot.json app/data/v1-archive-snapshot.json
```

## Step 3 — Swap `app/services/notion.ts` on `archive/v1` to Read the Static JSON

Replace the Notion API calls in `app/services/notion.ts` on `archive/v1` with synchronous reads from `app/data/v1-archive-snapshot.json`:

- `fetchSelectedProjects(limit)` → filter `category === "Jurnal Proyek"`, slice `limit`
- `fetchSelectedBlogs(limit)` → filter `category === "Blog"`, slice `limit`
- `fetchAllArticles({ category })` → return all or filter by `category`
- `fetchArticleMetadataBySlug(slug)` → match by `slug`
- `fetchArticleByBlockId(blockId)` → return matching `article.blocks`
- `extractArticleTOC(response)` → unchanged

Remove `@notionhq/client` from `archive/v1`'s `package.json`, verify with `NOTION_API_KEY="" DS_ARTICLE="" pnpm build`, and connect a dedicated Vercel project (or branch domain) to `v1.hirahmat.dev`.

## Step 4 — DNS & Vercel

1. Create a separate Vercel project pointing to the `archive/v1` branch (or deploy via `vercel --prod` from that branch).
2. Add custom domain `v1.hirahmat.dev` with a `CNAME` record pointing to Vercel (`cname.vercel-dns.com`).
3. No `NOTION_API_KEY` or `DS_ARTICLE` environment variables are required.
