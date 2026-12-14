"use client";

import { use } from "react";

import { ArticleEditor } from "../../components/ArticleEditor";
import { StudioShell } from "../../components/StudioShell";

export default function EditArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);

  return (
    <StudioShell hasMobileActionBar>
      <ArticleEditor initialSlug={slug} />
    </StudioShell>
  );
}
