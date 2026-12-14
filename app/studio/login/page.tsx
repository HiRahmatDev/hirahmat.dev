"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ShieldAlert } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { useStudio } from "../components/StudioContext";

const ERROR_COPY: Record<string, string> = {
  forbidden: "Access denied.",
  state: "Sign-in session expired. Try again.",
  config: "Sign-in is temporarily unavailable.",
  oauth: "Unable to complete sign-in. Try again.",
};

export default function StudioLoginPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading, href } = useStudio();
  const errorKey = searchParams.get("error") || "";
  const errorMessage = errorKey ? ERROR_COPY[errorKey] || ERROR_COPY.oauth : "";

  useEffect(() => {
    if (!loading && user) {
      router.replace(href("/"));
    }
  }, [href, loading, router, user]);

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-12 pt-[calc(3rem+env(safe-area-inset-top,0px))] pb-[calc(3rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-xs sm:max-w-sm bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="space-y-3">
          <div className="inline-flex size-10 items-center justify-center rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-700">
            <Lock className="size-4" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
              Studio
            </h1>
            <p className="text-sm text-zinc-500">Sign in to continue.</p>
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed"
          >
            <ShieldAlert className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <a
          href="/api/studio/auth/login"
          className={buttonVariants({
            variant: "default",
            size: "lg",
            className: "w-full",
          })}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4 fill-current shrink-0"
          >
            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
          </svg>
          <span>Sign in with GitHub</span>
        </a>
      </div>
    </div>
  );
}
