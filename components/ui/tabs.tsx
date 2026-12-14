"use client";

import * as React from "react";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";

import { cn } from "@/lib/utils";

export const Tabs = BaseTabs.Root;

export interface TabsListProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseTabs.List>, "className"> {
  className?: string;
}

export const TabsList = React.forwardRef<HTMLDivElement, TabsListProps>(
  ({ className, ...props }, ref) => (
    <BaseTabs.List
      ref={ref}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-xl bg-zinc-200/75 p-1 select-none",
        className,
      )}
      {...props}
    />
  ),
);
TabsList.displayName = "TabsList";

export interface TabsTriggerProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseTabs.Tab>, "className"> {
  className?: string;
}

export const TabsTrigger = React.forwardRef<HTMLButtonElement, TabsTriggerProps>(
  ({ className, ...props }, ref) => (
    <BaseTabs.Tab
      ref={ref}
      className={cn(
        "studio-pressable inline-flex items-center justify-center gap-1.5 min-h-11 md:min-h-8 px-3 py-1.5 rounded-lg",
        "text-xs font-medium text-zinc-600 select-none cursor-pointer whitespace-nowrap",
        "hover:text-zinc-900 data-[active]:bg-white data-[active]:text-zinc-900 data-[active]:shadow-2xs",
        "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900",
        "disabled:pointer-events-none disabled:opacity-45",
        className,
      )}
      {...props}
    />
  ),
);
TabsTrigger.displayName = "TabsTrigger";

export interface TabsContentProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseTabs.Panel>, "className"> {
  className?: string;
}

export const TabsContent = React.forwardRef<HTMLDivElement, TabsContentProps>(
  ({ className, ...props }, ref) => (
    <BaseTabs.Panel ref={ref} className={cn("outline-none", className)} {...props} />
  ),
);
TabsContent.displayName = "TabsContent";
