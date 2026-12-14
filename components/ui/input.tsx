"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          "flex w-full min-h-11 md:min-h-10 rounded-xl border border-zinc-200 bg-white px-3 py-2",
          "text-base md:text-sm text-zinc-900 placeholder:text-zinc-400",
          "transition-[border-color,box-shadow,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
          "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-zinc-900/15 focus-visible:border-zinc-400",
          "read-only:bg-zinc-50 read-only:text-zinc-500 read-only:cursor-default",
          "disabled:cursor-not-allowed disabled:opacity-50",
          "aria-invalid:border-red-300 aria-invalid:focus-visible:border-red-400 aria-invalid:focus-visible:outline-red-500/15",
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";
