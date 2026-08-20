import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import type { CompatibilityDiagnostic } from "../../compatibility-engine/src";
import type { DnaAddress, PromptDNA } from "../../prompt-dna/src";

export type PromptSectionId =
  | "goal"
  | "humans"
  | "creatures"
  | "vehicles"
  | "environment"
  | "camera-composition"
  | "lighting-color-mood"
  | "visual-direction"
  | "critical-constraints"
  | "finish";

export interface ComposedPromptSection {
  id: PromptSectionId;
  title: string;
  text: string;
}

export interface PromptComposition {
  kind: "CLEAN_RENDER_PROMPT";
  dnaId: string;
  mode: "concise" | "detailed";
  cleanRenderPrompt: string;
  concisePrompt: string;
  detailedPrompt: string;
  structuredText: string;
  sections: ComposedPromptSection[];
  preservedLocks: DnaAddress[];
  acceptedReframingIds: string[];
}

export interface ComposePromptOptions {
  bankEntries?: readonly BankEntry[];
  mode?: "concise" | "detailed";
}

export class PromptCompositionBlockedError extends Error {
  readonly diagnostics: readonly CompatibilityDiagnostic[];

  constructor(diagnostics: readonly CompatibilityDiagnostic[]) {
    super(
      `Prompt composition is blocked by ${diagnostics.length} unresolved compatibility diagnostic${diagnostics.length === 1 ? "" : "s"}.`,
    );
    this.name = "PromptCompositionBlockedError";
    this.diagnostics = diagnostics;
  }
}

export class PromptCompositionSafetyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PromptCompositionSafetyError";
  }
}

export interface PromptSectionContext {
  dna: PromptDNA;
  entries: ReadonlyMap<string, BankEntry>;
}

