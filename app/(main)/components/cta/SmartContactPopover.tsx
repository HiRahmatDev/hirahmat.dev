"use client";

import React from "react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import {
  ArrowUpRight,
  Check,
  Copy,
  Mail,
  MessageCircle,
  MessageSquare,
} from "lucide-react";
import { twMerge } from "tailwind-merge";

import { trackEvent } from "@/app/lib/analytics/client";
import { useLocale } from "@/app/lib/i18n/LocaleContext";
import {
  CONTACT_EMAIL,
  CONTACT_LINKS,
  getCtaCopy,
  WHATSAPP_ROUTE_PATH,
} from "./copy";
import { useContactPopover } from "./ContactPopoverContext";
import { ClipboardFallbackBox } from "./ClipboardFallbackBox";

export function SmartContactPopover({
  className,
  children,
  align = "start",
}: {
  className?: string;
  children?: React.ReactNode;
  align?: "start" | "center" | "end";
}) {
  const locale = useLocale();
  const ctaCopy = getCtaCopy(locale);
  const popoverId = React.useId();
  const {
    openPopoverId,
    setOpenPopoverId,
    copied,
    copyFallbackOpen,
    setCopyFallbackOpen,
    copyEmail,
    openEmailCompose,
  } = useContactPopover();

  const open = openPopoverId === popoverId;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpenPopoverId(nextOpen ? popoverId : null);
    if (nextOpen) {
      trackEvent("contact_open", { location: "contact_popover" });
    } else {
      setCopyFallbackOpen(false);
    }
  };

  return (
    <BasePopover.Root open={open} onOpenChange={handleOpenChange}>
      <BasePopover.Trigger
        className={twMerge("cta-button animate-hover", className)}
      >
        <MessageSquare aria-hidden="true" />
        <span className="hidden sm:inline">
          {children ?? ctaCopy.desktopTrigger}
        </span>
        <span className="inline sm:hidden">
          {children ?? ctaCopy.mobileTrigger}
        </span>
      </BasePopover.Trigger>

      <BasePopover.Portal>
        <BasePopover.Positioner
          side="bottom"
          align={align}
          sideOffset={10}
          collisionPadding={16}
          className="cta-portal z-50"
        >
          <BasePopover.Popup className="cta-popover-popup w-[316px] max-w-[calc(100vw-2rem)] rounded-[20px] border border-black/10 bg-white p-1.5 shadow-xl outline-none">
            <div className="space-y-0.5">
              {/* Row 1: WhatsApp (via server redirect) */}
              <a
                href={`${WHATSAPP_ROUTE_PATH}?lang=${locale}`}
                target="_blank"
                rel="noopener noreferrer"
                data-analytics-handled="true"
                onClick={() => {
                  trackEvent("whatsapp_click", { location: "contact_popover" });
                  setOpenPopoverId(null);
                }}
                className="cta-menu-row cta-pressable w-full flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f6f6f6] text-text-accent">
                  <MessageCircle className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground leading-tight">
                    {ctaCopy.popover.whatsappTitle}
                  </span>
                  <span className="block text-xs text-text-gray truncate mt-0.5">
                    {ctaCopy.popover.whatsappSub}
                  </span>
                </span>
                <ArrowUpRight
                  className="size-4 shrink-0 text-text-gray/70"
                  aria-hidden="true"
                />
              </a>

              {/* Row 2: Copy email */}
              <button
                type="button"
                onClick={() => void copyEmail()}
                className="cta-menu-row cta-pressable w-full flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f6f6f6] text-foreground">
                  <Copy
                    className="cta-swap-layer absolute size-4"
                    data-active={copied ? "false" : "true"}
                    aria-hidden="true"
                  />
                  <Check
                    className="cta-swap-layer absolute size-4 text-accent"
                    data-active={copied ? "true" : "false"}
                    aria-hidden="true"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground leading-tight">
                    {copied
                      ? ctaCopy.popover.copyDone
                      : ctaCopy.popover.copyTitle}
                  </span>
                  <span className="block text-xs font-mono text-text-gray truncate mt-0.5">
                    {CONTACT_EMAIL}
                  </span>
                </span>
              </button>

              {/* Row 3: Send email */}
              <button
                type="button"
                onClick={() => {
                  openEmailCompose();
                  setOpenPopoverId(null);
                }}
                className="cta-menu-row cta-pressable w-full flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f6f6f6] text-foreground">
                  <Mail className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground leading-tight">
                    {ctaCopy.popover.emailTitle}
                  </span>
                  <span className="block text-xs text-text-gray truncate mt-0.5">
                    {ctaCopy.popover.emailSub}
                  </span>
                </span>
                <ArrowUpRight
                  className="size-4 shrink-0 text-text-gray/70"
                  aria-hidden="true"
                />
              </button>

              {/* Row 4: LinkedIn */}
              <a
                href={CONTACT_LINKS.linkedin.url}
                target="_blank"
                rel="noopener noreferrer"
                data-analytics-handled="true"
                onClick={() => {
                  trackEvent("linkedin_click", {
                    location: "contact_popover",
                    target: "linkedin.com",
                  });
                  setOpenPopoverId(null);
                }}
                className="cta-menu-row cta-pressable w-full flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f6f6f6] text-xs font-mono font-bold text-foreground">
                  in
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground leading-tight">
                    {CONTACT_LINKS.linkedin.label}
                  </span>
                  <span className="block text-xs text-text-gray truncate mt-0.5">
                    {ctaCopy.popover.linkedinSub}
                  </span>
                </span>
                <ArrowUpRight
                  className="size-4 shrink-0 text-text-gray/70"
                  aria-hidden="true"
                />
              </a>
            </div>

            {copyFallbackOpen ? (
              <div className="mt-2 pt-2 border-t border-black/8 px-1 pb-1">
                <ClipboardFallbackBox
                  onDismiss={() => setCopyFallbackOpen(false)}
                />
              </div>
            ) : null}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
