"use client";

import { composeFinalPrompt } from "@/domain/prompts/final-prompt";
import type { ProviderEndpoint } from "@/domain/generations/types";
import { ChevronDown, ChevronUp, GripHorizontal, Sparkles } from "lucide-react";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useMemo,
  useRef,
} from "react";
import { useWorkspaceStore } from "@/features/workspace/workspace-store";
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
import { PromptArchitectToolbar } from "./prompt-architect-toolbar";
import { QuotaPrivacyNotice } from "./quota-privacy-notice";
import { ReferencePickerDialog } from "./reference-picker-dialog";
import { buildStudioPrompt } from "../studio-prompt-engine";
import type { SelectedReference } from "../studio-store";
import { lintAndScorePrompt } from "@studio/prompt-quality";

export type { PresetSize } from "../studio-store";
export { PROMPT_PRESETS } from "./preset-size-popover";

export function composeProviderBoundText(
  sourceText: string,
  context: StudioContext,
  preset: PresetSize = "landscape",
  references: readonly SelectedReference[] = [],
): string {
  if (!sourceText.trim()) return "";
  return buildStudioPrompt({
    rawPrompt: sourceText,
    projectIntent: context.projectIntent,
    visualDirection: context.visualDirection,
    presetSize: preset,
    references,
  }).composition.cleanRenderPrompt;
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
  onSavePrompt: () => Promise<void> | void;
  onStatus: (message: string) => void;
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
  onSavePrompt,
  onStatus,
}: PromptDockProps) {
  const addImagesTriggerRef = useRef<HTMLButtonElement>(null);
  const dockCollapsed = useWorkspaceStore((state) => state.dockCollapsed);
  const dockHeight = useWorkspaceStore((state) => state.dockHeight);
  const setDockCollapsed = useWorkspaceStore(
    (state) => state.setDockCollapsed,
  );
  const setDockHeight = useWorkspaceStore((state) => state.setDockHeight);
  const activeSession = useMemo(() => {
    if (!prompt.trim()) return { value: null, error: null };
    try {
      return {
        value: buildStudioPrompt({
          rawPrompt: prompt,
          projectIntent: context.projectIntent,
          visualDirection: context.visualDirection,
          presetSize: preset,
          references,
        }),
        error: null,
      };
    } catch (error) {
      return {
        value: null,
        error:
          error instanceof Error
            ? error.message
            : "Prompt DNA could not produce a clean render prompt.",
      };
    }
  }, [context.projectIntent, context.visualDirection, preset, prompt, references]);
  const providerBoundPrompt =
    activeSession.value?.composition.cleanRenderPrompt ?? "";
  const qualityReport = activeSession.value
    ? lintAndScorePrompt(activeSession.value.dna)
    : null;

  const prepareIntent = async () => {
    if (!selectedEndpoint || !activeSession.value) return;
    const finalPrompt = await composeFinalPrompt({
      sourceText: prompt,
      providerBoundText: providerBoundPrompt,
    });
    onPreparedIntent({
      activeComposition: activeSession.value.composition,
      activeDna: activeSession.value.dna,
      context,
      finalPrompt,
      endpoint: selectedEndpoint,
      preset,
      references,
    });
  };

  const resizeDock = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = dockHeight;
    const handleMove = (moveEvent: PointerEvent) => {
      setDockHeight(startHeight + startY - moveEvent.clientY);
    };
    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  return (
    <section
      className="prompt-dock"
      aria-label="Prompt dock"
      data-collapsed={dockCollapsed}
      data-slot="prompt-dock"
      style={
        {
          "--prompt-dock-height": `${dockHeight}px`,
        } as CSSProperties
      }
    >
      <div className="prompt-dock-resize-row">
        <div
          aria-label="Resize prompt dock"
          aria-orientation="horizontal"
          aria-valuemax={520}
          aria-valuemin={176}
          aria-valuenow={dockHeight}
          className="prompt-dock-resizer"
          onKeyDown={(event) => {
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setDockHeight(dockHeight + 16);
            } else if (event.key === "ArrowDown") {
              event.preventDefault();
              setDockHeight(dockHeight - 16);
            } else if (event.key === "Home") {
              event.preventDefault();
              setDockHeight(176);
            } else if (event.key === "End") {
              event.preventDefault();
              setDockHeight(520);
            }
          }}
          onPointerDown={resizeDock}
          role="separator"
          tabIndex={0}
        >
          <GripHorizontal aria-hidden="true" size={18} />
        </div>
        <button
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? "Expand prompt dock" : "Collapse prompt dock"}
          className="prompt-dock-collapse"
          onClick={() => setDockCollapsed(!dockCollapsed)}
          type="button"
        >
          {dockCollapsed ? (
            <ChevronUp aria-hidden="true" size={16} />
          ) : (
            <ChevronDown aria-hidden="true" size={16} />
          )}
        </button>
      </div>
      <div className="prompt-dock-content">
        <div className="prompt-heading">
          <div>
            <span>Prompt Architect</span>
            <label htmlFor="studio-prompt">
              Describe what you want to create
            </label>
          </div>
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
        <PromptArchitectToolbar
          activeCleanPrompt={providerBoundPrompt}
          onApplyPrompt={onPromptChange}
          onSavePrompt={onSavePrompt}
          onStatus={onStatus}
          prompt={prompt}
          qualityReport={qualityReport}
        />
        <FinalPromptPreview providerBoundPrompt={providerBoundPrompt} />
        <div
          className="prompt-controls"
          role="group"
          aria-label="Prompt controls"
        >
          <div className="prompt-control-group">
            <ModelPopover
              open={openLayer === "model"}
              preferredEndpointId={preferredEndpointId}
              selectedEndpoint={selectedEndpoint}
              onOpenChange={(open) =>
                onOpenLayerChange(open ? "model" : null)
              }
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
              onOpenChange={(open) =>
                onOpenLayerChange(open ? "preset-size" : null)
              }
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
              !activeSession.value ||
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
          <p className="dock-assist">
            Prompt-only mode is active. Choose a connected provider to generate.
          </p>
        ) : activeSession.error ? (
          <p className="dock-assist dock-assist-warning" role="alert">
            {activeSession.error}
          </p>
        ) : references.length > 0 &&
          !selectedEndpoint.supportsReferences ? (
          <p className="dock-assist dock-assist-warning" role="alert">
            This verified text-to-image route does not accept reference images.
            Remove them or choose a route marked reference-compatible.
          </p>
        ) : null}
        <QuotaPrivacyNotice />
      </div>
    </section>
  );
}
