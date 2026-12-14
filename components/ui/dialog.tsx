"use client";

import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";

import { cn } from "@/lib/utils";

export const Dialog = BaseDialog.Root;
export const DialogTrigger = BaseDialog.Trigger;
export const DialogPortal = BaseDialog.Portal;
export const DialogClose = BaseDialog.Close;

export interface DialogContentProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseDialog.Popup>, "className"> {
  className?: string;
}

export const DialogContent = React.forwardRef<HTMLDivElement, DialogContentProps>(
  ({ className, children, ...props }, ref) => (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className="studio-portal studio-backdrop fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
      <BaseDialog.Viewport className="studio-portal fixed inset-0 z-50 flex items-center justify-center p-4">
        <BaseDialog.Popup
          ref={ref}
          className={cn(
            "studio-dialog-popup w-full max-w-2xl max-h-[85dvh] rounded-2xl border border-zinc-200 bg-white shadow-xl outline-none flex flex-col overflow-hidden",
            className,
          )}
          {...props}
        >
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Viewport>
    </BaseDialog.Portal>
  ),
);
DialogContent.displayName = "DialogContent";

export function DialogTitle({
  className,
  ...props
}: Omit<React.ComponentPropsWithoutRef<typeof BaseDialog.Title>, "className"> & {
  className?: string;
}) {
  return (
    <BaseDialog.Title
      className={cn("text-sm font-semibold text-zinc-900", className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: Omit<React.ComponentPropsWithoutRef<typeof BaseDialog.Description>, "className"> & {
  className?: string;
}) {
  return (
    <BaseDialog.Description
      className={cn("text-xs text-zinc-500", className)}
      {...props}
    />
  );
}
