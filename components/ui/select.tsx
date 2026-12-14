"use client";

import * as React from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

export const Select = BaseSelect.Root;
export const SelectValue = BaseSelect.Value;
export const SelectGroup = BaseSelect.Group;

export interface SelectTriggerProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseSelect.Trigger>, "className"> {
  className?: string;
}

export const SelectTrigger = React.forwardRef<HTMLButtonElement, SelectTriggerProps>(
  ({ className, children, ...props }, ref) => (
    <BaseSelect.Trigger
      ref={ref}
      className={cn(
        "flex w-full min-h-11 md:min-h-10 items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2",
        "text-base md:text-sm text-zinc-900 select-none cursor-pointer",
        "transition-[border-color,box-shadow,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
        "hover:bg-zinc-50/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-zinc-900/15 focus-visible:border-zinc-400",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="truncate text-left">{children}</span>
      <BaseSelect.Icon className="shrink-0 text-zinc-400">
        <ChevronDown className="size-4" />
      </BaseSelect.Icon>
    </BaseSelect.Trigger>
  ),
);
SelectTrigger.displayName = "SelectTrigger";

export interface SelectContentProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseSelect.Popup>, "className"> {
  className?: string;
  sideOffset?: number;
}

export const SelectContent = React.forwardRef<HTMLDivElement, SelectContentProps>(
  ({ className, children, sideOffset = 6, ...props }, ref) => (
    <BaseSelect.Portal>
      <BaseSelect.Positioner
        sideOffset={sideOffset}
        alignItemWithTrigger={false}
        className="studio-portal z-50 outline-none"
      >
        <BaseSelect.Popup
          ref={ref}
          className={cn(
            "studio-select-popup min-w-[var(--anchor-width)] max-h-[min(18rem,var(--available-height))] overflow-y-auto overscroll-contain",
            "rounded-xl border border-zinc-200 bg-white p-1 shadow-lg outline-none",
            className,
          )}
          {...props}
        >
          <BaseSelect.List className="space-y-0.5">{children}</BaseSelect.List>
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  ),
);
SelectContent.displayName = "SelectContent";

export interface SelectItemProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseSelect.Item>, "className"> {
  className?: string;
}

export const SelectItem = React.forwardRef<HTMLDivElement, SelectItemProps>(
  ({ className, children, value, ...props }, ref) => (
    <BaseSelect.Item
      ref={ref}
      value={value}
      data-value={typeof value === "string" ? value : undefined}
      className={cn(
        "relative flex w-full min-h-11 md:min-h-8 cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-1.5",
        "text-base md:text-sm text-zinc-800 outline-none",
        "data-[highlighted]:bg-zinc-100 data-[highlighted]:text-zinc-950",
        "data-[selected]:font-medium data-[selected]:text-zinc-950",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-45",
        className,
      )}
      {...props}
    >
      <BaseSelect.ItemText className="truncate">{children}</BaseSelect.ItemText>
      <BaseSelect.ItemIndicator className="shrink-0 text-accent">
        <Check className="size-4" />
      </BaseSelect.ItemIndicator>
    </BaseSelect.Item>
  ),
);
SelectItem.displayName = "SelectItem";
