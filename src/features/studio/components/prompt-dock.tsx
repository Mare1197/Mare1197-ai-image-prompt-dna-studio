"use client";

import { composeFinalPrompt } from "@/domain/prompts/final-prompt";
import type { ProviderEndpoint } from "@/domain/generations/types";
import { Sparkles } from "lucide-react";
import { useRef } from "react";
import type {
  PreparedGenerationIntent,
  PresetSize,
  PromptLayer,
  StudioContext,
} from "../studio-store";
import { ContextEditorSheet } from "./context-editor-sheet";
import { ElementCollectionsDialog } from "./element-collections-dialog";
import { FinalPromptPreview } from "./final-prompt-preview";
import { ModelPopover } from "./model-popover";
import { PresetSizePopover } from "./preset-size-popover";
import { QuotaPrivacyNotice } from "./quota-privacy-notice";
import { ReferencePickerDialog } from "./reference-picker-dialog";

export type { PresetSize } from "../studio-store";
export { PROMPT_PRESETS } from "./preset-size-popover";

export function composeProviderBoundText(
  sourceText: string,
  context: StudioContext,
): string {
  const contextLines = [
    context.projectIntent.trim()
      ? `Project intent: ${context.projectIntent.trim()}`
      : null,
    context.visualDirection.trim()
      ? `Visual direction: ${context.visualDirection.trim()}`
      : null,
  ].filter((line): line is string => line !== null);

  if (contextLines.length === 0) return sourceText;

  return `${sourceText}\n\nContext\n${contextLines.join("\n")}`;
}

interface PromptDockProps {
  context: StudioContext;
  openLayer: PromptLayer;
  preset: PresetSize;
  prompt: string;
  preferredEndpointId: string | null;
  references: PreparedGenerationIntent["references"];
  selectedEndpoint: ProviderEndpoint | null;
  onContextChange: (context: StudioContext) => void;
  onOpenLayerChange: (layer: PromptLayer) => void;
  onPreparedIntent: (intent: PreparedGenerationIntent) => void;
  onPresetChange: (preset: PresetSize) => void;
  onPromptChange: (prompt: string) => void;
  onReferencesChange: (
    references: PreparedGenerationIntent["references"],
  ) => void;
  onSelectedEndpointChange: (endpoint: ProviderEndpoint) => void;
}

export function PromptDock({
  context,
  openLayer,
  preset,
  prompt,
  preferredEndpointId,
  references,
  selectedEndpoint,
  onContextChange,
  onOpenLayerChange,
  onPreparedIntent,
  onPresetChange,
  onPromptChange,
  onReferencesChange,
  onSelectedEndpointChange,
}: PromptDockProps) {
  const addImagesTriggerRef = useRef<HTMLButtonElement>(null);
  const providerBoundPrompt = composeProviderBoundText(prompt, context);

  const prepareIntent = async () => {
    if (!selectedEndpoint) return;
    const finalPrompt = await composeFinalPrompt({
      sourceText: prompt,
      providerBoundText: providerBoundPrompt,
    });
    onPreparedIntent({
      context,
      finalPrompt,
      endpoint: selectedEndpoint,
      preset,
      references,
    });
  };

  return (
    <section className="prompt-dock" aria-label="Prompt dock" data-slot="prompt-dock">
      <div className="prompt-heading">
        <label htmlFor="studio-prompt">Describe what you want to create</label>
        <button
          className="clear-prompt"
          disabled={!prompt}
          onClick={() => onPromptChange("")}
          type="button"
        >
          Clear prompt
        </button>
      </div>
      <textarea
        data-autogrow="true"
        id="studio-prompt"
        name="prompt"
        onChange={(event) => onPromptChange(event.target.value)}
        onInput={(event) => {
          event.currentTarget.style.height = "auto";
          event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 224)}px`;
        }}
        placeholder="Describe what you want to create…"
        rows={3}
        value={prompt}
      />
      <FinalPromptPreview providerBoundPrompt={providerBoundPrompt} />
      <div className="prompt-controls" role="group" aria-label="Prompt controls">
        <div className="prompt-control-group">
          <ModelPopover
            open={openLayer === "model"}
            preferredEndpointId={preferredEndpointId}
            selectedEndpoint={selectedEndpoint}
            onOpenChange={(open) => onOpenLayerChange(open ? "model" : null)}
            onSelectedEndpointChange={onSelectedEndpointChange}
          />
          <ReferencePickerDialog
            openLayer={openLayer}
            references={references}
            triggerRef={addImagesTriggerRef}
            onOpenLayerChange={onOpenLayerChange}
            onReferencesChange={onReferencesChange}
          />
          <PresetSizePopover
            open={openLayer === "preset-size"}
            preset={preset}
            onOpenChange={(open) => onOpenLayerChange(open ? "preset-size" : null)}
            onPresetChange={onPresetChange}
          />
          <ContextEditorSheet
            context={context}
            openLayer={openLayer}
            onContextChange={onContextChange}
            onOpenLayerChange={onOpenLayerChange}
          />
          <ElementCollectionsDialog
            openLayer={openLayer}
            onOpenLayerChange={onOpenLayerChange}
          />
        </div>
        <button
          aria-label="Generate"
          className="generate-button"
          disabled={
            !prompt.trim() ||
            !selectedEndpoint ||
            (references.length > 0 && !selectedEndpoint.supportsReferences)
          }
          onClick={prepareIntent}
          type="button"
        >
          <Sparkles aria-hidden="true" size={16} />
          Review & generate
        </button>
      </div>
      {!selectedEndpoint ? (
        <p className="dock-assist">Choose a live hosted model to prepare generation.</p>
      ) : references.length > 0 && !selectedEndpoint.supportsReferences ? (
        <p className="dock-assist dock-assist-warning" role="alert">
          This verified text-to-image route does not accept reference images.
          Remove them or choose a route marked reference-compatible.
        </p>
      ) : null}
      <QuotaPrivacyNotice />
    </section>
  );
}
