"use client";

import { Toaster as SonnerToaster, type ToasterProps } from "sonner";

export function StudioToaster(props: ToasterProps) {
  return (
    <SonnerToaster
      theme="light"
      position="bottom-right"
      closeButton
      swipeDirections={["right", "bottom"]}
      offset={{ bottom: 20, right: 20 }}
      mobileOffset={{
        bottom: "calc(5.25rem + env(safe-area-inset-bottom, 0px))",
        left: 16,
        right: 16,
      }}
      toastOptions={{
        duration: 4000,
        classNames: {
          toast:
            "rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-lg font-sans text-sm",
          title: "font-medium text-zinc-900",
          description: "text-xs text-zinc-600",
          success: "border-emerald-200 bg-emerald-50 text-emerald-950",
          error: "border-red-200 bg-red-50 text-red-950",
          warning: "border-amber-200 bg-amber-50 text-amber-950",
          actionButton:
            "bg-zinc-900 text-white rounded-lg text-xs font-medium px-2.5 py-1.5",
          closeButton:
            "bg-white border border-zinc-200 text-zinc-500 hover:text-zinc-900",
        },
      }}
      {...props}
    />
  );
}
