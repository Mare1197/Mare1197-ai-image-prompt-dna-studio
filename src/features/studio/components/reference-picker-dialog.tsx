"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { RefObject } from "react";
import { useRef, useState } from "react";
import type { PromptLayer } from "../studio-store";

interface ReferencePickerDialogProps {
  openLayer: PromptLayer;
  referenceFiles: readonly File[];
  triggerRef: RefObject<HTMLButtonElement | null>;
  onOpenLayerChange: (layer: PromptLayer) => void;
  onReferenceFilesChange: (files: readonly File[]) => void;
}

export function ReferencePickerDialog({
  openLayer,
  referenceFiles,
  triggerRef,
  onOpenLayerChange,
  onReferenceFilesChange,
}: ReferencePickerDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modalFileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");

  const selectFiles = (files: FileList | null) => {
    const actualFiles = Array.from(files ?? []).filter((file) => file.type.startsWith("image/"));
    if (actualFiles.length > 0) {
      onReferenceFilesChange([...referenceFiles, ...actualFiles]);
      onOpenLayerChange(null);
    }
  };

  return (
    <>
      <Popover
        open={openLayer === "add-images"}
        onOpenChange={(open) => onOpenLayerChange(open ? "add-images" : null)}
      >
        <PopoverTrigger asChild>
          <Button ref={triggerRef} type="button" variant="dock">Add images</Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Add images"
          className="add-images-popover"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <p className="layer-kicker">Reference source</p>
          <Button onClick={() => fileInputRef.current?.click()} type="button">
            Upload from device
          </Button>
          <Input
            ref={fileInputRef}
            accept="image/*"
            aria-label="Choose reference image files"
            className="sr-only"
            multiple
            onChange={(event) => selectFiles(event.target.files)}
            tabIndex={-1}
            type="file"
          />
          <Button onClick={() => onOpenLayerChange("references")} type="button" variant="quiet">
            Select saved references
          </Button>
        </PopoverContent>
      </Popover>

      <Dialog
        open={openLayer === "references"}
        onOpenChange={(open) => onOpenLayerChange(open ? "references" : null)}
      >
        <DialogContent
          className="reference-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <header className="layer-header">
            <div>
              <p className="layer-kicker">Asset library</p>
              <DialogTitle>Saved references</DialogTitle>
              <DialogDescription>
                Saved references will appear here when the asset library is available.
              </DialogDescription>
            </div>
            <DialogClose asChild>
              <Button aria-label="Close saved references" type="button" variant="quiet">Close</Button>
            </DialogClose>
          </header>
          <Input
            aria-label="Search saved references"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search saved references"
            role="searchbox"
            type="search"
            value={search}
          />
          <Empty className="library-empty">
            <EmptyTitle>No saved references yet</EmptyTitle>
            <EmptyDescription>
              Uploads attach only to this prompt and are not saved to a library.
            </EmptyDescription>
            <Button onClick={() => modalFileInputRef.current?.click()} type="button">
              Attach image to this prompt
            </Button>
            <Input
              ref={modalFileInputRef}
              accept="image/*"
              aria-label="Choose reference image files"
              className="sr-only"
              multiple
              onChange={(event) => selectFiles(event.target.files)}
              tabIndex={-1}
              type="file"
            />
          </Empty>
        </DialogContent>
      </Dialog>

      {referenceFiles.length > 0 ? (
        <div className="reference-chips" aria-label="Selected references">
          <p>{referenceFiles.length} selected reference{referenceFiles.length === 1 ? "" : "s"}</p>
          {referenceFiles.map((file, index) => (
            <span className="reference-chip" key={`${file.name}-${file.size}-${index}`}>{file.name}</span>
          ))}
        </div>
      ) : null}
    </>
  );
}
