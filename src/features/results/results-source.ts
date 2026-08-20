import {
  GenerationHistoryService,
  type GenerationHistoryBatch,
  type GenerationHistoryItem,
  type PreviewPreferences,
} from "@studio/generation-history";
import {
  IndexedDbStudioStorage,
  type StudioStorage,
} from "@studio/database";
import type {
  NamedPresetSize,
  PromptDNAId,
  PromptVersionId,
} from "@studio/shared-types";
import type { AssetVersionId } from "@/domain/assets/types";
import type { GenerationRun } from "@/domain/generations/types";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";

export interface ResultsHistoryItem extends GenerationHistoryItem {
  title: string;
  width: number | null;
  height: number | null;
  imageUrl: string | null;
}

export interface ResultsHistoryBatch extends GenerationHistoryBatch {
  items: ResultsHistoryItem[];
}

export interface ResultsHistorySnapshot {
  batches: ResultsHistoryBatch[];
  preferences: PreviewPreferences;
}

export interface ResultsSource {
  load(): Promise<ResultsHistorySnapshot>;
  savePreferences(preferences: PreviewPreferences): Promise<PreviewPreferences>;
  annotate(
    id: string,
    changes: Partial<
      Pick<GenerationHistoryItem, "favorite" | "rating" | "notes">
    >,
  ): Promise<GenerationHistoryItem>;
  saveAsReference(resultId: string, name: string): Promise<void>;
  saveAsPreset(resultId: string, name: string): Promise<void>;
}

export interface LocalGenerationAsset {
  assetId: string;
  assetVersionId: string;
  batchId: string;
  promptVersionId: string;
  dnaId: string;
  cleanRenderPrompt: string;
  providerId: GenerationHistoryItem["providerId"];
  modelId: string;
  presetSize: NamedPresetSize;
  title: string;
  width: number;
  height: number;
  createdAt: string;
  imageUrl: string | null;
}

export interface LocalGenerationAssetGateway {
  list(): Promise<LocalGenerationAsset[]>;
}

export function createResultsSource(
  storage: StudioStorage,
  localAssets: LocalGenerationAssetGateway,
): ResultsSource {
  const service = new GenerationHistoryService(storage);

  return {
    async load() {
      const local = await localAssets.list();
      const localByAssetId = new Map(
        local.map((asset) => [asset.assetId, asset]),
      );
      const persisted = await service.list();
      const persistedIds = new Set(persisted.map((item) => item.id));
      const missingByBatch = new Map<string, GenerationHistoryItem[]>();

      for (const asset of local) {
        const id = resultIdFor(asset);
        if (persistedIds.has(id)) continue;
        const item = historyItemFromLocal(asset, id);
        missingByBatch.set(asset.batchId, [
          ...(missingByBatch.get(asset.batchId) ?? []),
          item,
        ]);
      }

      for (const items of missingByBatch.values()) {
        await service.saveBatch(items);
      }

      const [items, batchRecords, loadedPreferences] = await Promise.all([
        service.list(),
        service.batches(),
        service.loadPreferences(),
      ]);
      const validIds = new Set(items.map((item) => item.id));
      const preferences = {
        ...loadedPreferences,
        compareIds: loadedPreferences.compareIds.filter((id) =>
          validIds.has(id),
        ),
      };
      if (
        preferences.compareIds.length !== loadedPreferences.compareIds.length
      ) {
        await service.savePreferences(preferences);
      }

      const itemById = new Map(
        items.map((item) => {
          const localAsset = localByAssetId.get(item.assetId);
          return [
            item.id,
            {
              ...item,
              title: localAsset?.title ?? `Result ${item.id}`,
              width: localAsset?.width ?? null,
              height: localAsset?.height ?? null,
              imageUrl: localAsset?.imageUrl ?? null,
            } satisfies ResultsHistoryItem,
          ];
        }),
      );
      const batches = batchRecords.map((batch) => ({
        ...batch,
        items: batch.itemIds
          .map((id) => itemById.get(id))
          .filter((item): item is ResultsHistoryItem => Boolean(item)),
      }));

      return { batches, preferences };
    },
    savePreferences: (preferences) =>
      service.savePreferences(preferences),
    annotate: (id, changes) => service.annotate(id, changes),
    async saveAsReference(resultId, name) {
      await service.saveAsReference(resultId, name);
    },
    async saveAsPreset(resultId, name) {
      await service.saveAsPreset(resultId, name);
    },
  };
}

function historyItemFromLocal(
  asset: LocalGenerationAsset,
  id: string,
): GenerationHistoryItem {
  return {
    id,
    batchId: asset.batchId,
    assetId: asset.assetId,
    assetVersionId: asset.assetVersionId,
    promptVersionId: asset.promptVersionId as PromptVersionId,
    dnaId: asset.dnaId as PromptDNAId,
    cleanRenderPrompt: asset.cleanRenderPrompt,
    providerId: asset.providerId,
    modelId: asset.modelId,
    presetSize: asset.presetSize,
    favorite: false,
    rating: null,
    notes: "",
    createdAt: asset.createdAt,
  };
}

function resultIdFor(asset: LocalGenerationAsset): string {
  return `generation-result:${asset.assetVersionId}`;
}

export const indexedDbLocalGenerationAssets: LocalGenerationAssetGateway = {
  async list() {
    const { database, objectStore } = getLocalRuntime();
    const heads = await database.assetHeads
      .where("kind")
      .equals("image")
      .toArray();
    heads.sort((left, right) =>
      right.createdAt.localeCompare(left.createdAt),
    );
    const versions = await database.assetVersions.bulkGet(
      heads.map((head) => head.currentVersionId),
    );
    const runIds = versions.flatMap((version) =>
      version?.kind === "image" && version.payload.generationRunId
        ? [version.payload.generationRunId]
        : [],
    );
    const runs = await database.generationRuns.bulkGet(runIds);
    const runById = new Map(
      runs
        .filter((run): run is GenerationRun => Boolean(run))
        .map((run) => [String(run.id), run]),
    );
    const assets: LocalGenerationAsset[] = [];

    for (const [index, head] of heads.entries()) {
      const version = versions[index];
      if (
        !version ||
        version.kind !== "image" ||
        !version.contentRefs[0] ||
        !version.payload.generationRunId
      ) {
        continue;
      }
      const metadata = version.payload.sourceMetadata;
      const run = runById.get(String(version.payload.generationRunId));
      const providerId = approvedProviderId(
        stringValue(metadata.providerId) ??
          (run ? String(run.providerEndpointId) : null),
        stringValue(metadata.modelId) ?? run?.modelId ?? "",
      );
      if (!providerId) continue;
      const presetSize = namedPreset(
        stringValue(metadata.presetSize) ??
          run?.normalizedControls.presetSize ??
          null,
      );
      const promptVersionId =
        run?.promptAssetVersionId ??
        (`prompt-version:${head.id}` as AssetVersionId);
      const bytes = await objectStore.get(version.contentRefs[0].objectKey);
      const imageUrl = bytes
        ? URL.createObjectURL(
            new Blob([bytes], { type: version.payload.mimeType }),
          )
        : null;
      assets.push({
        assetId: String(head.id),
        assetVersionId: String(version.id),
        batchId: `generation-batch:${String(version.payload.generationRunId)}`,
        promptVersionId: String(promptVersionId),
        dnaId:
          stringValue(metadata.promptDnaId) ??
          stringValue(metadata.dnaId) ??
          `prompt-dna:${String(promptVersionId)}`,
        cleanRenderPrompt:
          stringValue(metadata.exactPrompt) ??
          run?.exactFinalPrompt ??
          "",
        providerId,
        modelId:
          stringValue(metadata.modelId) ??
          run?.modelId ??
          providerId,
        presetSize,
        title: head.title,
        width: version.payload.width,
        height: version.payload.height,
        createdAt: String(head.createdAt),
        imageUrl,
      });
    }

    return assets.filter((asset) => asset.cleanRenderPrompt.length > 0);
  },
};

function approvedProviderId(
  provider: string | null,
  model: string,
): GenerationHistoryItem["providerId"] | null {
  const evidence = `${provider ?? ""} ${model}`.toLowerCase();
  if (
    evidence.includes("chatgpt") ||
    evidence.includes("openai") ||
    evidence.includes("gpt-image")
  ) {
    return "chatgpt-images";
  }
  if (
    evidence.includes("nano-banana") ||
    evidence.includes("gemini-3-pro-image")
  ) {
    return "nano-banana-pro";
  }
  return null;
}

function namedPreset(value: string | null): NamedPresetSize {
  if (
    value === "square" ||
    value === "portrait" ||
    value === "story" ||
    value === "landscape"
  ) {
    return value;
  }
  return "landscape";
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

async function openIndexedDbResultsSource(): Promise<ResultsSource> {
  const storage = await IndexedDbStudioStorage.open(
    getLocalRuntime().database,
  );
  return createResultsSource(storage, indexedDbLocalGenerationAssets);
}

export const indexedDbResultsSource: ResultsSource = {
  load: async () => (await openIndexedDbResultsSource()).load(),
  savePreferences: async (preferences) =>
    (await openIndexedDbResultsSource()).savePreferences(preferences),
  annotate: async (id, changes) =>
    (await openIndexedDbResultsSource()).annotate(id, changes),
  saveAsReference: async (resultId, name) =>
    (await openIndexedDbResultsSource()).saveAsReference(resultId, name),
  saveAsPreset: async (resultId, name) =>
    (await openIndexedDbResultsSource()).saveAsPreset(resultId, name),
};
