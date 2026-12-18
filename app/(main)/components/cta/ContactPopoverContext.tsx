"use client";

import React from "react";
import { Toaster as SonnerToaster, toast } from "sonner";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { getEmailHref } from "../constants";
import { CONTACT_EMAIL, getCtaCopy } from "./copy";
import "./cta-popover.css";

interface ContactPopoverContextValue {
  openPopoverId: string | null;
  setOpenPopoverId: (id: string | null) => void;
  copied: boolean;
  copyFallbackOpen: boolean;
  setCopyFallbackOpen: (open: boolean) => void;
  copyEmail: () => Promise<boolean>;
  openEmailCompose: () => void;
}

const ContactPopoverContext =
  React.createContext<ContactPopoverContextValue | null>(null);

export function ContactPopoverProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = useLocale();
  const ctaCopy = getCtaCopy(locale);

  const [openPopoverId, setOpenPopoverId] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState<boolean>(false);
  const [copyFallbackOpen, setCopyFallbackOpen] =
    React.useState<boolean>(false);

  const copiedTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const copyEmail = React.useCallback(async () => {
    const fail = () => {
      setCopied(false);
      setCopyFallbackOpen(true);
      toast.error(ctaCopy.toasts.copyFailedTitle, {
        description: ctaCopy.toasts.copyFailedDesc,
      });
      return false;
    };

    try {
      if (!navigator.clipboard?.writeText) {
        return fail();
      }
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopyFallbackOpen(false);
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 2200);
      toast.success(ctaCopy.toasts.copiedTitle, {
        description: CONTACT_EMAIL,
      });
      return true;
    } catch {
      return fail();
    }
  }, [ctaCopy.toasts]);

  const openEmailCompose = React.useCallback(() => {
    toast.success(ctaCopy.toasts.emailOpened, {
      description: CONTACT_EMAIL,
    });
    window.location.href = getEmailHref(locale);
  }, [ctaCopy.toasts.emailOpened, locale]);

  const value = React.useMemo<ContactPopoverContextValue>(
    () => ({
      openPopoverId,
      setOpenPopoverId,
      copied,
      copyFallbackOpen,
      setCopyFallbackOpen,
      copyEmail,
      openEmailCompose,
    }),
    [
      openPopoverId,
      copied,
      copyFallbackOpen,
      copyEmail,
      openEmailCompose,
    ],
  );

  return (
    <ContactPopoverContext.Provider value={value}>
      {children}
      <SonnerToaster
        theme="light"
        position="top-center"
        offset={{ top: 72 }}
        mobileOffset={{ top: 68, left: 16, right: 16 }}
        style={{ zIndex: 90 }}
        toastOptions={{
          duration: 3200,
          classNames: {
            toast:
              "rounded-[18px] border border-black/10 !bg-white text-foreground shadow-lg font-sans text-sm px-4 py-3",
            title: "font-semibold text-foreground",
            description: "text-xs text-text-gray font-mono",
            success: "border-accent/25 !bg-white text-foreground",
            error: "border-red-200 !bg-red-50 text-red-950",
          },
        }}
      />
    </ContactPopoverContext.Provider>
  );
}

export function useContactPopover() {
  const ctx = React.useContext(ContactPopoverContext);
  if (!ctx) {
    throw new Error(
      "useContactPopover must be used inside ContactPopoverProvider",
    );
  }
  return ctx;
}
