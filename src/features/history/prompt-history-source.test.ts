import {
  BrowserStudioStorage,
  InMemoryStudioStorage,
  type StorageLike,
} from "../../../database";
import { StudioPromptHistoryWorkspaceSource } from "./prompt-history-source";
import {
  HISTORY_TEST_PROMPT_ID,
  seedPromptHistory,
} from "./prompt-history-test-fixtures";

const PROMPT_ID = HISTORY_TEST_PROMPT_ID;

describe("Prompt history workspace source", () => {
  it("aggregates relationships and supports active load, diff, append-only restore/duplicate, annotations, and export", async () => {
    const storage = new InMemoryStudioStorage();
    const seeded = await seedPromptHistory(storage);
    const source = new StudioPromptHistoryWorkspaceSource(storage);

    const initial = await source.load();
    expect(initial.groups).toHaveLength(1);
    expect(initial.groups[0]?.versions.map((version) => version.versionId)).toEqual([
      "0P",
      "V1",
      "V1-Camera-1",
    ]);
    expect(initial.groups[0]?.tree[0]?.children[0]?.version.versionId).toBe("V1");
    expect(
      initial.groups[0]?.tree[0]?.children[0]?.children[0]?.version.versionId,
    ).toBe("V1-Camera-1");

    const loaded = await source.setActive(PROMPT_ID, "V1");
    expect(loaded.isActive).toBe(true);
    const difference = await source.diff(
      PROMPT_ID,
      seeded.major.storageId,
      seeded.branch.storageId,
    );
    expect(difference.prompt.changed).toBe(true);
    expect(difference.dna.some((entry) => entry.path === "/camera/angle")).toBe(
      true,
    );

    const annotated = await source.annotate(PROMPT_ID, "V1", {
      title: "Approved hero",
      notes: "Keep this controlled camera direction.",
      favorite: true,
      rating: 5,
    });
    expect(annotated).toMatchObject({
      title: "Approved hero",
      notes: "Keep this controlled camera direction.",
      favorite: true,
      rating: 5,
    });

    const beforeAppend = await source.load();
    const originalMajor = beforeAppend.groups[0]?.versions.find(
      (version) => version.versionId === "V1",
    );
    const restored = await source.restore(PROMPT_ID, "V1");
    const duplicated = await source.duplicate(
      PROMPT_ID,
      seeded.branch.storageId,
    );
    expect(restored.versionId).toBe("V2");
    expect(restored.restoredFrom).toBe(seeded.major.storageId);
    expect(duplicated.versionId).toBe("V1-Camera-1-Copy-1");
    expect(duplicated.duplicatedFrom).toBe(seeded.branch.storageId);

    const afterAppend = await source.load();
    expect(afterAppend.versionCount).toBe(5);
    expect(
      afterAppend.groups[0]?.versions.find(
        (version) => version.versionId === "V1",
      )?.dna,
    ).toEqual(originalMajor?.dna);
    const exported = await source.export(PROMPT_ID);
    expect(exported.format).toBe("prompt-dna-history");
    expect(exported.versions).toHaveLength(5);
  });

  it("survives a browser-storage adapter reload and filters without losing lineage data", async () => {
    const values = new Map<string, string>();
    const browserStorage: StorageLike = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
    };
    const firstStorage = new BrowserStudioStorage(
      browserStorage,
      "prompt-history-reload",
    );
    await seedPromptHistory(firstStorage);

    const reopened = new BrowserStudioStorage(
      browserStorage,
      "prompt-history-reload",
    );
    const source = new StudioPromptHistoryWorkspaceSource(reopened);
    const snapshot = await source.load({
      search: "camera",
      versionFilter: "branch",
    });
    expect(snapshot.versionCount).toBe(1);
    expect(snapshot.groups[0]?.versions[0]?.versionId).toBe("V1-Camera-1");
    expect(snapshot.groups[0]?.versions[0]?.parentVersionId).toBe("V1");
  });
});
