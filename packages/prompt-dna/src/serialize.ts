import { BoundaryValidationError, hasValidationErrors } from "../../validation/src";
import type { PromptDNA } from "./types";
import { validatePromptDNA } from "./validate";

export function serializePromptDNA(dna: PromptDNA): string {
  const validation = validatePromptDNA(dna);
  if (!validation.value || hasValidationErrors(validation.issues)) {
    throw new BoundaryValidationError(
      "Prompt DNA cannot be serialized because it is invalid",
      validation.issues,
    );
  }
  return JSON.stringify(validation.value);
}

export function restorePromptDNA(serialized: string): PromptDNA {
  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    throw new BoundaryValidationError(
      "Prompt DNA is not valid JSON",
      [
        {
          code: "invalid-json",
          severity: "error",
          path: null,
          message: "Prompt DNA is not valid JSON.",
          source: "import",
          repairable: false,
        },
      ],
    );
  }
  const validation = validatePromptDNA(value);
  if (!validation.value || hasValidationErrors(validation.issues)) {
    throw new BoundaryValidationError(
      "Prompt DNA import failed validation",
      validation.issues,
    );
  }
  return validation.value;
}
