import { z } from "zod";
import { BoundaryValidationError } from "../../validation/src";
import type { ValidationIssue } from "../../shared-types/src";
import { addressContains } from "../../prompt-dna/src";
import { isSafePresetTarget } from "./engine";
import type {
  PresetDefinition,
  PresetLibraryExport,
  PresetRecipe,
} from "./types";

const idSchema = z.string().trim().min(1).max(256);
const dateTimeSchema = z.string().datetime();
const fieldPathSchema = z
  .string()
  .regex(/^\/(?:[^~/]|~0|~1)*(?:\/(?:[^~/]|~0|~1)*)*$/);
const jsonValueSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);
const addressSchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("document"), path: fieldPathSchema }).strict(),
  z
    .object({
      scope: z.literal("human"),
      id: idSchema,
      path: fieldPathSchema,
    })
    .strict(),
  z
    .object({
      scope: z.literal("creature"),
      id: idSchema,
      path: fieldPathSchema,
    })
    .strict(),
  z
    .object({
      scope: z.literal("vehicle"),
      id: idSchema,
      path: fieldPathSchema,
    })
    .strict(),
]);
const operationSchema = z.discriminatedUnion("op", [
  z
    .object({
      op: z.literal("set"),
      target: addressSchema,
      value: jsonValueSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal("remove"),
      target: addressSchema,
    })
    .strict(),
]);
const presetSchema = z
  .object({
    id: idSchema,
    name: z.string().trim().min(1).max(256),
    description: z.string().max(4_000),
    tags: z.array(z.string().trim().min(1).max(128)),
    targets: z.array(addressSchema).min(1),
    operations: z.array(operationSchema).min(1),
    sourcePresetIds: z.array(idSchema).optional(),
    createdAt: dateTimeSchema,
    updatedAt: dateTimeSchema,
  })
  .strict();
const recipeSchema = z
  .object({
    id: idSchema,
    name: z.string().trim().min(1).max(256),
    description: z.string().max(4_000),
    steps: z
      .array(
        z
          .object({
            presetId: idSchema,
            enabled: z.boolean(),
          })
          .strict(),
      )
      .min(1),
    createdAt: dateTimeSchema,
    updatedAt: dateTimeSchema,
  })
  .strict();
const librarySchema = z
  .object({
    format: z.literal("prompt-dna-preset-library"),
    version: z.literal(1),
    exportedAt: dateTimeSchema,
    presets: z.array(presetSchema),
    recipes: z.array(recipeSchema),
  })
  .strict();

export function createPresetLibraryExport(
  presets: readonly PresetDefinition[],
  recipes: readonly PresetRecipe[] = [],
  exportedAt = new Date().toISOString(),
): PresetLibraryExport {
  return validateLibrary({
    format: "prompt-dna-preset-library",
    version: 1,
    exportedAt,
    presets: structuredClone(presets),
    recipes: structuredClone(recipes),
  });
}

export function serializePresetLibrary(library: PresetLibraryExport): string {
  return JSON.stringify(validateLibrary(library));
}

export function restorePresetLibrary(serialized: string): PresetLibraryExport {
  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    throw boundaryError("Preset library is not valid JSON", [
      issue("invalid-json", "Preset library is not valid JSON.", null),
    ]);
  }
  return validateLibrary(value);
}

export function exportPresetLibrary(
  presets: readonly PresetDefinition[],
  recipes: readonly PresetRecipe[] = [],
  exportedAt = new Date().toISOString(),
): string {
  return serializePresetLibrary(
    createPresetLibraryExport(presets, recipes, exportedAt),
  );
}

export const importPresetLibrary = restorePresetLibrary;

function validateLibrary(value: unknown): PresetLibraryExport {
  const parsed = librarySchema.safeParse(value);
  if (!parsed.success) {
    throw boundaryError(
      "Preset library failed structural validation",
      parsed.error.issues.map((entry) =>
        issue(
          "invalid-preset-library",
          entry.message,
          entry.path.join(".") || null,
        ),
      ),
    );
  }

  const library = parsed.data as PresetLibraryExport;
  const issues: ValidationIssue<string>[] = [];
  const presetIds = new Set<string>();
  for (const [presetIndex, preset] of library.presets.entries()) {
    if (presetIds.has(preset.id)) {
      issues.push(
        issue(
          "duplicate-preset-id",
          `Preset ID ${preset.id} appears more than once.`,
          `presets.${presetIndex}.id`,
        ),
      );
    }
    presetIds.add(preset.id);
    for (const [operationIndex, operation] of preset.operations.entries()) {
      if (!isSafePresetTarget(operation.target)) {
        issues.push(
          issue(
            "unsafe-preset-target",
            "Preset operations cannot mutate identity, lineage, directives, or document metadata.",
            `presets.${presetIndex}.operations.${operationIndex}.target`,
          ),
        );
      }
      if (
        !preset.targets.some((target) =>
          addressContains(target, operation.target),
        )
      ) {
        issues.push(
          issue(
            "preset-scope-violation",
            "Preset operation falls outside its declared targets.",
            `presets.${presetIndex}.operations.${operationIndex}.target`,
          ),
        );
      }
    }
  }
  const recipeIds = new Set<string>();
  for (const [recipeIndex, recipe] of library.recipes.entries()) {
    if (recipeIds.has(recipe.id)) {
      issues.push(
        issue(
          "duplicate-recipe-id",
          `Recipe ID ${recipe.id} appears more than once.`,
          `recipes.${recipeIndex}.id`,
        ),
      );
    }
    recipeIds.add(recipe.id);
    for (const [stepIndex, step] of recipe.steps.entries()) {
      if (!presetIds.has(step.presetId)) {
        issues.push(
          issue(
            "missing-recipe-preset",
            `Recipe references missing preset ${step.presetId}.`,
            `recipes.${recipeIndex}.steps.${stepIndex}.presetId`,
          ),
        );
      }
    }
  }
  if (issues.length > 0) {
    throw boundaryError("Preset library failed semantic validation", issues);
  }
  return structuredClone(library);
}

function issue(
  code: string,
  message: string,
  path: string | null,
): ValidationIssue<string> {
  return {
    code,
    severity: "error",
    path,
    message,
    source: "import",
    repairable: false,
  };
}

function boundaryError(
  message: string,
  issues: ValidationIssue<string>[],
): BoundaryValidationError<string> {
  return new BoundaryValidationError(message, issues);
}
