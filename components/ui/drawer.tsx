"use client";

import * as React from "react";
import { Drawer as BaseDrawer } from "@base-ui/react/drawer";

import { cn } from "@/lib/utils";

export const Drawer = BaseDrawer.Root;
export const DrawerTrigger = BaseDrawer.Trigger;
export const DrawerClose = BaseDrawer.Close;

export interface DrawerContentProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseDrawer.Popup>, "className"> {
  className?: string;
  showHandle?: boolean;
}

export const DrawerContent = React.forwardRef<HTMLDivElement, DrawerContentProps>(
  ({ className, children, showHandle = true, ...props }, ref) => (
    <BaseDrawer.Portal>
      <BaseDrawer.Backdrop className="studio-portal studio-drawer-backdrop fixed inset-0 z-50 bg-black" />
      <BaseDrawer.Viewport className="studio-portal fixed inset-0 z-50 flex items-end justify-center">
        <BaseDrawer.Popup
          ref={ref}
          className={cn(
            "studio-drawer-popup relative w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden",
            "rounded-t-2xl border-t border-x border-zinc-200 bg-white shadow-2xl outline-none",
            "pb-[env(safe-area-inset-bottom,0px)]",
            className,
          )}
          {...props}
        >
          {showHandle ? (
            <div
              aria-hidden="true"
              className="flex justify-center pt-2.5 pb-1 shrink-0 select-none touch-none"
            >
              <span className="h-1.5 w-10 rounded-full bg-zinc-300" />
            </div>
          ) : null}
          <BaseDrawer.Content className="flex flex-col min-h-0 flex-1 overflow-hidden">
            {children}
          </BaseDrawer.Content>
        </BaseDrawer.Popup>
      </BaseDrawer.Viewport>
    </BaseDrawer.Portal>
  ),
);
DrawerContent.displayName = "DrawerContent";

export function DrawerTitle({
  className,
  ...props
}: Omit<React.ComponentPropsWithoutRef<typeof BaseDrawer.Title>, "className"> & {
  className?: string;
}) {
  return (
    <BaseDrawer.Title
      className={cn("text-sm font-semibold text-zinc-900", className)}
      {...props}
    />
  );
}

export function DrawerDescription({
  className,
  ...props
}: Omit<React.ComponentPropsWithoutRef<typeof BaseDrawer.Description>, "className"> & {
  className?: string;
}) {
  return (
    <BaseDrawer.Description
      className={cn("text-xs text-zinc-500", className)}
      {...props}
    />
  );
}
