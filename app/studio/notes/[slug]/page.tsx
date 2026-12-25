"use client";

import { use } from "react";

import { NoteEditor } from "../../components/NoteEditor";
import { StudioShell } from "../../components/StudioShell";

export default function StudioEditNotePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  return (
    <StudioShell hasMobileActionBar>
      <NoteEditor initialSlug={slug} />
    </StudioShell>
  );
}
