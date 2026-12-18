"use client";

import { SmartContactPopover } from "./cta/SmartContactPopover";

export function CTAButton({
  className,
  children,
  align = "start",
}: {
  className?: string;
  children?: React.ReactNode;
  align?: "start" | "center" | "end";
}) {
  return (
    <SmartContactPopover className={className} align={align}>
      {children}
    </SmartContactPopover>
  );
}
