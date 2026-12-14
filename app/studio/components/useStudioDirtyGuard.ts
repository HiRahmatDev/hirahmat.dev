"use client";

import { useEffect } from "react";

import { useStudio } from "./StudioContext";

/**
 * Syncs an editor's dirty state with StudioProvider (for in-app navigation guards)
 * and registers a browser beforeunload prompt while unsaved changes exist.
 */
export function useStudioDirtyGuard(isDirty: boolean) {
  const { setDirty, clearDirtyNow } = useStudio();

  useEffect(() => {
    setDirty(isDirty);
  }, [isDirty, setDirty]);

  useEffect(() => {
    return () => {
      clearDirtyNow();
    };
  }, [clearDirtyNow]);

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty]);

  return { clearDirtyNow };
}
