"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Brain,
  Coffee,
  FileText,
  FolderKanban,
  LogOut,
  UserRound,
} from "lucide-react";
import type { MouseEvent, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useStudio } from "./StudioContext";

const NAV_ITEMS = [
  { path: "/", label: "Articles", icon: FileText },
  { path: "/notes", label: "Catatan", icon: Coffee },
  { path: "/brain", label: "Brain", icon: Brain },
  { path: "/projects", label: "Projects", icon: FolderKanban },
  { path: "/resume", label: "Resume", icon: UserRound },
  { path: "/analytics", label: "Statistik", icon: BarChart3 },
];

export function StudioShell({
  children,
  hasMobileActionBar = false,
}: {
  children: ReactNode;
  hasMobileActionBar?: boolean;
}) {
  const pathname = usePathname();
  const {
    href,
    user,
    storageMode,
    loading,
    isDirty,
    hasUndeployedChanges,
    isDeploying,
    latestDeployRunUrl,
    navigate,
    logout,
  } = useStudio();

  function handleNavClick(event: MouseEvent<HTMLAnchorElement>, target: string) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (isDirty && target !== pathname) {
      event.preventDefault();
      navigate(target);
    }
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-sm text-zinc-500">
        Verifying session…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-sm text-zinc-500">
        Redirecting to sign in…
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-zinc-200 pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 md:gap-6 min-w-0">
            <Link
              href={href("/")}
              onClick={(e) => handleNavClick(e, href("/"))}
              className="flex items-center gap-2 font-semibold text-sm tracking-tight text-zinc-900 shrink-0 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 rounded-lg"
            >
              <span className="inline-flex size-6 items-center justify-center rounded-md bg-accent text-white text-xs font-mono font-bold">
                H
              </span>
              <span>Studio</span>
              <span className="hidden sm:inline text-zinc-500 font-normal font-mono text-xs">
                hirahmat.dev
              </span>
            </Link>

            <nav
              aria-label="Studio navigation"
              className="hidden md:flex items-center gap-1"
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
                    onClick={(e) => handleNavClick(e, target)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "studio-pressable inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg text-sm font-medium select-none",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900",
                      isActive
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDirty ? (
              <span className="inline-flex md:hidden items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 select-none">
                <span className="size-1.5 rounded-full bg-amber-500" />
                <span>Unsaved</span>
              </span>
            ) : isDeploying ? (
              <a
                href={latestDeployRunUrl || "#"}
                target={latestDeployRunUrl ? "_blank" : undefined}
                rel={latestDeployRunUrl ? "noopener noreferrer" : undefined}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-sky-50 text-sky-800 border border-sky-200 select-none"
              >
                <span className="size-1.5 rounded-full bg-sky-500 animate-pulse" />
                <span>Deploying…</span>
              </a>
            ) : hasUndeployedChanges ? (
              <span
                title="Changes saved on main have not been deployed to production yet"
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 select-none"
              >
                <span className="size-1.5 rounded-full bg-emerald-500" />
                <span>Pending deploy</span>
              </span>
            ) : null}
            <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono bg-zinc-100 text-zinc-600 border border-zinc-200 select-none">
              {storageMode === "local-fs" ? "local fs" : "github:main"}
            </span>
            <span className="hidden sm:inline text-xs font-mono text-zinc-600">
              @{user.login}
            </span>
            <Button
              variant="outline"
              size="sm"
              aria-label="Sign out"
              onClick={() => void logout()}
              className="min-w-11 min-h-11 sm:min-w-0 md:min-h-8 px-2.5 text-zinc-600 hover:text-zinc-900"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>

        {/* Mobile segmented navigation bar (2 rows of 3, >=44px tap targets, 0px overflow at 390px) */}
        <nav
          aria-label="Studio navigation"
          className="md:hidden border-t border-zinc-100 px-2 py-1.5 grid grid-cols-3 gap-1"
        >
          {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
            const target = href(path);
            const isActive =
              path === "/"
                ? pathname === target || pathname.startsWith(href("/articles"))
                : pathname === target || pathname.startsWith(`${target}/`);

            return (
              <Link
                key={path}
                href={target}
                onClick={(e) => handleNavClick(e, target)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "studio-pressable inline-flex items-center justify-center gap-1 min-h-11 px-1.5 py-1.5 rounded-xl text-xs font-medium select-none whitespace-nowrap",
                  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900",
                  isActive
                    ? "bg-zinc-900 text-white shadow-2xs"
                    : "text-zinc-600 active:bg-zinc-100",
                )}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main
        className={cn(
          "flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8",
          hasMobileActionBar
            ? "pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:pb-8"
            : "pb-[calc(2rem+env(safe-area-inset-bottom,0px))] md:pb-8",
        )}
      >
        {children}
      </main>
    </div>
  );
}
