"use client";

import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useRef } from "react";

interface ModelPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ModelPopover({ open, onOpenChange }: ModelPopoverProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button ref={triggerRef} type="button" variant="dock">Model</Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Model selection"
        className="model-popover"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <Empty>
          <EmptyTitle>No verified models available yet</EmptyTitle>
          <EmptyDescription>
            Connect a runtime-verified model catalog before preparing provider generation.
          </EmptyDescription>
        </Empty>
      </PopoverContent>
    </Popover>
  );
}
