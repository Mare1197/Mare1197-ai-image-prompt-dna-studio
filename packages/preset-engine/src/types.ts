import type { IsoDateTime } from "../../shared-types/src";
import type {
  DnaAddress,
  DnaChange,
  DnaPatchOperation,
  DnaValidationIssue,
  PromptDNA,
} from "../../prompt-dna/src";

export interface PresetDefinition {
  id: string;
  name: string;
  description: string;
  tags: string[];
  targets: DnaAddress[];
  operations: DnaPatchOperation[];
  sourcePresetIds?: string[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface PresetRecipeStep {
  presetId: string;
  enabled: boolean;
}

export interface PresetRecipe {
  id: string;
  name: string;
  description: string;
  steps: PresetRecipeStep[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface ComposedPreset extends PresetDefinition {
  sourcePresetIds: string[];
}

export interface PresetApplicationIssue {
  code:
    | "exact-lock-preserved"
    | "unsafe-preset-target"
    | "preset-scope-violation"
    | "preset-operation-rejected"
    | "preset-operation-noop";
  presetId: string;
  operationIndex: number;
  target: DnaAddress;
  message: string;
  validationIssues: DnaValidationIssue[];
}

export interface AppliedPresetOperation {
  presetId: string;
  operationIndex: number;
  operation: DnaPatchOperation;
  changes: DnaChange[];
}

export interface PresetApplicationResult {
  applied: boolean;
  dna: PromptDNA;
  appliedOperations: AppliedPresetOperation[];
  issues: PresetApplicationIssue[];
}

export interface ApplyPresetOptions {
  now?: IsoDateTime;
}

export interface ComposePresetOptions {
  id: string;
  name: string;
  description?: string;
  tags?: readonly string[];
  now?: IsoDateTime;
}

export interface PresetLibraryExport {
  format: "prompt-dna-preset-library";
  version: 1;
  exportedAt: IsoDateTime;
  presets: PresetDefinition[];
  recipes: PresetRecipe[];
}
