import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import type {
  DnaAddress,
  DnaPatchOperation,
  PromptDNA,
} from "../../prompt-dna/src";

export type CompatibilitySeverity = "info" | "warning" | "error";
export type CompatibilityResolution =
  | "preserve-locked"
  | "remove-lower-priority"
  | "replace-invalid"
  | "split-branch"
  | "ask-user";

export interface CompatibilitySelection {
  entryId: string;
  target: DnaAddress;
  priority: number;
  centralGoal: boolean;
  label: string;
}

export interface CompatibilityRepair {
  id: string;
  diagnosticId: string;
  target: DnaAddress;
  operation: DnaPatchOperation;
  explanation: string;
}

export interface CompatibilityDiagnostic {
  id: string;
  code:
    | "bank-conflict"
    | "prohibited-footwear"
    | "adult-editorial-required"
    | "human-creature-profile-mismatch"
    | "human-creature-reference-conflict"
    | "vehicle-layer-mismatch"
    | "vehicle-identity-mismatch"
    | "camera-conflict"
    | "style-overload"
    | "environment-conflict";
  severity: CompatibilitySeverity;
  message: string;
  targets: DnaAddress[];
  involvedEntryIds: string[];
  resolution: CompatibilityResolution;
  autoRepairable: boolean;
  requiresUserDecision: boolean;
  explanation: string;
}

export interface CompatibilityBranchProposal {
  id: string;
  diagnosticId: string;
  branchNames: [string, string];
  preserveInFirst: string[];
  preserveInSecond: string[];
  explanation: string;
}

export interface CompatibilityReport {
  dnaId: string;
  diagnostics: CompatibilityDiagnostic[];
  repairs: CompatibilityRepair[];
  branches: CompatibilityBranchProposal[];
  hasErrors: boolean;
  requiresUserDecision: boolean;
}

export interface CompatibilityOptions {
  bankEntries?: readonly BankEntry[];
  maxSignificantStyles?: number;
}

export interface CompatibilityRepairResult {
  applied: boolean;
  dna: PromptDNA;
  appliedRepairs: CompatibilityRepair[];
  skippedRepairs: CompatibilityRepair[];
  diagnostics: CompatibilityDiagnostic[];
}

