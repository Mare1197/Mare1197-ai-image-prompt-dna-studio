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
  const [draftName, setDraftName] = useState("");
  const [collections, setCollections] = useState<string[]>([]);

  const cancelCreate = () => {
    setCreating(false);
    setDraftName("");
  };

  const createCollection = () => {
    const name = draftName.trim();
    if (!name) return;
    setCollections((current) => [...current, name]);
    cancelCreate();
  };

  return (
    <Dialog
      open={openLayer === "elements"}
      onOpenChange={(open) => {
        onOpenLayerChange(open ? "elements" : null);
        if (!open) cancelCreate();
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
              Organize reusable people, products, props, or motifs for this session.
            </DialogDescription>
          </div>
        </header>
        {creating ? (
          <div className="collection-create-form">
            <Field>
              <FieldLabel htmlFor="collection-name">Collection name</FieldLabel>
              <Input
                autoFocus
                id="collection-name"
                onChange={(event) => setDraftName(event.target.value)}
                placeholder="Example: Launch campaign cars"
                value={draftName}
              />
            </Field>
            <div className="collection-actions">
              <Button disabled={!draftName.trim()} onClick={createCollection} type="button">
                Create
              </Button>
              <Button onClick={cancelCreate} type="button" variant="quiet">Cancel</Button>
            </div>
          </div>
        ) : collections.length === 0 ? (
          <Empty>
            <EmptyTitle>No element collections yet</EmptyTitle>
            <EmptyDescription>
              Create a session-only collection, then add only references you choose.
            </EmptyDescription>
            <Button onClick={() => setCreating(true)} type="button">Create collection</Button>
          </Empty>
        ) : (
          <div className="session-collections">
            <p>Session only — these collections are not saved.</p>
            <ul>
              {collections.map((collection) => (
                <li key={collection}>
                  <span>{collection}</span>
                  <Button
                    aria-label={`Remove ${collection}`}
                    onClick={() => setCollections((current) => current.filter((item) => item !== collection))}
                    type="button"
                    variant="quiet"
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
            <Button onClick={() => setCreating(true)} type="button">Create collection</Button>
          </div>
        )}
        <DialogClose asChild>
          <Button aria-label="Close element collections" type="button" variant="quiet">Close</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
