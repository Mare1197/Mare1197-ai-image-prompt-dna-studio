import {
  BrowserStudioStorage,
  InMemoryStudioStorage,
  type StorageLike,
} from "../../../database";
import type {
  HumanId,
  PromptDNAId,
  PromptId,
  ReferenceId,
} from "../../shared-types/src";
import { createPromptDNA, type PromptDNA } from "../../prompt-dna/src";
import { composePrompt, type PromptComposition } from "../../prompt-composer/src";
import { PromptHistoryService } from "./service";

const T0 = "2026-07-30T00:00:00.000Z";
const T1 = "2026-07-30T01:00:00.000Z";
const T2 = "2026-07-30T02:00:00.000Z";
const T3 = "2026-07-30T03:00:00.000Z";

describe("prompt history", () => {
  it("initializes immutable 0P and creates sequential major versions", async () => {
    const { service, promptId, dna } = await setup();
    const original = await service.get(promptId, "0P");
    expect(original.cleanRenderPrompt).toBeNull();
    expect(original.isActive).toBe(true);

    const v1Dna = changed(dna, "Cinematic night");
    const v1 = await service.save({
      promptId,
      dna: v1Dna,
      composition: composePrompt(v1Dna),
      title: "Cinematic rewrite",
      kind: "major",
      now: T1,
    });
    const v2Dna = changed(v1Dna, "Editorial night");
    const v2 = await service.save({
      promptId,
      dna: v2Dna,
      composition: composePrompt(v2Dna),
      title: "Editorial rewrite",
      kind: "major",
      now: T2,
    });

    expect([v1.versionId, v2.versionId]).toEqual(["V1", "V2"]);
    expect(v1.parentVersionId).toBe("0P");
    expect(v2.parentVersionId).toBe("V1");
    expect(v2.isActive).toBe(true);
    expect((await service.get(promptId, "V1")).cleanRenderPrompt).toBe(
      v1.cleanRenderPrompt,
    );
  });

  it("creates collision-safe named branches without overwriting the parent", async () => {
    const { service, promptId, dna } = await setup();
    const v1Dna = changed(dna, "Primary version");
    const v1 = await saveMajor(service, promptId, v1Dna, T1);
    const branchDna = changed(v1Dna, "Cinematic branch");
    const first = await service.save({
      promptId,
      dna: branchDna,
      composition: composePrompt(branchDna),
      title: "Cinema",
      kind: "branch",
      direction: "cinematic",
      parentStorageId: v1.storageId,
      now: T2,
    });
    const second = await service.save({
      promptId,
      dna: changed(v1Dna, "Alternate cinema"),
      composition: composePrompt(changed(v1Dna, "Alternate cinema")),
      title: "Cinema two",
      kind: "branch",
      direction: "cinematic",
      parentStorageId: v1.storageId,
      now: T3,
    });

    expect([first.versionId, second.versionId]).toEqual([
      "V1-Cinematic-1",
      "V1-Cinematic-2",
    ]);
    expect(first.parentStorageId).toBe(v1.storageId);
    expect((await service.get(promptId, "V1")).dna.goal.title).toBe(
      "Primary version",
    );
  });

  it("loads any saved version as active without mutating its content", async () => {
    const { service, promptId, dna } = await setup();
    const v1 = await saveMajor(service, promptId, changed(dna, "V1"), T1);
    await saveMajor(service, promptId, changed(dna, "V2"), T2);

    const active = await service.setActive(promptId, "V1", T3);
    expect(active.isActive).toBe(true);
    expect(active.storageId).toBe(v1.storageId);
    expect((await service.get(promptId, "V2")).isActive).toBe(false);
  });

  it("updates favorite, rating, title, and notes outside immutable content", async () => {
    const { service, promptId, dna } = await setup();
    const v1 = await saveMajor(service, promptId, changed(dna, "V1"), T1);
    const originalPrompt = v1.cleanRenderPrompt;
    const annotated = await service.annotate(promptId, "V1", {
      title: "Hero version",
      favorite: true,
      rating: 5,
      notes: "Strong composition",
      now: T2,
    });

    expect(annotated).toMatchObject({
      title: "Hero version",
      favorite: true,
      rating: 5,
      notes: "Strong composition",
      cleanRenderPrompt: originalPrompt,
    });
  });

  it("stores adapter, references, locks, and meaningful changed fields", async () => {
    const { service, promptId, dna } = await setup();
    const next = changed(dna, "Locked identity");
    next.modelAdapter = { adapterId: "chatgpt-images", modelId: null };
    next.references.push({
      referenceId: "ref-1" as ReferenceId,
      roles: ["composition"],
      priority: 50,
      weight: 0.8,
      crop: null,
      focusRegions: [],
      state: "include",
      locked: true,
      notes: "Layout only",
      populatedTargets: [],
    });
    next.directives.push({
      id: "lock-goal",
      target: { scope: "document", path: "/goal/title" },
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "hero intent",
    });
    const version = await saveMajor(service, promptId, next, T1);

    expect(version.adapterId).toBe("chatgpt-images");
    expect(version.references).toHaveLength(1);
    expect(version.locks).toHaveLength(1);
    expect(version.changedFields).toContain("/goal/title");
    expect(version.changedFields).not.toContain("/updatedAt");
    expect(version.changedFields).not.toContain("/activeVersionId");
  });

  it("shows DNA and prompt diffs", async () => {
    const { service, promptId, dna } = await setup();
    await saveMajor(service, promptId, changed(dna, "First"), T1);
    await saveMajor(service, promptId, changed(dna, "Second"), T2);

    const diff = await service.diff(promptId, "V1", "V2");
    expect(diff.dna).toContainEqual(
      expect.objectContaining({ path: "/goal/title", kind: "changed" }),
    );
    expect(diff.prompt.changed).toBe(true);
    expect(diff.prompt.before).not.toBe(diff.prompt.after);
  });

  it("restores and duplicates as new linked versions", async () => {
    const { service, promptId, dna } = await setup();
    const v1 = await saveMajor(service, promptId, changed(dna, "First"), T1);
    await saveMajor(service, promptId, changed(dna, "Second"), T2);
    const sourceComposition = composePrompt(v1.dna);

    const restored = await service.restore(
      promptId,
      "V1",
      sourceComposition,
      T3,
    );
    const copy = await service.duplicate(
      promptId,
      "V1",
      sourceComposition,
      "2026-07-30T04:00:00.000Z",
    );

    expect(restored.versionId).toBe("V3");
    expect(restored.restoredFrom).toBe(v1.storageId);
    expect(copy.versionId).toBe("V1-Copy-1");
    expect(copy.duplicatedFrom).toBe(v1.storageId);
    expect((await service.list(promptId))).toHaveLength(5);
  });

  it("supports tree, timeline filters, search, unambiguous shorthand, and export", async () => {
    const { service, promptId, dna } = await setup();
    const v1 = await saveMajor(service, promptId, changed(dna, "Base hero"), T1);
    const branchDna = changed(v1.dna, "Cinematic hero");
    await service.save({
      promptId,
      dna: branchDna,
      composition: composePrompt(branchDna),
      title: "Cinematic hero",
      kind: "branch",
      direction: "Cinematic",
      parentStorageId: v1.storageId,
      now: T2,
    });
    await service.annotate(promptId, "V1-Cinematic-1", {
      favorite: true,
      rating: 4,
      notes: "Hero lighting",
      now: T3,
    });

    expect((await service.get(promptId, "cinematic hero")).versionId).toBe(
      "V1-Cinematic-1",
    );
    expect(
      await service.list(promptId, {
        search: "lighting",
        favorite: true,
        minimumRating: 4,
      }),
    ).toHaveLength(1);
    const tree = await service.tree(promptId);
    expect(tree[0].version.versionId).toBe("0P");
    expect(tree[0].children[0].version.versionId).toBe("V1");
    expect(tree[0].children[0].children[0].version.versionId).toBe(
      "V1-Cinematic-1",
    );
    const exported = await service.export(promptId, T3);
    expect(exported.format).toBe("prompt-dna-history");
    expect(exported.versions.map((version) => version.versionId)).toEqual([
      "0P",
      "V1",
      "V1-Cinematic-1",
    ]);
  });

  it("survives a browser-storage reload", async () => {
    const backing = new MapStorage();
    const first = new PromptHistoryService(new BrowserStudioStorage(backing));
    const promptId = "prompt-reload" as PromptId;
    const dna = makeDna();
    await first.initialize({
      promptId,
      title: "Reload",
      originalText: "Original",
      dna,
      now: T0,
    });
    await saveMajor(first, promptId, changed(dna, "Persisted"), T1);

    const second = new PromptHistoryService(new BrowserStudioStorage(backing));
    const versions = await second.list(promptId);
    expect(versions.map((version) => version.versionId)).toEqual(["0P", "V1"]);
    expect(versions[1].dna.goal.title).toBe("Persisted");
    expect(versions[1].isActive).toBe(true);
  });

  it("rejects mismatched compositions atomically", async () => {
    const storage = new InMemoryStudioStorage();
    const service = new PromptHistoryService(storage);
    const promptId = "prompt-atomic" as PromptId;
    const dna = makeDna();
    await service.initialize({
      promptId,
      title: "Atomic",
      originalText: "Original",
      dna,
      now: T0,
    });
    const composition = {
      ...composePrompt(dna),
      dnaId: "other-dna",
    } as PromptComposition;

    await expect(
      service.save({
        promptId,
        dna,
        composition,
        title: "Invalid",
        kind: "major",
        now: T1,
      }),
    ).rejects.toThrow("does not match");
    expect(await service.list(promptId)).toHaveLength(1);
  });
});

async function setup() {
  const storage = new InMemoryStudioStorage();
  const service = new PromptHistoryService(storage);
  const promptId = "prompt-1" as PromptId;
  const dna = makeDna();
  await service.initialize({
    promptId,
    title: "Studio prompt",
    originalText: "Original user input",
    dna,
    now: T0,
  });
  return { storage, service, promptId, dna };
}

async function saveMajor(
  service: PromptHistoryService,
  promptId: PromptId,
  dna: PromptDNA,
  now: string,
) {
  return service.save({
    promptId,
    dna,
    composition: composePrompt(dna),
    title: dna.goal.title,
    kind: "major",
    now,
  });
}

function makeDna(): PromptDNA {
  const dna = createPromptDNA({
    id: "dna-history" as PromptDNAId,
    originalPrompt: "Original user input",
    goal: { title: "Original", intent: "Create a coherent editorial image" },
    now: T0,
  });
  dna.humans.push({
    id: "human-history" as HumanId,
    kind: "human",
    role: "primary",
    identity: { profileId: null, name: "Ava", description: null },
    adultStatus: "adult-confirmed",
    appearance: { agePresentation: "adult", hair: null, features: [] },
    wardrobe: { outfitId: null, garments: [], stylingNotes: [] },
    footwear: null,
    pose: null,
    styleSelections: [],
  });
  return dna;
}

function changed(dna: PromptDNA, title: string): PromptDNA {
  const next = structuredClone(dna);
  next.goal.title = title;
  return next;
}

class MapStorage implements StorageLike {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

