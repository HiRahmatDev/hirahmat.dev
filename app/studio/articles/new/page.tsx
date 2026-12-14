"use client";

import { ArticleEditor } from "../../components/ArticleEditor";
import { StudioShell } from "../../components/StudioShell";

export default function NewArticlePage() {
  return (
    <StudioShell hasMobileActionBar>
      <ArticleEditor />
    </StudioShell>
  );
}
