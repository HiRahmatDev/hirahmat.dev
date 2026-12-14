"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "default"
  | "accent"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive"
  | "warning";

export type ButtonSize = "default" | "sm" | "lg" | "icon" | "icon-sm";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default:
    "bg-zinc-900 text-white hover:bg-zinc-800 active:bg-zinc-950 border border-transparent shadow-2xs",
  accent:
    "bg-accent text-white hover:bg-accent-hover active:bg-accent-active border border-transparent shadow-2xs",
  secondary:
    "bg-zinc-100 text-zinc-900 hover:bg-zinc-200 active:bg-zinc-200/90 border border-transparent",
  outline:
    "bg-white text-zinc-800 hover:bg-zinc-100 active:bg-zinc-100/90 border border-zinc-200",
  ghost:
    "bg-transparent text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 active:bg-zinc-200/70 border border-transparent",
  destructive:
    "bg-red-600 text-white hover:bg-red-700 active:bg-red-800 border border-transparent shadow-2xs",
  warning:
    "bg-white text-amber-800 hover:bg-amber-50 active:bg-amber-100/70 border border-amber-200",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  default: "min-h-11 md:min-h-9 px-3.5 py-2 text-sm rounded-xl gap-1.5",
  sm: "min-h-11 md:min-h-8 px-3 py-1.5 text-xs rounded-xl gap-1.5",
  lg: "min-h-12 md:min-h-10 px-4 py-2.5 text-sm rounded-xl gap-2",
  icon: "size-11 md:size-9 p-0 rounded-xl",
  "icon-sm": "size-11 md:size-8 p-0 rounded-lg",
};

export function buttonVariants({
  variant = "default",
  size = "default",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    "studio-pressable inline-flex items-center justify-center font-medium whitespace-nowrap select-none cursor-pointer",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900",
    "disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={buttonVariants({ variant, size, className })}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
