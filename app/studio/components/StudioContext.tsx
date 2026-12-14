"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";

import { ConfirmAlertDialog } from "@/components/ui/alert-dialog";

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
  isDirty: boolean;
  setDirty: (dirty: boolean) => void;
  clearDirtyNow: () => void;
  confirmLeave: (onProceed: () => void) => void;
  navigate: (target: string) => void;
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

  const [isDirty, setIsDirtyState] = useState(false);
  const dirtyRef = useRef(false);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);

  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
    setIsDirtyState(dirty);
  }, []);

  const clearDirtyNow = useCallback(() => {
    dirtyRef.current = false;
    setIsDirtyState(false);
    pendingActionRef.current = null;
    setLeaveDialogOpen(false);
  }, []);

  useEffect(() => {
    clearDirtyNow();
  }, [pathname, clearDirtyNow]);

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

  const confirmLeave = useCallback((onProceed: () => void) => {
    if (!dirtyRef.current) {
      onProceed();
      return;
    }
    pendingActionRef.current = onProceed;
    setLeaveDialogOpen(true);
  }, []);

  const navigate = useCallback(
    (target: string) => {
      const resolved = target.startsWith(basePath || "/")
        ? target
        : href(target);
      if (resolved === pathname) return;
      confirmLeave(() => {
        router.push(resolved);
      });
    },
    [basePath, confirmLeave, href, pathname, router],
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

  const performLogout = useCallback(async () => {
    clearDirtyNow();
    try {
      await fetch("/api/studio/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      setUser(null);
      router.replace(href("/login"));
    }
  }, [clearDirtyNow, href, router]);

  const logout = useCallback(async () => {
    if (dirtyRef.current) {
      confirmLeave(() => {
        void performLogout();
      });
      return;
    }
    await performLogout();
  }, [confirmLeave, performLogout]);

  const value = useMemo(
    () => ({
      basePath,
      href,
      user,
      storageMode,
      loading,
      isDirty,
      setDirty,
      clearDirtyNow,
      confirmLeave,
      navigate,
      refreshSession,
      logout,
    }),
    [
      basePath,
      href,
      user,
      storageMode,
      loading,
      isDirty,
      setDirty,
      clearDirtyNow,
      confirmLeave,
      navigate,
      refreshSession,
      logout,
    ],
  );

  return (
    <StudioContext.Provider value={value}>
      {children}
      <ConfirmAlertDialog
        open={leaveDialogOpen}
        onOpenChange={(open) => {
          setLeaveDialogOpen(open);
          if (!open) pendingActionRef.current = null;
        }}
        title="Discard unsaved changes?"
        description="You have unsaved edits on this page. Leaving now will discard them."
        cancelLabel="Stay"
        confirmLabel="Discard & Leave"
        confirmVariant="destructive"
        onConfirm={() => {
          const action = pendingActionRef.current;
          clearDirtyNow();
          action?.();
        }}
      />
    </StudioContext.Provider>
  );
}

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error("useStudio must be used inside StudioProvider");
  }
  return ctx;
}
