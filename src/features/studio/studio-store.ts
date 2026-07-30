"use client";

import type { FinalPromptSnapshot } from "@/domain/prompts/final-prompt";
import type {
  ProviderEndpoint,
  ReferenceRole,
} from "@/domain/generations/types";
import { create } from "zustand";

export type PresetSize = "square" | "portrait" | "story" | "landscape";
export type PromptLayer =
  | "model"
  | "add-images"
  | "references"
  | "preset-size"
  | "context"
  | "elements"
  | null;

export interface PreparedGenerationIntent {
  context: StudioContext;
  finalPrompt: FinalPromptSnapshot;
  endpoint: ProviderEndpoint;
  preset: PresetSize;
  references: readonly SelectedReference[];
}

export interface StudioContext {
  projectIntent: string;
  visualDirection: string;
}

export interface SelectedReference {
  assetId: string;
  versionId: string;
  title: string;
  role: ReferenceRole;
}

interface StudioState {
  context: StudioContext;
  focusMode: boolean;
  openLayer: PromptLayer;
  preferredEndpointId: string | null;
  preparedIntent: PreparedGenerationIntent | null;
  preset: PresetSize;
  prompt: string;
  references: readonly SelectedReference[];
  selectedEndpoint: ProviderEndpoint | null;
  viewMode: "create" | "review" | "compare";
  setContext: (context: StudioContext) => void;
  setFocusMode: (focusMode: boolean) => void;
  setOpenLayer: (layer: PromptLayer) => void;
  setPreferredEndpointId: (preferredEndpointId: string | null) => void;
  setPreparedIntent: (intent: PreparedGenerationIntent | null) => void;
  setPreset: (preset: PresetSize) => void;
  setPrompt: (prompt: string) => void;
  setReferences: (references: readonly SelectedReference[]) => void;
  setSelectedEndpoint: (selectedEndpoint: ProviderEndpoint | null) => void;
  setViewMode: (viewMode: "create" | "review" | "compare") => void;
}

export const useStudioStore = create<StudioState>((set) => ({
  context: { projectIntent: "", visualDirection: "" },
  focusMode: false,
  openLayer: null,
  preferredEndpointId: null,
  preparedIntent: null,
  preset: "landscape",
  prompt: "",
  references: [],
  selectedEndpoint: null,
  viewMode: "create",
  setContext: (context) => set({ context, preparedIntent: null }),
  setFocusMode: (focusMode) => set({ focusMode }),
  setOpenLayer: (openLayer) => set({ openLayer }),
  setPreferredEndpointId: (preferredEndpointId) => set({ preferredEndpointId }),
  setPreparedIntent: (preparedIntent) => set({ preparedIntent }),
  setPreset: (preset) => set({ preset, preparedIntent: null }),
  setPrompt: (prompt) => set({ prompt, preparedIntent: null }),
  setReferences: (references) => set({ references, preparedIntent: null }),
  setSelectedEndpoint: (selectedEndpoint) =>
    set({
      selectedEndpoint,
      preferredEndpointId: selectedEndpoint?.id ?? null,
      preparedIntent: null,
    }),
  setViewMode: (viewMode) => set({ viewMode }),
}));
