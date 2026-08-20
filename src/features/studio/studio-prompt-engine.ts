import {
  createPromptDNAFromRoughInput,
  type PromptDNA,
} from "@studio/prompt-dna";
import {
  composePrompt,
  type PromptComposition,
} from "@studio/prompt-composer";
import type {
  NamedPresetSize,
  PromptDNAId,
  ReferenceId,
  ReferenceRole,
} from "@studio/shared-types";

export interface StudioPromptEngineInput {
  rawPrompt: string;
  projectIntent: string;
  visualDirection: string;
  presetSize: NamedPresetSize;
  references?: readonly {
    assetId: string;
    role: ReferenceRole;
  }[];
  dnaId?: PromptDNAId;
  now?: string;
}

export interface StudioPromptEngineResult {
  dna: PromptDNA;
  composition: PromptComposition;
}

/**
 * The single UI boundary from rough text to provider-neutral Prompt DNA and
 * the exact CLEAN_RENDER_PROMPT preview. Provider adapters consume the
 * returned composition; they never compose from the raw draft.
 */
export function buildStudioPrompt(
  input: StudioPromptEngineInput,
): StudioPromptEngineResult {
  const dna = createPromptDNAFromRoughInput(input.rawPrompt, {
    id: input.dnaId ?? ("studio-active-dna" as PromptDNAId),
    projectIntent: input.projectIntent,
    now: input.now,
  });
  const visualDirection = input.visualDirection.trim();
  if (visualDirection) {
    dna.environment = {
      entryId: null,
      description: visualDirection,
      details: [],
    };
  }
  dna.outputSettings.presetSize = input.presetSize;
  dna.references = (input.references ?? []).map((reference, index) => ({
    referenceId: reference.assetId as ReferenceId,
    roles: [reference.role],
    priority: 100 - index,
    weight: 1,
    crop: null,
    focusRegions: [],
    state: "include",
    locked: false,
    notes: "",
    populatedTargets: [],
  }));
  return {
    dna,
    composition: composePrompt(dna),
  };
}
