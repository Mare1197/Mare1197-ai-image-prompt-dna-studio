"use client";

import type { FinalPromptSnapshot } from "@/domain/prompts/final-prompt";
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
  modelId: null;
  preset: PresetSize;
  referenceFiles: readonly File[];
}

export interface StudioContext {
  projectIntent: string;
  visualDirection: string;
}

interface StudioState {
  context: StudioContext;
  openLayer: PromptLayer;
  preparedIntent: PreparedGenerationIntent | null;
  preset: PresetSize;
  prompt: string;
  referenceFiles: readonly File[];
  setContext: (context: StudioContext) => void;
  setOpenLayer: (layer: PromptLayer) => void;
  setPreparedIntent: (intent: PreparedGenerationIntent) => void;
  setPreset: (preset: PresetSize) => void;
  setPrompt: (prompt: string) => void;
  setReferenceFiles: (files: readonly File[]) => void;
}

export const useStudioStore = create<StudioState>((set) => ({
  context: { projectIntent: "", visualDirection: "" },
  openLayer: null,
  preparedIntent: null,
  preset: "landscape",
  prompt: "",
  referenceFiles: [],
  setContext: (context) => set({ context, preparedIntent: null }),
  setOpenLayer: (openLayer) => set({ openLayer }),
  setPreparedIntent: (preparedIntent) => set({ preparedIntent }),
  setPreset: (preset) => set({ preset, preparedIntent: null }),
  setPrompt: (prompt) => set({ prompt, preparedIntent: null }),
  setReferenceFiles: (referenceFiles) => set({ referenceFiles, preparedIntent: null }),
}));
