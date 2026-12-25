"use client";

import { NoteEditor } from "../../components/NoteEditor";
import { StudioShell } from "../../components/StudioShell";

export default function StudioNewNotePage() {
  return (
    <StudioShell hasMobileActionBar>
      <NoteEditor />
    </StudioShell>
  );
}
