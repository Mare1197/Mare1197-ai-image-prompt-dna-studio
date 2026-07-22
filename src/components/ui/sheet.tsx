"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { ComponentPropsWithoutRef, ElementRef } from "react";
import { forwardRef } from "react";

export const Sheet = DialogPrimitive.Root;
export const SheetClose = DialogPrimitive.Close;
export const SheetDescription = DialogPrimitive.Description;
export const SheetTitle = DialogPrimitive.Title;
export const SheetTrigger = DialogPrimitive.Trigger;

export const SheetContent = forwardRef<
  ElementRef<typeof DialogPrimitive.Content>,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    side?: "right";
  }
>(function SheetContent({ className = "", side = "right", ...props }, ref) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="layer-overlay" />
      <DialogPrimitive.Content
        ref={ref}
        className={`sheet-content ${className}`.trim()}
        data-side={side}
        {...props}
      />
    </DialogPrimitive.Portal>
  );
});
