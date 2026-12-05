"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";

export interface StudioUser {
  githubId: number;
  login: string;
  name?: string;
  avatarUrl?: string;
}

interface StudioContextValue {
  basePath: string;
  href: (path: string) => string;
  user: StudioUser | null;
  storageMode: "github" | "local-fs";
  loading: boolean;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<StudioUser | null>(null);
  const [storageMode, setStorageMode] = useState<"github" | "local-fs">("github");
  const [loading, setLoading] = useState(true);

  const basePath = useMemo(() => {
    if (pathname === "/studio" || pathname.startsWith("/studio/")) {
      return "/studio";
    }
    return "";
  }, [pathname]);

  const href = useCallback(
    (target: string) => {
      const normalized = target.startsWith("/") ? target : `/${target}`;
      if (!basePath) return normalized;
      return normalized === "/" ? basePath : `${basePath}${normalized}`;
    },
    [basePath],
  );

  const isLoginRoute =
    pathname === "/login" || pathname === "/studio/login";

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/studio/session", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (res.ok) {
        const json = (await res.json()) as {
          authenticated?: boolean;
          user?: StudioUser;
          storageMode?: "github" | "local-fs";
        };
        if (json.authenticated && json.user) {
          setUser(json.user);
          setStorageMode(json.storageMode || "github");
          setLoading(false);
          return;
        }
      }
      setUser(null);
      if (!isLoginRoute) {
        router.replace(href("/login"));
      }
    } catch {
      setUser(null);
      if (!isLoginRoute) {
        router.replace(href("/login"));
      }
    } finally {
      setLoading(false);
    }
  }, [href, isLoginRoute, router]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/studio/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      setUser(null);
      router.replace(href("/login"));
    }
  }, [href, router]);

  const value = useMemo(
    () => ({
      basePath,
      href,
      user,
      storageMode,
      loading,
      refreshSession,
      logout,
    }),
    [basePath, href, user, storageMode, loading, refreshSession, logout],
  );

  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
  );
}

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error("useStudio must be used inside StudioProvider");
  }
  return ctx;
}
