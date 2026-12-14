"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Commit succeeded but the production deploy could not be dispatched. */
export function DeployWarningBanner({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-2.5"
    >
      <AlertTriangle
        className="size-4 text-amber-700 shrink-0 mt-0.5"
        aria-hidden="true"
      />
      <span>
        Perubahan sudah ter-commit, tetapi deploy produksi gagal dipicu: {error}{" "}
        Picu ulang dari GitHub Actions atau simpan &amp; publish lagi.
      </span>
    </div>
  );
}

/** HTTP 409: the file changed elsewhere; the user must reload the latest version. */
export function ConflictBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex flex-wrap items-center justify-between gap-3"
    >
      <span>{message}</span>
      <Button
        variant="destructive"
        size="sm"
        onClick={() => window.location.reload()}
      >
        <RefreshCw className="size-3.5" aria-hidden="true" />
        <span>Reload</span>
      </Button>
    </div>
  );
}
