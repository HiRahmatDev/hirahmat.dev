"use client";

import { createContext, useContext } from "react";

export interface ReplaceImagePayload {
  currentSrc: string;
  onSelect: (url: string, altSuggestion: string) => void;
}

export interface EditorNodeActionsValue {
  requestReplaceImage: (payload: ReplaceImagePayload) => void;
}

export const EditorNodeActionsContext = createContext<EditorNodeActionsValue>({
  requestReplaceImage: () => {},
});

export function useEditorNodeActions() {
  return useContext(EditorNodeActionsContext);
}
