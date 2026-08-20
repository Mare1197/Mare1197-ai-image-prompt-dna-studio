import {
  addressContains,
  addressesOverlap,
  mutatePromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "../../prompt-dna/src";
import type {
  AppliedPresetOperation,
  ApplyPresetOptions,
  ComposedPreset,
  ComposePresetOptions,
  PresetApplicationIssue,
  PresetApplicationResult,
  PresetDefinition,
  PresetRecipe,
} from "./types";

const RESERVED_DOCUMENT_PATHS = [
  "/id",
  "/schemaVersion",
  "/projectId",
  "/originalPrompt",
  "/activeVersionId",
  "/humans",
  "/creatures",
  "/vehicles",
  "/directives",
  "/requestedChanges",
  "/exclusions",
  "/variation",
  "/extensions",
  "/createdAt",
  "/updatedAt",
] as const;

export function applyPreset(
  dna: PromptDNA,
  preset: PresetDefinition,
  options: ApplyPresetOptions = {},
): PresetApplicationResult {
  const now = options.now ?? new Date().toISOString();
  const exactLocks = dna.directives.filter(
    (directive) => directive.lock === "exact",
  );
  const appliedOperations: AppliedPresetOperation[] = [];
  const issues: PresetApplicationIssue[] = [];
  let current = dna;

  preset.operations.forEach((operation, operationIndex) => {
    if (!isSafePresetTarget(operation.target)) {
      issues.push(
        issue(
          "unsafe-preset-target",
          preset.id,
          operationIndex,
          operation.target,
          "Presets cannot mutate identity, lineage, directives, or document metadata.",
        ),
      );
      return;
    }
    if (
      !preset.targets.some((target) =>
        addressContains(target, operation.target),
      )
    ) {
      issues.push(
        issue(
          "preset-scope-violation",
          preset.id,
          operationIndex,
          operation.target,
          "The preset operation falls outside the preset's declared targets.",
        ),
      );
      return;
    }
    if (
      exactLocks.some((directive) =>
        addressesOverlap(directive.target, operation.target),
      )
    ) {
      issues.push(
        issue(
          "exact-lock-preserved",
          preset.id,
          operationIndex,
          operation.target,
          "The exact-locked value was preserved and this preset operation was skipped.",
        ),
      );
      return;
    }

    const result = mutatePromptDNA(current, [operation], {
      allowedTargets: preset.targets,
      now,
    });
    if (!result.applied) {
      issues.push({
        ...issue(
          "preset-operation-rejected",
          preset.id,
          operationIndex,
          operation.target,
          result.issues.map((entry) => entry.message).join("; "),
        ),
        validationIssues: result.issues,
      });
      return;
    }
    const meaningful = result.changes.filter(
      (change) =>
        JSON.stringify(change.before) !== JSON.stringify(change.after),
    );
    if (meaningful.length === 0) {
      issues.push(
        issue(
          "preset-operation-noop",
          preset.id,
          operationIndex,
          operation.target,
          "The preset operation already matched the current Prompt DNA.",
        ),
      );
      return;
    }
    current = result.dna;
    appliedOperations.push({
      presetId: preset.id,
      operationIndex,
      operation: structuredClone(operation),
      changes: meaningful,
    });
  });

  return {
    applied: appliedOperations.length > 0,
    dna: current,
    appliedOperations,
    issues,
  };
}

export function composePresets(
  presets: readonly PresetDefinition[],
  options: ComposePresetOptions,
): ComposedPreset {
  if (presets.length === 0) {
    throw new Error("At least one preset is required for composition");
  }
  const now = options.now ?? new Date().toISOString();
  return {
    id: requiredText(options.id, "Composed preset ID"),
    name: requiredText(options.name, "Composed preset name"),
    description: options.description?.trim() ?? "",
    tags: uniqueStrings([
      ...presets.flatMap((preset) => preset.tags),
      ...(options.tags ?? []),
    ]),
    targets: uniqueAddresses(presets.flatMap((preset) => preset.targets)),
    operations: presets.flatMap((preset) =>
      preset.operations.map((operation) => structuredClone(operation)),
    ),
    sourcePresetIds: presets.map((preset) => preset.id),
    createdAt: now,
    updatedAt: now,
  };
}

export function resolvePresetRecipe(
  recipe: PresetRecipe,
  presets: readonly PresetDefinition[],
  options: Omit<ComposePresetOptions, "id" | "name" | "description"> = {},
): ComposedPreset {
  const byId = new Map(presets.map((preset) => [preset.id, preset]));
  const selected = recipe.steps
    .filter((step) => step.enabled)
    .map((step) => {
      const preset = byId.get(step.presetId);
      if (!preset) {
        throw new Error(
          `Recipe ${recipe.id} references missing preset ${step.presetId}`,
        );
      }
      return preset;
    });
  if (selected.length === 0) {
    throw new Error(`Recipe ${recipe.id} has no enabled preset steps`);
  }
  return composePresets(selected, {
    ...options,
    id: `recipe:${recipe.id}`,
    name: recipe.name,
    description: recipe.description,
  });
}

export function applyPresetRecipe(
  dna: PromptDNA,
  recipe: PresetRecipe,
  presets: readonly PresetDefinition[],
  options: ApplyPresetOptions = {},
): PresetApplicationResult {
  return applyPreset(
    dna,
    resolvePresetRecipe(recipe, presets, { now: options.now }),
    options,
  );
}

export function isSafePresetTarget(target: DnaAddress): boolean {
  if (target.scope !== "document") {
    return target.path !== "/id" && target.path !== "/kind";
  }
  return !RESERVED_DOCUMENT_PATHS.some((reserved) =>
    pathOverlaps(reserved, target.path),
  );
}

function issue(
  code: PresetApplicationIssue["code"],
  presetId: string,
  operationIndex: number,
  target: DnaAddress,
  message: string,
): PresetApplicationIssue {
  return {
    code,
    presetId,
    operationIndex,
    target,
    message,
    validationIssues: [],
  };
}

function uniqueAddresses(addresses: readonly DnaAddress[]): DnaAddress[] {
  const seen = new Set<string>();
  return addresses
    .filter((address) => {
      const key =
        address.scope === "document"
          ? `document${address.path}`
          : `${address.scope}:${address.id}${address.path}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((address) => structuredClone(address));
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function requiredText(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required`);
  return normalized;
}

function pathOverlaps(left: string, right: string): boolean {
  return (
    left === right ||
    left.startsWith(`${right}/`) ||
    right.startsWith(`${left}/`)
  );
}
