import { InMemoryStudioStorage } from "@studio/database";
import {
  createResultsSource,
  type LocalGenerationAsset,
} from "./results-source";

const CREATED_AT = "2026-07-30T10:00:00.000Z";

describe("results source", () => {
  it("indexes approved local generation assets and persists review metadata", async () => {
    const storage = new InMemoryStudioStorage();
    const assets = [
      localAsset("image-1", "version-1", "First result"),
      localAsset("image-2", "version-2", "Second result"),
    ];
    const source = createResultsSource(storage, {
      list: async () => assets,
    });

    const first = await source.load();
    expect(first.batches).toHaveLength(1);
    expect(first.batches[0].items).toHaveLength(2);
    expect(first.batches[0].items[0]).toMatchObject({
      title: "First result",
      imageUrl: "data:image/png;base64,first",
      favorite: false,
    });

    const firstId = first.batches[0].items[0].id;
    await source.annotate(firstId, {
      favorite: true,
      rating: 5,
      notes: "Preserve the cyan edge light.",
    });
    await source.savePreferences({
      previewSize: 252,
      compareIds: first.batches[0].itemIds,
    });
    await source.saveAsReference(firstId, "Cyan edge reference");
    await source.saveAsPreset(firstId, "Cyan edge preset");

    const reloaded = await source.load();
    expect(reloaded.preferences).toEqual({
      previewSize: 252,
      compareIds: first.batches[0].itemIds,
    });
    expect(reloaded.batches[0].items[0]).toMatchObject({
      favorite: true,
      rating: 5,
      notes: "Preserve the cyan edge light.",
    });
    expect(await storage.references.list()).toHaveLength(1);
    expect(await storage.presets.list()).toHaveLength(1);
  });

  it("does not duplicate imported generation records on reload", async () => {
    const storage = new InMemoryStudioStorage();
    const source = createResultsSource(storage, {
      list: async () => [
        localAsset("image-1", "version-1", "Only result"),
      ],
    });

    await source.load();
    await source.load();

    expect(await storage.results.list()).toHaveLength(1);
  });
});

function localAsset(
  assetId: string,
  assetVersionId: string,
  title: string,
): LocalGenerationAsset {
  return {
    assetId,
    assetVersionId,
    batchId: "generation-batch:run-1",
    promptVersionId: "prompt-version-1",
    dnaId: "prompt-dna-1",
    cleanRenderPrompt: `${title}, cinematic night lighting`,
    providerId: "chatgpt-images",
    modelId: "gpt-image-2",
    presetSize: "landscape",
    title,
    width: 1536,
    height: 1024,
    createdAt: CREATED_AT,
    imageUrl:
      assetId === "image-1"
        ? "data:image/png;base64,first"
        : "data:image/png;base64,second",
  };
}
