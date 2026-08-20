import {
  IndexedDbStudioStorage,
  type PresetRecord,
  type StudioStorage,
} from "@studio/database";
import {
  applyPreset,
  applyPresetRecipe,
  exportPresetLibrary,
  importPresetLibrary,
  type PresetApplicationResult,
  type PresetDefinition,
  type PresetRecipe,
} from "@studio/preset-engine";
import type {
  DnaAddress,
  DnaPatchOperation,
  PromptDNA,
} from "@studio/prompt-dna";
import type { JsonValue } from "@studio/shared-types";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";
import {
  StudioPromptDnaWorkspacePersistence,
  type PromptDnaWorkspacePersistence,
} from "@/features/prompt-dna/prompt-dna-workspace-persistence";

const PRESET_DATA_TYPE = "prompt-dna-preset";
const RECIPE_DATA_TYPE = "prompt-dna-preset-recipe";

export interface CreatePresetInput {
  name: string;
  description: string;
  tags: string[];
  target: DnaAddress;
  operation: DnaPatchOperation;
}

export interface CreateRecipeInput {
  name: string;
  description: string;
  presetIds: string[];
}

export interface PresetWorkspaceSnapshot {
  activeDna: PromptDNA | null;
  presets: PresetDefinition[];
  recipes: PresetRecipe[];
}

export interface PresetPreview {
  kind: "preset" | "recipe";
  id: string;
  name: string;
  sourceDnaId: string;
  result: PresetApplicationResult;
}

export interface PresetWorkspaceSource {
  load(): Promise<PresetWorkspaceSnapshot>;
  createPreset(input: CreatePresetInput): Promise<PresetDefinition>;
  createRecipe(input: CreateRecipeInput): Promise<PresetRecipe>;
  previewPreset(id: string): Promise<PresetPreview>;
  previewRecipe(id: string): Promise<PresetPreview>;
  applyPreview(preview: PresetPreview): Promise<PromptDNA>;
  exportLibrary(): Promise<string>;
  importLibrary(serialized: string): Promise<PresetWorkspaceSnapshot>;
}

export function createPresetWorkspaceSource(
  storage: StudioStorage,
  dnaPersistence: PromptDnaWorkspacePersistence =
    new StudioPromptDnaWorkspacePersistence(storage),
): PresetWorkspaceSource {
  return {
    async load() {
      const [activeDna, library] = await Promise.all([
        dnaPersistence.load(),
        loadLibrary(storage),
      ]);
      return {
        activeDna,
        presets: library.presets,
        recipes: library.recipes,
      };
    },

    async createPreset(input) {
      if (!addressesEqual(input.target, input.operation.target)) {
        throw new Error("The preset operation must match its selected target.");
      }
      const now = new Date().toISOString();
      const preset: PresetDefinition = {
        id: `preset:${crypto.randomUUID()}`,
        name: requiredText(input.name, "Preset name"),
        description: input.description.trim(),
        tags: uniqueStrings(input.tags),
        targets: [structuredClone(input.target)],
        operations: [structuredClone(input.operation)],
        createdAt: now,
        updatedAt: now,
      };
      // The transfer boundary performs both structural and semantic validation.
      exportPresetLibrary([preset], [], now);
      await savePresetRecord(storage, preset);
      return preset;
    },

    async createRecipe(input) {
      const library = await loadLibrary(storage);
      const selectedIds = uniqueStrings(input.presetIds);
      if (selectedIds.length === 0) {
        throw new Error("Choose at least one preset for the recipe.");
      }
      const available = new Set(library.presets.map((preset) => preset.id));
      const missing = selectedIds.filter((id) => !available.has(id));
      if (missing.length > 0) {
        throw new Error(`Recipe references missing presets: ${missing.join(", ")}`);
      }
      const now = new Date().toISOString();
      const recipe: PresetRecipe = {
        id: `recipe:${crypto.randomUUID()}`,
        name: requiredText(input.name, "Recipe name"),
        description: input.description.trim(),
        steps: selectedIds.map((presetId) => ({
          presetId,
          enabled: true,
        })),
        createdAt: now,
        updatedAt: now,
      };
      exportPresetLibrary(library.presets, [...library.recipes, recipe], now);
      await saveRecipeRecord(storage, recipe);
      return recipe;
    },

    async previewPreset(id) {
      const [dna, library] = await Promise.all([
        requireActiveDna(dnaPersistence),
        loadLibrary(storage),
      ]);
      const preset = library.presets.find((candidate) => candidate.id === id);
      if (!preset) throw new Error(`Preset ${id} does not exist.`);
      return {
        kind: "preset",
        id: preset.id,
        name: preset.name,
        sourceDnaId: dna.id,
        result: applyPreset(dna, preset),
      };
    },

    async previewRecipe(id) {
      const [dna, library] = await Promise.all([
        requireActiveDna(dnaPersistence),
        loadLibrary(storage),
      ]);
      const recipe = library.recipes.find((candidate) => candidate.id === id);
      if (!recipe) throw new Error(`Recipe ${id} does not exist.`);
      return {
        kind: "recipe",
        id: recipe.id,
        name: recipe.name,
        sourceDnaId: dna.id,
        result: applyPresetRecipe(dna, recipe, library.presets),
      };
    },

    async applyPreview(preview) {
      const current = await requireActiveDna(dnaPersistence);
      if (current.id !== preview.sourceDnaId) {
        throw new Error(
          "The active Prompt DNA changed after this preview. Preview again before applying.",
        );
      }
      if (!preview.result.applied) {
        throw new Error("This preview contains no applicable changes.");
      }
      await dnaPersistence.save(preview.result.dna);
      return structuredClone(preview.result.dna);
    },

    async exportLibrary() {
      const library = await loadLibrary(storage);
      return exportPresetLibrary(library.presets, library.recipes);
    },

    async importLibrary(serialized) {
      const imported = importPresetLibrary(serialized);
      await storage.transaction(async (transaction) => {
        for (const preset of imported.presets) {
          await savePresetRecord(transaction, preset);
        }
        for (const recipe of imported.recipes) {
          await saveRecipeRecord(transaction, recipe);
        }
      });
      return this.load();
    },
  };
}

async function loadLibrary(storage: StudioStorage) {
  const records = await storage.presets.list({ includeArchived: false });
  const presets: unknown[] = [];
  const recipes: unknown[] = [];
  for (const record of records) {
    const data = objectValue(record.data);
    if (data?.type === PRESET_DATA_TYPE && data.definition) {
      presets.push(data.definition);
    } else if (data?.type === RECIPE_DATA_TYPE && data.recipe) {
      recipes.push(data.recipe);
    }
  }
  return importPresetLibrary(
    JSON.stringify({
      format: "prompt-dna-preset-library",
      version: 1,
      exportedAt: new Date().toISOString(),
      presets,
      recipes,
    }),
  );
}

async function savePresetRecord(
  storage: StudioStorage,
  preset: PresetDefinition,
): Promise<void> {
  const current = await storage.presets.get(preset.id);
  await storage.presets.save(
    dataRecord(
      current,
      preset.id,
      preset.name,
      {
        type: PRESET_DATA_TYPE,
        definition: preset,
      } as unknown as JsonValue,
      preset.updatedAt,
    ),
    current ? { expectedRevision: current.revision } : undefined,
  );
}

async function saveRecipeRecord(
  storage: StudioStorage,
  recipe: PresetRecipe,
): Promise<void> {
  const current = await storage.presets.get(recipe.id);
  await storage.presets.save(
    dataRecord(
      current,
      recipe.id,
      recipe.name,
      {
        type: RECIPE_DATA_TYPE,
        recipe,
      } as unknown as JsonValue,
      recipe.updatedAt,
    ),
    current ? { expectedRevision: current.revision } : undefined,
  );
}

function dataRecord(
  current: PresetRecord | null,
  id: string,
  name: string,
  data: JsonValue,
  now: string,
): PresetRecord {
  return {
    id,
    kind: "preset",
    name,
    data,
    revision: (current?.revision ?? 0) + 1,
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
    archivedAt: null,
  };
}

async function requireActiveDna(
  persistence: PromptDnaWorkspacePersistence,
): Promise<PromptDNA> {
  const dna = await persistence.load();
  if (!dna) {
    throw new Error(
      "Create or import Prompt DNA in the Prompt DNA workspace before applying presets.",
    );
  }
  return dna;
}

function objectValue(
  value: JsonValue,
): Record<string, JsonValue> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

function requiredText(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required.`);
  return normalized.slice(0, 256);
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function addressesEqual(left: DnaAddress, right: DnaAddress): boolean {
  return (
    left.scope === right.scope &&
    left.path === right.path &&
    (left.scope === "document" ||
      (right.scope !== "document" && left.id === right.id))
  );
}

let indexedDbSourcePromise: Promise<PresetWorkspaceSource> | null = null;

async function getIndexedDbSource(): Promise<PresetWorkspaceSource> {
  if (!indexedDbSourcePromise) {
    indexedDbSourcePromise = (async () => {
      const storage = await IndexedDbStudioStorage.open(
        getLocalRuntime().database,
      );
      return createPresetWorkspaceSource(storage);
    })();
  }
  return indexedDbSourcePromise;
}

export const indexedDbPresetWorkspaceSource: PresetWorkspaceSource = {
  load: async () => (await getIndexedDbSource()).load(),
  createPreset: async (input) =>
    (await getIndexedDbSource()).createPreset(input),
  createRecipe: async (input) =>
    (await getIndexedDbSource()).createRecipe(input),
  previewPreset: async (id) =>
    (await getIndexedDbSource()).previewPreset(id),
  previewRecipe: async (id) =>
    (await getIndexedDbSource()).previewRecipe(id),
  applyPreview: async (preview) =>
    (await getIndexedDbSource()).applyPreview(preview),
  exportLibrary: async () =>
    (await getIndexedDbSource()).exportLibrary(),
  importLibrary: async (serialized) =>
    (await getIndexedDbSource()).importLibrary(serialized),
};
