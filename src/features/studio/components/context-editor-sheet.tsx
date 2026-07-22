"use client";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { PromptLayer, StudioContext } from "../studio-store";

interface ContextEditorSheetProps {
  context: StudioContext;
  openLayer: PromptLayer;
  onContextChange: (context: StudioContext) => void;
  onOpenLayerChange: (layer: PromptLayer) => void;
}

export function ContextEditorSheet({
  context,
  openLayer,
  onContextChange,
  onOpenLayerChange,
}: ContextEditorSheetProps) {
  return (
    <Sheet
      open={openLayer === "context"}
      onOpenChange={(open) => onOpenLayerChange(open ? "context" : null)}
    >
      <SheetTrigger asChild>
        <Button type="button" variant="dock">Context</Button>
      </SheetTrigger>
      <SheetContent side="right">
        <header className="layer-header">
          <div>
            <p className="layer-kicker">Project guidance</p>
            <SheetTitle>Context</SheetTitle>
            <SheetDescription>
              Keep stable intent and visual direction attached to this prompt.
            </SheetDescription>
          </div>
          <SheetClose asChild>
            <Button aria-label="Close context" type="button" variant="quiet">Close</Button>
          </SheetClose>
        </header>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="project-intent">Project intent</FieldLabel>
            <Textarea
              id="project-intent"
              onChange={(event) => onContextChange({
                ...context,
                projectIntent: event.target.value,
              })}
              placeholder="What should this image achieve?"
              value={context.projectIntent}
            />
            <FieldDescription>Describe the goal; this does not rewrite your original prompt.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="visual-direction">Visual direction</FieldLabel>
            <Textarea
              id="visual-direction"
              onChange={(event) => onContextChange({
                ...context,
                visualDirection: event.target.value,
              })}
              placeholder="Mood, story, or composition guidance"
              value={context.visualDirection}
            />
          </Field>
        </FieldGroup>
      </SheetContent>
    </Sheet>
  );
}
