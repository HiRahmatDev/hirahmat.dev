"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ShieldAlert } from "lucide-react";

import { useStudio } from "../components/StudioContext";

const ERROR_COPY: Record<string, string> = {
  forbidden:
    "Akun GitHub ini tidak memiliki akses ke Studio. Hanya pemilik repositori (HiRahmatDev) yang diizinkan masuk.",
  state:
    "Sesi login kedaluwarsa atau state OAuth tidak cocok. Silakan coba masuk lagi.",
  config:
    "Konfigurasi OAuth Studio belum lengkap di server. Periksa environment variables terlebih dahulu.",
  oauth:
    "Autentikasi GitHub gagal diselesaikan. Coba ulangi beberapa saat lagi.",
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
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-zinc-500">
            <Lock className="size-3.5 text-accent" />
            <span>studio.hirahmat.dev</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900">
            HiRahmat Studio
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Konsol tulis dan kelola konten pribadi untuk{" "}
            <span className="font-mono text-zinc-800">hirahmat.dev</span>.
            Akses terbatas untuk 1 akun pemilik (
            <span className="font-mono text-zinc-800">HiRahmatDev</span>).
          </p>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed"
          >
            <ShieldAlert className="size-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <a
          href="/api/studio/auth/login"
          className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4 fill-current"
          >
            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
          </svg>
          <span>Sign in with GitHub</span>
        </a>

        <p className="text-[11px] text-zinc-400 text-center">
          Drafts commit to <span className="font-mono">main</span> without
          deploying. Publish triggers production build.
        </p>
      </div>
    </div>
  );
}
