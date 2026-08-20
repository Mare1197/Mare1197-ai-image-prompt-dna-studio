import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import type { PromptHistoryService, PromptHistoryVersion } from "../../prompt-history/src";
import type {
  DnaAddress,
  DnaPatchOperation,
  PromptDNA,
} from "../../prompt-dna/src";
import type {
  PromptDNAId,
  PromptId,
  PromptVersionId,
} from "../../shared-types/src";

export const DEFAULT_VARIATION_BRANCHES = [
  "Cinematic",
  "Editorial",
  "Camera",
  "Lighting",
  "Creative",
] as const;

export type DefaultVariationBranch =
  (typeof DEFAULT_VARIATION_BRANCHES)[number];

export type VariationAxis =
  | Lowercase<DefaultVariationBranch>
  | "wardrobe"
  | "lingerie"
  | "footwear"
  | "character"
  | "monster"
  | "monster-scale"
  | "monster-material"
  | "vehicle"
  | "modification"
  | "wheels"
  | "paint"
  | "wrap"
  | "livery"
  | "decals"
  | "composition"
  | "location"
  | "weather"
  | "palette"
  | "mood"
  | "style"
  | "effects"
  | "realism"
  | "detail"
  | "luxury"
  | "aggression"
  | "experimental-intensity";

export interface VariationRequest {
  axis: VariationAxis;
  branchName: string;
  variationNumber: number;
  id: PromptDNAId;
  operations: readonly DnaPatchOperation[];
  allowedTargets: readonly DnaAddress[];
  parentVersionId?: PromptVersionId | null;
  now?: string;
}

export interface VariationResult {
  parentDnaId: PromptDNAId;
  parentVersionId: PromptVersionId | null;
  axis: VariationAxis;
  branchName: string;
  variationNumber: number;
  dna: PromptDNA;
  changed: DnaAddress[];
  preserved: DnaAddress[];
  locked: DnaAddress[];
}

export interface DefaultVariationCandidate {
  id: PromptDNAId;
  operations: readonly DnaPatchOperation[];
  allowedTargets: readonly DnaAddress[];
}

export type DefaultVariationCandidates = Record<
  DefaultVariationBranch,
  DefaultVariationCandidate
>;

export interface PersistVariationOptions {
  history: PromptHistoryService;
  promptId: PromptId;
  bankEntries?: readonly BankEntry[];
  title?: string;
}

export interface PersistedVariation {
  variation: VariationResult;
  version: PromptHistoryVersion;
}

