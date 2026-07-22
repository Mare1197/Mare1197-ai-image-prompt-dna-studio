"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import type { PromptLayer } from "../studio-store";

interface ElementCollectionsDialogProps {
  openLayer: PromptLayer;
  onOpenLayerChange: (layer: PromptLayer) => void;
}

export function ElementCollectionsDialog({
  openLayer,
  onOpenLayerChange,
}: ElementCollectionsDialogProps) {
  const [creating, setCreating] = useState(false);

  return (
    <Dialog
      open={openLayer === "elements"}
      onOpenChange={(open) => {
        onOpenLayerChange(open ? "elements" : null);
        if (!open) setCreating(false);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="dock">Elements</Button>
      </DialogTrigger>
      <DialogContent className="elements-dialog">
        <header className="layer-header">
          <div>
            <p className="layer-kicker">Reusable references</p>
            <DialogTitle>Element collections</DialogTitle>
            <DialogDescription>
              Group reusable people, products, props, or motifs without inventing library content.
            </DialogDescription>
          </div>
        </header>
        {creating ? (
          <Field>
            <FieldLabel htmlFor="collection-name">Collection name</FieldLabel>
            <Input autoFocus id="collection-name" placeholder="Example: Launch campaign cars" />
          </Field>
        ) : (
          <Empty>
            <EmptyTitle>No element collections yet</EmptyTitle>
            <EmptyDescription>
              Create an empty collection, then add only references you choose.
            </EmptyDescription>
            <Button onClick={() => setCreating(true)} type="button">Create collection</Button>
          </Empty>
        )}
        <DialogClose asChild>
          <Button aria-label="Close element collections" type="button" variant="quiet">Close</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
