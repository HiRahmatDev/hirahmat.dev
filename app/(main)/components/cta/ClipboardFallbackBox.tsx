"use client";

import React from "react";
import { AlertCircle, X } from "lucide-react";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { CONTACT_EMAIL, getCtaCopy } from "./copy";

export function ClipboardFallbackBox({
  onDismiss,
  tone = "light",
}: {
  onDismiss?: () => void;
  tone?: "light" | "emerald";
}) {
  const locale = useLocale();
  const ctaCopy = getCtaCopy(locale);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleSelect = () => {
    inputRef.current?.focus();
    inputRef.current?.select();
  };

  const isEmerald = tone === "emerald";

  return (
    <div
      role="alert"
      className={
        isEmerald
          ? "rounded-[14px] border border-white/30 bg-black/20 p-3 text-white space-y-2"
          : "rounded-[14px] border border-amber-300/80 bg-amber-50/90 p-3 text-foreground space-y-2"
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <AlertCircle
            className={
              isEmerald
                ? "size-4 shrink-0 mt-0.5 text-white"
                : "size-4 shrink-0 mt-0.5 text-amber-700"
            }
            aria-hidden="true"
          />
          <div className="space-y-0.5 text-xs leading-relaxed">
            <p className="font-semibold">{ctaCopy.popover.fallbackTitle}</p>
            <p className={isEmerald ? "text-white/85" : "text-text-gray"}>
              {ctaCopy.popover.fallbackHint}
            </p>
          </div>
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={ctaCopy.popover.closeLabel}
            className={
              isEmerald
                ? "p-1 rounded-md text-white/80 hover:text-white focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
                : "p-1 rounded-md text-text-gray hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
            }
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          readOnly
          value={CONTACT_EMAIL}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={CONTACT_EMAIL}
          className={
            isEmerald
              ? "flex-1 min-w-0 rounded-lg border border-white/30 bg-white/15 px-2.5 py-1.5 font-mono text-xs text-white focus-visible:outline-2 focus-visible:outline-white"
              : "flex-1 min-w-0 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 font-mono text-xs text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          }
        />
        <button
          type="button"
          onClick={handleSelect}
          className={
            isEmerald
              ? "cta-pressable shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-accent cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              : "cta-pressable shrink-0 rounded-lg bg-foreground px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
          }
        >
          {ctaCopy.popover.selectEmail}
        </button>
      </div>
    </div>
  );
}
