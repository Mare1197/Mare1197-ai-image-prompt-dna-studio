import { InMemoryStudioStorage } from "@studio/database";
import {
  createPromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "@studio/prompt-dna";
import type { PromptDNAId } from "@studio/shared-types";
import { StudioPromptDnaWorkspacePersistence } from "@/features/prompt-dna/prompt-dna-workspace-persistence";
import { createPresetWorkspaceSource } from "./preset-workspace-source";

const NOW = "2026-07-31T00:00:00.000Z";

describe("preset workspace source", () => {
  it("previews and applies only the selected field while an unrelated exact lock survives", async () => {
    const storage = new InMemoryStudioStorage();
    const persistence = new StudioPromptDnaWorkspacePersistence(storage);
    const source = createPresetWorkspaceSource(storage, persistence);
    const dna = sourceDna();
    const exactCameraLock = {
      id: "exact-camera",
      target: doc("/camera/angle"),
      lock: "exact" as const,
      change: "preserve" as const,
      randomization: "disabled" as const,
      priority: 100,
      expectedValueHash: null,
      reason: "Keep the approved camera.",
    };
    dna.directives.push(exactCameraLock);
    await persistence.save(dna);

    const target = doc("/lighting/contrast");
    const preset = await source.createPreset({
      name: "Hard editorial light",
      description: "Change only lighting contrast.",
      tags: ["lighting", "editorial"],
      target,
      operation: {
        op: "set",
        target,
        value: "hard editorial contrast",
      },
    });

    const preview = await source.previewPreset(preset.id);
    expect(preview.result.applied).toBe(true);
    expect(preview.result.appliedOperations).toHaveLength(1);
    expect((await persistence.load())?.lighting?.contrast).toBe("soft");

    const applied = await source.applyPreview(preview);
    expect(applied.lighting?.contrast).toBe("hard editorial contrast");
    expect(applied.camera?.angle).toBe("low angle");
    expect(applied.directives).toContainEqual(exactCameraLock);
    expect((await persistence.load())?.directives).toContainEqual(
      exactCameraLock,
    );
  });

  it("composes recipes and round-trips the validated library independently of Prompt DNA", async () => {
    const storage = new InMemoryStudioStorage();
    const persistence = new StudioPromptDnaWorkspacePersistence(storage);
    const source = createPresetWorkspaceSource(storage, persistence);
    await persistence.save(sourceDna());

    const cameraTarget = doc("/camera/angle");
    const lightingTarget = doc("/lighting/contrast");
    const camera = await source.createPreset({
      name: "Overhead",
      description: "",
      tags: [],
      target: cameraTarget,
      operation: { op: "set", target: cameraTarget, value: "overhead" },
    });
    const lighting = await source.createPreset({
      name: "Contrast",
      description: "",
      tags: [],
      target: lightingTarget,
      operation: {
        op: "set",
        target: lightingTarget,
        value: "high contrast",
      },
    });
    const recipe = await source.createRecipe({
      name: "Campaign",
      description: "Camera followed by light.",
      presetIds: [camera.id, lighting.id],
    });

    const preview = await source.previewRecipe(recipe.id);
    expect(preview.result.appliedOperations).toHaveLength(2);
    const serialized = await source.exportLibrary();
    const restoredStorage = new InMemoryStudioStorage();
    const restored = createPresetWorkspaceSource(
      restoredStorage,
      new StudioPromptDnaWorkspacePersistence(restoredStorage),
    );
    const snapshot = await restored.importLibrary(serialized);
    expect(snapshot.presets.map((preset) => preset.name).sort()).toEqual([
      "Contrast",
      "Overhead",
    ]);
    expect(snapshot.recipes[0].steps.map((step) => step.presetId)).toEqual([
      camera.id,
      lighting.id,
    ]);
  });
});

function sourceDna(): PromptDNA {
  const dna = createPromptDNA({
    id: "preset-source-dna" as PromptDNAId,
    goal: { title: "Campaign", intent: "Create campaign art" },
    originalPrompt: "A campaign portrait",
    now: NOW,
  });
  dna.camera = {
    entryId: null,
    description: "35mm camera",
    details: [],
    lens: "35mm",
    angle: "low angle",
  };
  dna.lighting = {
    entryId: null,
    description: "soft key",
    details: [],
    direction: "side",
    contrast: "soft",
  };
  return dna;
}

function doc(path: DnaAddress["path"]): DnaAddress {
  return { scope: "document", path };
}
