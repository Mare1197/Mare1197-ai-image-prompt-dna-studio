import { z } from "zod";
import type {
  PresetRecord,
  ReferenceRecord,
  ResultRecord,
  SettingsRecord,
  StudioStorage,
} from "../../../database";
import type { JsonValue } from "../../shared-types/src";
import { clampPreviewSize } from "./controller";
import type {
  GenerationHistoryBatch,
  GenerationHistoryItem,
  PreviewPreferences,
} from "./types";

const itemSchema = z
  .object({
    type: z.literal("generation-history-item"),
    id: z.string().min(1),
    batchId: z.string().min(1),
    assetId: z.string().min(1),
    assetVersionId: z.string().min(1),
    promptVersionId: z.string().min(1),
    dnaId: z.string().min(1),
    cleanRenderPrompt: z.string().min(1),
    providerId: z.enum(["chatgpt-images", "nano-banana-pro"]),
    modelId: z.string().min(1),
    presetSize: z.enum(["square", "portrait", "story", "landscape"]),
    favorite: z.boolean(),
    rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).nullable(),
    notes: z.string(),
    createdAt: z.string().datetime(),
  })
  .strict();

const preferenceSchema = z
  .object({
    type: z.literal("generation-history-preferences"),
    previewSize: z.number(),
    compareIds: z.array(z.string()).max(4),
  })
  .strict();

export class GenerationHistoryService {
  constructor(private readonly storage: StudioStorage) {}

  async saveBatch(
    items: readonly GenerationHistoryItem[],
  ): Promise<GenerationHistoryBatch> {
    if (items.length === 0) throw new Error("Generation batch cannot be empty");
    const parsed = items.map((item) => itemSchema.parse({
      type: "generation-history-item",
      ...item,
    }));
    const batchId = parsed[0].batchId;
    if (!parsed.every((item) => item.batchId === batchId)) {
      throw new Error("Every result in a batch must share one batch ID");
    }
    if (new Set(parsed.map((item) => item.id)).size !== parsed.length) {
      throw new Error("Batch result IDs must be unique");
    }
    await this.storage.transaction(async (transaction) => {
      for (const item of parsed) {
        await transaction.results.save(recordFromItem(item));
      }
    });
    return {
      id: batchId,
      itemIds: parsed.map((item) => item.id),
      createdAt: parsed
        .map((item) => item.createdAt)
        .sort()[0],
    };
  }

  async list(): Promise<GenerationHistoryItem[]> {
    return (await this.storage.results.list({ includeArchived: false }))
      .map(parseItem)
      .filter((item): item is GenerationHistoryItem => item !== null)
      .sort(
        (left, right) =>
          right.createdAt.localeCompare(left.createdAt) ||
          left.id.localeCompare(right.id),
      );
  }

  async batches(): Promise<GenerationHistoryBatch[]> {
    const groups = new Map<string, GenerationHistoryItem[]>();
    for (const item of await this.list()) {
      groups.set(item.batchId, [...(groups.get(item.batchId) ?? []), item]);
    }
    return [...groups.entries()]
      .map(([id, items]) => ({
        id,
        itemIds: items.map((item) => item.id),
        createdAt: items.map((item) => item.createdAt).sort()[0],
      }))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  async annotate(
    id: string,
    changes: Partial<Pick<GenerationHistoryItem, "favorite" | "rating" | "notes">>,
    now = new Date().toISOString(),
  ) {
    const record = await this.storage.results.get(id);
    if (!record) throw new Error(`Result ${id} does not exist`);
    const item = parseItem(record);
    if (!item) throw new Error(`Result ${id} has invalid history data`);
    const next = itemSchema.parse({
      type: "generation-history-item",
      ...item,
      ...changes,
    });
    await this.storage.results.save(
      recordFromItem(next, record.revision + 1, record.createdAt, now),
      { expectedRevision: record.revision },
    );
    const { type: _type, ...updatedItem } = next;
    void _type;
    return updatedItem as unknown as GenerationHistoryItem;
  }

  async savePreferences(
    preferences: PreviewPreferences,
    now = new Date().toISOString(),
  ): Promise<PreviewPreferences> {
    const id = "generation-history-preferences";
    const current = await this.storage.settings.get(id);
    const parsed = preferenceSchema.parse({
      type: "generation-history-preferences",
      previewSize: clampPreviewSize(preferences.previewSize),
      compareIds: [...new Set(preferences.compareIds)],
    });
    const record: SettingsRecord = {
      id,
      kind: "settings",
      name: "Generation history preferences",
      data: parsed as JsonValue,
      revision: (current?.revision ?? 0) + 1,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      archivedAt: null,
    };
    await this.storage.settings.save(
      record,
      current ? { expectedRevision: current.revision } : undefined,
    );
    return {
      previewSize: parsed.previewSize,
      compareIds: parsed.compareIds,
    };
  }

  async loadPreferences(): Promise<PreviewPreferences> {
    const current = await this.storage.settings.get(
      "generation-history-preferences",
    );
    if (!current) return { previewSize: 180, compareIds: [] };
    const parsed = preferenceSchema.parse(current.data);
    return {
      previewSize: clampPreviewSize(parsed.previewSize),
      compareIds: parsed.compareIds,
    };
  }

  async saveAsReference(
    resultId: string,
    name: string,
    now = new Date().toISOString(),
  ): Promise<ReferenceRecord> {
    const item = (await this.list()).find((candidate) => candidate.id === resultId);
    if (!item) throw new Error(`Result ${resultId} does not exist`);
    const record: ReferenceRecord = {
      id: `reference-from:${resultId}`,
      kind: "reference",
      name,
      data: {
        sourceResultId: resultId,
        assetId: item.assetId,
        assetVersionId: item.assetVersionId,
      },
      revision: 1,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    return this.storage.references.save(record);
  }

  async saveAsPreset(
    resultId: string,
    name: string,
    now = new Date().toISOString(),
  ): Promise<PresetRecord> {
    const item = (await this.list()).find((candidate) => candidate.id === resultId);
    if (!item) throw new Error(`Result ${resultId} does not exist`);
    const record: PresetRecord = {
      id: `preset-from:${resultId}`,
      kind: "preset",
      name,
      data: {
        type: "generation-result-preset",
        sourceResultId: resultId,
        promptVersionId: item.promptVersionId,
        dnaId: item.dnaId,
        cleanRenderPrompt: item.cleanRenderPrompt,
        providerId: item.providerId,
        modelId: item.modelId,
        presetSize: item.presetSize,
      },
      revision: 1,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    return this.storage.presets.save(record);
  }
}

function recordFromItem(
  value: z.infer<typeof itemSchema>,
  revision = 1,
  createdAt = value.createdAt,
  updatedAt = value.createdAt,
): ResultRecord {
  return {
    id: value.id,
    kind: "result",
    name: `Generation result ${value.id}`,
    data: value as JsonValue,
    revision,
    createdAt,
    updatedAt,
    archivedAt: null,
  };
}

function parseItem(record: ResultRecord): GenerationHistoryItem | null {
  const parsed = itemSchema.safeParse(record.data);
  if (!parsed.success) return null;
  const { type: _type, ...item } = parsed.data;
  void _type;
  return item as GenerationHistoryItem;
}
