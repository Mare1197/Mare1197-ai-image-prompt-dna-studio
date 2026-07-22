"use client";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { PresetSize } from "../studio-store";
import { useRef } from "react";

export const PROMPT_PRESETS: ReadonlyArray<{
  value: PresetSize;
  label: string;
  ratio: string;
}> = [
  { value: "square", label: "Square", ratio: "1:1" },
  { value: "portrait", label: "Portrait", ratio: "4:5" },
  { value: "story", label: "Story", ratio: "9:16" },
  { value: "landscape", label: "Landscape", ratio: "16:9" },
];

interface PresetSizePopoverProps {
  open: boolean;
  preset: PresetSize;
  onOpenChange: (open: boolean) => void;
  onPresetChange: (preset: PresetSize) => void;
}

export function PresetSizePopover({
  open,
  preset,
  onOpenChange,
  onPresetChange,
}: PresetSizePopoverProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = PROMPT_PRESETS.find((item) => item.value === preset)!;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button ref={triggerRef} className="dock-control" type="button">
          <span className={`ratio-shape ratio-${selected.value}`} aria-hidden="true" />
          {selected.label} ({selected.ratio})
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        className="preset-popover"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <fieldset className="preset-options">
          <legend>Preset size</legend>
          <div role="radiogroup" aria-label="Preset size">
            {PROMPT_PRESETS.map((item) => (
              <label className="preset-option" key={item.value}>
                <input
                  checked={preset === item.value}
                  name="preset-size"
                  onChange={() => {
                    onPresetChange(item.value);
                    onOpenChange(false);
                  }}
                  type="radio"
                  value={item.value}
                />
                <span className={`ratio-shape ratio-${item.value}`} aria-hidden="true" />
                <span>{item.label} ({item.ratio})</span>
              </label>
            ))}
          </div>
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}
