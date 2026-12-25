import type { ComponentPropsWithoutRef, ReactNode } from "react";
import clsx from "clsx";

export function GreenText({
  className,
  children,
  ...rest
}: ComponentPropsWithoutRef<"span"> & { children?: ReactNode }) {
  return (
    <span className={clsx("text-accent", className)} {...rest}>
      {children}
    </span>
  );
}
