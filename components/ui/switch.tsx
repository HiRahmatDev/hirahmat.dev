"use client";

import * as React from "react";
import { Switch as BaseSwitch } from "@base-ui/react/switch";

import { cn } from "@/lib/utils";

export interface SwitchProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseSwitch.Root>, "className"> {
  className?: string;
}

export const Switch = React.forwardRef<HTMLElement, SwitchProps>(
  ({ className, ...props }, ref) => {
    return (
      <BaseSwitch.Root
        ref={ref}
        className={cn(
          "peer relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent select-none after:content-[''] after:absolute after:-inset-y-2.5 after:inset-x-0",
          "bg-zinc-200 data-[checked]:bg-accent",
          "transition-[background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900",
          "disabled:cursor-not-allowed disabled:opacity-45",
          className,
        )}
        {...props}
      >
        <BaseSwitch.Thumb
          className={cn(
            "pointer-events-none block size-5 rounded-full bg-white shadow-sm",
            "translate-x-0 data-[checked]:translate-x-5",
            "transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
          )}
        />
      </BaseSwitch.Root>
    );
  },
);
Switch.displayName = "Switch";
