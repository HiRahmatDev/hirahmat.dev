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
  hasUndeployedChanges: boolean;
  isDeploying: boolean;
  latestDeployRunUrl: string | null;
  setDirty: (dirty: boolean) => void;
  clearDirtyNow: () => void;
  markUndeployedChanges: () => void;
  markDeployTriggered: (actionsUrl?: string | null) => void;
  refreshDeployStatus: () => Promise<void>;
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

  const [hasUndeployedChanges, setHasUndeployedChanges] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [latestDeployRunUrl, setLatestDeployRunUrl] = useState<string | null>(
    null,
  );

  const refreshDeployStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/studio/deploy", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        hasUndeployedChanges?: boolean;
        deploying?: boolean;
        latestRunUrl?: string | null;
        source?: "github" | "local-fs" | "unknown";
      };
      if (json.source === "local-fs") {
        // In local-fs mode there is no remote workflow; keep in-session flag intact.
        return;
      }
      setHasUndeployedChanges(Boolean(json.hasUndeployedChanges));
      setIsDeploying(Boolean(json.deploying));
      setLatestDeployRunUrl(json.latestRunUrl || null);
    } catch {
      // Best-effort status check; never block Studio UI
    }
  }, []);

  const markUndeployedChanges = useCallback(() => {
    setIsDeploying(false);
    setHasUndeployedChanges(true);
    if (storageMode === "github") {
      void refreshDeployStatus();
    }
  }, [refreshDeployStatus, storageMode]);

  const markDeployTriggered = useCallback(
    (actionsUrl?: string | null) => {
      setHasUndeployedChanges(false);
      if (storageMode === "github") {
        setIsDeploying(true);
        if (actionsUrl) setLatestDeployRunUrl(actionsUrl);
      } else {
        setIsDeploying(false);
      }
    },
    [storageMode],
  );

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset dirty guard on route change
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate Studio session on mount/route change
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (!user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch deploy status when session becomes active
    void refreshDeployStatus();
  }, [user, refreshDeployStatus]);

  useEffect(() => {
    if (!user || storageMode !== "github" || !isDeploying) return;
    const id = window.setInterval(() => {
      void refreshDeployStatus();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [user, storageMode, isDeploying, refreshDeployStatus]);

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
      hasUndeployedChanges,
      isDeploying,
      latestDeployRunUrl,
      setDirty,
      clearDirtyNow,
      markUndeployedChanges,
      markDeployTriggered,
      refreshDeployStatus,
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
      hasUndeployedChanges,
      isDeploying,
      latestDeployRunUrl,
      setDirty,
      clearDirtyNow,
      markUndeployedChanges,
      markDeployTriggered,
      refreshDeployStatus,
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
