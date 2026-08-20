import { InMemoryStudioStorage } from "../../../database";
import type {
  PromptDNAId,
  PromptVersionId,
} from "../../shared-types/src";
import {
  adaptiveColumnCount,
  compareIsReady,
  diffPromptText,
  moveViewer,
  openViewer,
  toggleCompare,
} from "./controller";
import { GenerationHistoryService } from "./service";
import type { GenerationHistoryItem } from "./types";

const T0 = "2026-07-30T00:00:00.000Z";

describe("generation history", () => {
  it("persists batch rows without selecting a hidden best result", async () => {
    const service = new GenerationHistoryService(new InMemoryStudioStorage());
    const batch = await service.saveBatch([item("r1"), item("r2")]);
    expect(batch).toMatchObject({ id: "batch-1", itemIds: ["r1", "r2"] });
    const stored = await service.list();
    expect(stored).toHaveLength(2);
    expect(stored.every((result) => !("best" in result))).toBe(true);
    expect((await service.batches())[0].itemIds).toEqual(["r1", "r2"]);
  });

  it("validates atomic batch identity", async () => {
    const service = new GenerationHistoryService(new InMemoryStudioStorage());
    await expect(
      service.saveBatch([{ ...item("r1"), batchId: "a" }, { ...item("r2"), batchId: "b" }]),
    ).rejects.toThrow("batch ID");
    expect(await service.list()).toEqual([]);
  });

  it("persists preview size, compare selection, annotations, references, and presets", async () => {
    const storage = new InMemoryStudioStorage();
    const service = new GenerationHistoryService(storage);
    await service.saveBatch([item("r1"), item("r2")]);
    await service.savePreferences({ previewSize: 240, compareIds: ["r1", "r2"] });
    const annotated = await service.annotate("r1", {
      favorite: true,
      rating: 5,
      notes: "Strong lighting",
    });
    expect(annotated).toMatchObject({
      favorite: true,
      rating: 5,
      notes: "Strong lighting",
    });
    const reference = await service.saveAsReference("r1", "Lighting reference");
    expect(reference.data).toMatchObject({ sourceResultId: "r1" });
    const preset = await service.saveAsPreset("r1", "Landscape launch preset");
    expect(preset.data).toMatchObject({
      type: "generation-result-preset",
      sourceResultId: "r1",
      presetSize: "landscape",
    });

    const reloaded = new GenerationHistoryService(
      new InMemoryStudioStorage({ initialSnapshot: await storage.snapshot() }),
    );
    expect(await reloaded.loadPreferences()).toEqual({
      previewSize: 240,
      compareIds: ["r1", "r2"],
    });
    expect((await reloaded.list()).find((result) => result.id === "r1")?.rating).toBe(5);
  });

  it("computes adaptive rows from a bounded preview slider", () => {
    expect(adaptiveColumnCount(1200, 180)).toBe(6);
    expect(adaptiveColumnCount(320, 500)).toBe(1);
    expect(adaptiveColumnCount(1000, 20)).toBeGreaterThan(1);
  });

  it("loops viewer navigation and supports only 2/4 compare readiness", () => {
    let viewer = openViewer(["r1", "r2", "r3"], "r1");
    viewer = moveViewer(viewer, "previous");
    expect(viewer.activeId).toBe("r3");
    viewer = moveViewer(viewer, "next");
    expect(viewer.activeId).toBe("r1");

    let preferences = { previewSize: 180, compareIds: [] as string[] };
    preferences = toggleCompare(preferences, "r1");
    expect(compareIsReady(preferences.compareIds)).toBe(false);
    preferences = toggleCompare(preferences, "r2");
    expect(compareIsReady(preferences.compareIds)).toBe(true);
    preferences = toggleCompare(preferences, "r3");
    expect(compareIsReady(preferences.compareIds)).toBe(false);
    preferences = toggleCompare(preferences, "r4");
    expect(compareIsReady(preferences.compareIds)).toBe(true);
    expect(() => toggleCompare(preferences, "r5")).toThrow("at most four");
  });

  it("provides prompt diff evidence for comparison", () => {
    const diff = diffPromptText(
      "A cinematic red car at night.",
      "A cinematic blue car at night.",
    );
    expect(diff.changed).toBe(true);
    expect(diff.commonPrefixLength).toBeGreaterThan(10);
    expect(diff.commonSuffixLength).toBeGreaterThan(10);
  });
});

function item(id: string): GenerationHistoryItem {
  return {
    id,
    batchId: "batch-1",
    assetId: `asset-${id}`,
    assetVersionId: `asset-version-${id}`,
    promptVersionId: "prompt-1::V1" as PromptVersionId,
    dnaId: "dna-1" as PromptDNAId,
    cleanRenderPrompt: `Clean prompt ${id}`,
    providerId: "chatgpt-images",
    modelId: "gpt-image-2",
    presetSize: "landscape",
    favorite: false,
    rating: null,
    notes: "",
    createdAt: T0,
  };
}
