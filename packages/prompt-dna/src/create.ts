import type {
  ProjectId,
  PromptDNAId,
} from "../../shared-types/src";
import {
  PROMPT_DNA_SCHEMA_VERSION,
  type GoalDNA,
  type PromptDNA,
} from "./types";
import { validatePromptDNA } from "./validate";

export interface CreatePromptDNAInput {
  id?: PromptDNAId;
  projectId?: ProjectId | null;
  originalPrompt?: string;
  goal?: Partial<GoalDNA>;
  now?: string;
}

export function createPromptDNA(input: CreatePromptDNAInput = {}): PromptDNA {
  const now = input.now ?? new Date().toISOString();
  const dna: PromptDNA = {
    schemaVersion: PROMPT_DNA_SCHEMA_VERSION,
    id:
      input.id ??
      (`dna-${crypto.randomUUID()}` as PromptDNAId),
    projectId: input.projectId ?? null,
    goal: {
      title: input.goal?.title ?? "",
      intent: input.goal?.intent ?? "",
      audience: input.goal?.audience ?? null,
      usage: input.goal?.usage ?? null,
      priorities: input.goal?.priorities
        ? structuredClone(input.goal.priorities)
        : [],
    },
    originalPrompt: input.originalPrompt ?? "",
    activeVersionId: null,
    humans: [],
    creatures: [],
    vehicles: [],
    environment: null,
    camera: null,
    composition: null,
    lighting: null,
    palette: null,
    mood: null,
    styles: [],
    effects: [],
    materials: [],
    references: [],
    positiveReframing: [],
    directives: [],
    requestedChanges: [],
    exclusions: [],
    variation: null,
    modelAdapter: null,
    outputSettings: {
      presetSize: "landscape",
      outputCount: 1,
      promptMode: "detailed",
    },
    extensions: {},
    createdAt: now,
    updatedAt: now,
  };

  const validated = validatePromptDNA(dna);
  if (!validated.value || validated.issues.some((issue) => issue.severity === "error")) {
    throw new Error("Prompt DNA factory produced an invalid document");
  }
  return validated.value;
}
