"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, FolderKanban, LogOut, UserRound } from "lucide-react";
import type { ReactNode } from "react";

import { useStudio } from "./StudioContext";

const NAV_ITEMS = [
  { path: "/", label: "Articles", icon: FileText },
  { path: "/projects", label: "Projects", icon: FolderKanban },
  { path: "/resume", label: "Resume", icon: UserRound },
];

export function StudioShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { href, user, storageMode, loading, logout } = useStudio();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-zinc-500">
        Verifying session…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-zinc-500">
        Redirecting to sign in…
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href={href("/")}
              className="flex items-center gap-2 font-semibold text-sm tracking-tight text-zinc-900 shrink-0"
            >
              <span className="inline-flex size-6 items-center justify-center rounded-md bg-accent text-white text-xs font-mono font-bold">
                H
              </span>
              <span>Studio</span>
              <span className="hidden sm:inline text-zinc-400 font-normal font-mono text-xs">
                hirahmat.dev
              </span>
            </Link>

            <nav
              aria-label="Studio navigation"
              className="flex items-center gap-1"
            >
              {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
                const target = href(path);
                const isActive =
                  path === "/"
                    ? pathname === target ||
                      pathname.startsWith(href("/articles"))
                    : pathname === target || pathname.startsWith(`${target}/`);

                return (
                  <Link
                    key={path}
                    href={target}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
                    }`}
                  >
                    <Icon className="size-3.5" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono bg-zinc-100 text-zinc-600 border border-zinc-200">
              {storageMode === "local-fs" ? "local fs" : "github:main"}
            </span>
            <span className="hidden sm:inline text-xs font-mono text-zinc-600">
              @{user.login}
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 border border-zinc-200 cursor-pointer transition-colors"
            >
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
