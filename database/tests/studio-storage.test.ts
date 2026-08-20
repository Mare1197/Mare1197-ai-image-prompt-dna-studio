import "fake-indexeddb/auto";

import type {
  BankEntryId,
  ProjectId,
  PromptDNAId,
  PromptId,
  PromptVersionId,
} from "../../packages/shared-types/src";
import { createPromptDNA } from "../../packages/prompt-dna/src";
import { LocalDatabase } from "../../src/infrastructure/local/database";
import {
  applyStudioSeed,
  BrowserStudioStorage,
  createStudioBackup,
  IndexedDbStudioStorage,
  InMemoryStudioStorage,
  migrateStudioSnapshot,
  parseStudioBackup,
  restoreStudioBackup,
  type ProjectRecord,
  type PromptDnaRecord,
  type PromptRecord,
  type PromptVersionRecord,
  type StorageLike,
} from "../index";

const NOW = "2026-07-30T20:00:00.000Z";
const LATER = "2026-07-30T20:05:00.000Z";

describe("StudioStorage contract", () => {
  it("stores typed records and returns defensive copies", async () => {
    const storage = new InMemoryStudioStorage();
    const record = project();

    await storage.projects.save(record);
    const loaded = await storage.projects.get(record.id);
    loaded!.name = "Changed outside storage";

    await expect(storage.projects.get(record.id)).resolves.toEqual(record);
    await expect(storage.projects.list()).resolves.toEqual([record]);
  });

  it("rejects stale writers and keeps immutable prompt versions", async () => {
    const storage = new InMemoryStudioStorage();
    await storage.projects.save(project());
    await storage.projects.save(
      { ...project(), revision: 2, updatedAt: LATER, name: "Current" },
      { expectedRevision: 1 },
    );

    await expect(
      storage.projects.save(
        { ...project(), revision: 2, updatedAt: LATER, name: "Stale" },
        { expectedRevision: 1 },
      ),
    ).rejects.toThrow(/stale/i);

    await storage.transaction(async (transaction) => {
      await transaction.prompts.save(prompt());
      await transaction.promptVersions.save(promptVersion());
    });
    await expect(
      storage.promptVersions.save({
        ...promptVersion(),
        revision: 2,
        updatedAt: LATER,
      }),
    ).rejects.toThrow(/append-only/i);
  });

  it("commits related prompt records atomically and rolls back failures", async () => {
    const storage = new InMemoryStudioStorage();
    const dnaRecord = promptDna();

    await storage.transaction(async (transaction) => {
      await transaction.projects.save(project());
      await transaction.prompts.save({
        ...prompt(),
        activeVersionId: promptVersion().promptVersionId,
      });
      await transaction.promptVersions.save(promptVersion());
      await transaction.promptDna.save(dnaRecord);
    });

    await expect(storage.promptDna.get(dnaRecord.id)).resolves.toEqual(
      dnaRecord,
    );
    await expect(
      storage.transaction(async (transaction) => {
        await transaction.settings.save(dataRecord("settings", "temporary"));
        throw new Error("cancel transaction");
      }),
    ).rejects.toThrow(/cancel/i);
    await expect(storage.settings.get("temporary")).resolves.toBeNull();
  });

  it("validates Prompt DNA at the storage boundary", async () => {
    const storage = new InMemoryStudioStorage();
    const invalid = structuredClone(promptDna()) as unknown as {
      dna: { schemaVersion: number };
    };
    invalid.dna = { schemaVersion: 99 };

    await expect(
      storage.promptDna.save(invalid as unknown as PromptDnaRecord),
    ).rejects.toThrow(
      /Prompt DNA storage boundary/i,
    );
  });

  it("preserves Prompt DNA locks through snapshots and restore", async () => {
    const source = new InMemoryStudioStorage();
    const record = promptDna();
    record.dna.directives.push({
      id: "lock-original",
      target: { scope: "document", path: "/originalPrompt" },
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "Keep exact",
    });
    await source.transaction(async (transaction) => {
      await transaction.prompts.save(prompt());
      await transaction.promptVersions.save(promptVersion());
      await transaction.promptDna.save(record);
    });
    const target = new InMemoryStudioStorage();

    await target.restore(await source.snapshot(), "replace");

    const restored = await target.promptDna.get(record.id);
    expect(restored?.dna.directives[0].lock).toBe("exact");
  });
});

describe("browser and IndexedDB adapters", () => {
  it("survives browser-storage reload and rejects corrupt envelopes", async () => {
    const backing = new MapStorage();
    const first = new BrowserStudioStorage(backing);
    await first.projects.save(project());

    const second = new BrowserStudioStorage(backing);
    await expect(second.projects.get(project().id)).resolves.toEqual(project());

    backing.setItem("corrupt", "{");
    expect(() => new BrowserStudioStorage(backing, "corrupt")).toThrow(
      /invalid JSON/i,
    );
  });

  it("checks browser metadata quota before changing memory or storage", async () => {
    const backing = new MapStorage();
    const storage = new BrowserStudioStorage(backing, "tiny", 100);

    await expect(storage.projects.save(project())).rejects.toThrow(/quota/i);
    await expect(storage.projects.get(project().id)).resolves.toBeNull();
    expect(backing.getItem("tiny")).toBeNull();
  });

  it("survives IndexedDB reload and rejects cross-instance stale writers", async () => {
    const database = new LocalDatabase(`studio-${crypto.randomUUID()}`);
    try {
      const first = await IndexedDbStudioStorage.open(database);
      const stale = await IndexedDbStudioStorage.open(database);
      await first.projects.save(project());

      const reloaded = await IndexedDbStudioStorage.open(database);
      await expect(reloaded.projects.get(project().id)).resolves.toEqual(
        project(),
      );
      await expect(
        stale.settings.save(dataRecord("settings", "stale-write")),
      ).rejects.toThrow(/stale IndexedDB/i);
    } finally {
      await database.delete();
    }
  });
});

describe("migrations, backups, and seeds", () => {
  it("migrates legacy snapshots deterministically", () => {
    const legacy = {
      schemaVersion: 0,
      createdAt: NOW,
      records: [project()],
    };

    expect(migrateStudioSnapshot(legacy)).toEqual(
      migrateStudioSnapshot(legacy),
    );
    expect(migrateStudioSnapshot(legacy).schemaVersion).toBe(1);
  });

  it("exports, verifies, and restores without overwriting merge conflicts", async () => {
    const source = new InMemoryStudioStorage();
    await source.projects.save(project());
    const backup = await createStudioBackup(source, NOW);
    const parsed = await parseStudioBackup(JSON.stringify(backup));
    const target = new InMemoryStudioStorage();

    await restoreStudioBackup(target, parsed, "merge");
    await expect(target.projects.get(project().id)).resolves.toEqual(project());
    await expect(
      restoreStudioBackup(target, parsed, "merge"),
    ).rejects.toThrow(/conflict/i);
    await expect(target.projects.get(project().id)).resolves.toEqual(project());

    const tampered = structuredClone(backup);
    tampered.snapshot.records = [];
    await expect(parseStudioBackup(JSON.stringify(tampered))).rejects.toThrow(
      /hash/i,
    );
  });

  it("applies category seeds idempotently and refuses user-entry conflicts", async () => {
    const storage = new InMemoryStudioStorage();
    const seedRecord = {
      ...dataRecord("bank", "style-cinematic"),
      bank: "style",
      category: "cinematic",
      source: "built-in-metadata" as const,
    };
    const seed = {
      id: "core-styles",
      version: 1,
      category: "styles",
      records: [seedRecord],
    };

    await expect(applyStudioSeed(storage, seed, NOW)).resolves.toBe("applied");
    await expect(applyStudioSeed(storage, seed, NOW)).resolves.toBe(
      "already-applied",
    );

    const conflicting = new InMemoryStudioStorage();
    await conflicting.banks.save({
      ...seedRecord,
      source: "user",
    });
    await expect(applyStudioSeed(conflicting, seed, NOW)).rejects.toThrow(
      /conflict/i,
    );
  });
});

function project(): ProjectRecord {
  return {
    id: "project-1",
    kind: "project",
    revision: 1,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    projectId: "project-1" as ProjectId,
    name: "Studio project",
    description: "",
  };
}

function prompt(): PromptRecord {
  return {
    id: "prompt-1",
    kind: "prompt",
    revision: 1,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    promptId: "prompt-1" as PromptId,
    projectId: null,
    title: "Prompt",
    originalText: "A silver coupe at night",
    activeVersionId: null,
  };
}

function promptVersion(): PromptVersionRecord {
  return {
    id: "version-1",
    kind: "prompt-version",
    revision: 1,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    promptVersionId: "version-1" as PromptVersionId,
    promptId: "prompt-1" as PromptId,
    parentVersionId: null,
    label: "V1",
    cleanRenderPrompt: null,
    state: "draft",
  };
}

function promptDna(): PromptDnaRecord {
  return {
    id: "dna-1",
    kind: "prompt-dna",
    revision: 1,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    promptVersionId: "version-1" as PromptVersionId,
    dna: createPromptDNA({
      id: "dna-1" as PromptDNAId,
      originalPrompt: "A silver coupe at night",
      now: NOW,
    }),
  };
}

function dataRecord<
  Kind extends
    | "bank"
    | "preset"
    | "character"
    | "creature"
    | "vehicle"
    | "reference"
    | "result"
    | "workflow"
    | "settings",
>(kind: Kind, id: string) {
  return {
    id,
    kind,
    revision: 1,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    name: id,
    data: { entryId: "bank-entry" as BankEntryId },
  };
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
