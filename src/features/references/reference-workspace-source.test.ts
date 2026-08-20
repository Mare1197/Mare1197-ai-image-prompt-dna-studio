import {
  IndexedDbStudioStorage,
  InMemoryStudioStorage,
} from "@studio/database";
import {
  createPromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "@studio/prompt-dna";
import type {
  PromptDNAId,
  PromptVersionId,
} from "@studio/shared-types";
import type { LocalReferenceSummary } from "@/features/assets/local-assets";
import type {
  PromptDnaWorkspacePersistence,
} from "@/features/prompt-dna/prompt-dna-workspace-persistence";
import { LocalDatabase } from "@/infrastructure/local/database";
import {
  createReferenceWorkspaceSource,
  type ReferenceAssetGateway,
} from "./reference-workspace-source";

describe("reference workspace source", () => {
  it("persists six-plus reference controls and prompt-version links through storage interfaces", async () => {
    const storage = new InMemoryStudioStorage();
    const persistence = memoryDnaPersistence(baseDna());
    const gateway = fakeGateway();
    let source = createReferenceWorkspaceSource(
      storage,
      gateway,
      persistence,
    );

    const imported = await source.importFiles(
      Array.from(
        { length: 6 },
        (_, index) =>
          new File([`reference-${index}`], `reference-${index}.png`, {
            type: "image/png",
          }),
      ),
    );

    expect(imported.activeCount).toBe(6);
    expect(imported.minimumCapacity).toBe(6);
    expect(imported.items).toHaveLength(6);
    expect(await storage.references.list()).toHaveLength(6);

    const item = imported.items[0];
    await source.update(item.referenceId, {
      roles: ["cameraAngle", "lighting"],
      priority: 88,
      weight: 0.85,
      crop: { x: 0.1, y: 0.1, width: 0.7, height: 0.7 },
      focusRegions: [{ x: 0.2, y: 0.2, width: 0.25, height: 0.25 }],
      state: "include",
      notes: "Preserve the low camera and rim-light placement.",
    });
    await source.linkPromptVersion(
      item.referenceId,
      "V2-Camera-1" as PromptVersionId,
    );
    await source.setLocked(item.referenceId, true);

    source = createReferenceWorkspaceSource(storage, gateway, persistence);
    const restored = await source.load();
    const restoredItem = restored.items.find(
      (candidate) => candidate.referenceId === item.referenceId,
    );
    expect(restoredItem).toMatchObject({
      roles: ["cameraAngle", "lighting"],
      priority: 88,
      weight: 0.85,
      crop: { x: 0.1, y: 0.1, width: 0.7, height: 0.7 },
      focusRegions: [
        { x: 0.2, y: 0.2, width: 0.25, height: 0.25 },
      ],
      state: "include",
      locked: true,
      notes: "Preserve the low camera and rim-light placement.",
      promptVersionId: "V2-Camera-1",
    });

    const stored = await storage.references.get(
      `reference-workspace:${item.referenceId}`,
    );
    expect(stored?.data).toMatchObject({
      type: "reference-workspace-entry",
      reference: {
        referenceId: item.referenceId,
        roles: ["cameraAngle", "lighting"],
        locked: true,
      },
    });
  });

  it("restores rich reference metadata from the structured IndexedDB adapter", async () => {
    const database = new LocalDatabase(
      `reference-workspace-test-${crypto.randomUUID()}`,
    );
    const gateway = fakeGateway();
    try {
      const firstStorage = await IndexedDbStudioStorage.open(database);
      const firstSource = createReferenceWorkspaceSource(
        firstStorage,
        gateway,
        memoryDnaPersistence(baseDna()),
      );
      const imported = await firstSource.importFiles([
        new File(["indexed"], "indexed.png", { type: "image/png" }),
      ]);
      await firstSource.update(imported.items[0].referenceId, {
        roles: ["composition", "lighting"],
        priority: 91,
        notes: "Durable metadata",
      });

      const reopenedStorage = await IndexedDbStudioStorage.open(database);
      const reopenedSource = createReferenceWorkspaceSource(
        reopenedStorage,
        gateway,
        memoryDnaPersistence(baseDna()),
      );
      const restored = await reopenedSource.load();
      expect(restored.items[0]).toMatchObject({
        roles: ["composition", "lighting"],
        priority: 91,
        notes: "Durable metadata",
      });
    } finally {
      database.close();
      await database.delete();
    }
  });

  it("keeps exact locks intact and marks the selective extraction proposal blocked", async () => {
    const dna = baseDna();
    dna.directives.push({
      id: "exact-camera",
      target: documentTarget("/camera"),
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "Preserve the approved camera.",
    });
    const persistence = memoryDnaPersistence(dna);
    const source = createReferenceWorkspaceSource(
      new InMemoryStudioStorage(),
      fakeGateway(),
      persistence,
    );
    const imported = await source.importFiles([
      new File(["camera"], "camera.png", { type: "image/png" }),
    ]);
    const referenceId = imported.items[0].referenceId;
    const updated = await source.update(referenceId, {
      roles: ["cameraAngle"],
    });
    const target = updated.items[0].extractionTargets.find(
      (candidate) => candidate.target.path === "/camera",
    );
    expect(target).toBeDefined();

    const preview = await source.previewExtractions([
      { referenceId, targetKey: target!.key },
    ]);
    expect(preview.proposals[0]).toMatchObject({
      status: "blocked",
      issueCodes: expect.arrayContaining([
        "exact-lock-blocked-extraction",
      ]),
    });
    await expect(
      source.applyExtractions(preview.report, [
        preview.proposals[0].id,
      ]),
    ).rejects.toThrow(/blocking safety issues/i);
    expect((await persistence.load())?.camera?.angle).toBe("low angle");
  });

  it("surfaces competing references that propose different values for one target", async () => {
    const source = createReferenceWorkspaceSource(
      new InMemoryStudioStorage(),
      fakeGateway(),
      memoryDnaPersistence(baseDna()),
    );
    const imported = await source.importFiles([
      new File(["one"], "calm.png", { type: "image/png" }),
      new File(["two"], "charged.png", { type: "image/png" }),
    ]);
    for (const item of imported.items) {
      await source.update(item.referenceId, { roles: ["mood"] });
    }
    const ready = await source.load();
    const requests = ready.items.map((item) => ({
      referenceId: item.referenceId,
      targetKey: item.extractionTargets.find(
        (candidate) => candidate.target.path === "/mood",
      )!.key,
    }));
    const preview = await source.previewExtractions(requests);

    expect(
      preview.report.warnings.map((warning) => warning.code),
    ).toContain("competing-extraction-proposals");
    expect(preview.proposals).toHaveLength(2);
    expect(preview.proposals.every((proposal) => proposal.status === "warning"))
      .toBe(true);
  });

  it("reports crop and focus conflicts without silently repairing user metadata", async () => {
    const source = createReferenceWorkspaceSource(
      new InMemoryStudioStorage(),
      fakeGateway(),
      memoryDnaPersistence(baseDna()),
    );
    const imported = await source.importFiles([
      new File(["crop"], "crop.png", { type: "image/png" }),
    ]);
    const item = imported.items[0];
    const updated = await source.update(item.referenceId, {
      crop: { x: 0, y: 0, width: 0.4, height: 0.4 },
      focusRegions: [{ x: 0.7, y: 0.7, width: 0.2, height: 0.2 }],
    });

    expect(updated.issues.map((issue) => issue.code)).toContain(
      "focus-outside-crop",
    );
    expect(updated.items[0].focusRegions[0].x).toBe(0.7);
  });
});

function baseDna(): PromptDNA {
  const dna = createPromptDNA({
    id: "reference-workspace-dna" as PromptDNAId,
    goal: {
      title: "Reference workspace",
      intent: "Build a precise reference-led image",
    },
    originalPrompt: "Build a precise reference-led image",
    now: "2026-07-31T08:00:00.000Z",
  });
  dna.camera = {
    entryId: null,
    description: "35mm environmental portrait",
    details: [],
    lens: "35mm",
    angle: "low angle",
  };
  dna.lighting = {
    entryId: null,
    description: "soft rim light",
    details: [],
    direction: "side",
    contrast: "soft",
  };
  dna.mood = {
    entryId: null,
    description: "restrained",
    details: [],
  };
  return dna;
}

function memoryDnaPersistence(
  initial: PromptDNA,
): PromptDnaWorkspacePersistence {
  let value: PromptDNA | null = structuredClone(initial);
  return {
    load: vi.fn(async () => (value ? structuredClone(value) : null)),
    save: vi.fn(async (dna) => {
      value = structuredClone(dna);
    }),
    generateDefaultVariations: vi.fn(async () => []),
  };
}

function fakeGateway(): ReferenceAssetGateway {
  const assets: LocalReferenceSummary[] = [];
  return {
    list: vi.fn(async () => structuredClone(assets)),
    import: vi.fn(async (files: readonly File[]) => {
      const firstIndex = assets.length;
      return files.map((file: File, index: number) => {
        const next = asset(
          firstIndex + index + 1,
          file.name.replace(/\.[^.]+$/, ""),
        );
        assets.push(next);
        return structuredClone(next);
      });
    }),
    previewUrl: vi.fn(async () => null),
  };
}

function asset(index: number, title: string): LocalReferenceSummary {
  return {
    assetId: `reference-${index}`,
    versionId: `reference-version-${index}`,
    kind: "reference",
    title,
    tags: [],
    projectIds: [],
    revision: 1,
    createdAt: "2026-07-31T08:00:00.000Z",
    updatedAt: "2026-07-31T08:00:00.000Z",
    archivedAt: null,
    detail: "Imported from this device",
    objectKey: null,
    mimeType: "image/png",
  };
}

function documentTarget(path: DnaAddress["path"]): DnaAddress {
  return { scope: "document", path };
}
