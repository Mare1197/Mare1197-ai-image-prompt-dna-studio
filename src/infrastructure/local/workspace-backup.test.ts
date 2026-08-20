import "fake-indexeddb/auto";
import type {
  AssetHead,
  AssetId,
  AssetVersion,
  AssetVersionId,
} from "@/domain/assets/types";
import { IndexedDbObjectStore } from "./indexeddb-object-store";
import { LocalDatabase } from "./database";
import {
  createWorkspaceBackup,
  parseWorkspaceBackup,
  restoreWorkspaceBackup,
} from "./workspace-backup";

describe("workspace backup", () => {
  let source: LocalDatabase;
  let target: LocalDatabase;

  beforeEach(() => {
    source = new LocalDatabase(`backup-source-${crypto.randomUUID()}`);
    target = new LocalDatabase(`backup-target-${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    await source.delete();
    await target.delete();
  });

  it("exports and restores metadata plus referenced image bytes", async () => {
    const sourceStore = new IndexedDbObjectStore(source);
    const targetStore = new IndexedDbObjectStore(target);
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const stored = await sourceStore.put({
      bytes,
      extension: "png",
      mimeType: "image/png",
    });
    const assetId = "image-1" as AssetId;
    const versionId = "image-version-1" as AssetVersionId;
    const head: AssetHead<"image"> = {
      id: assetId,
      kind: "image",
      currentVersionId: versionId,
      projectIds: [],
      title: "Recovered image",
      tags: [],
      createdAt: "2026-07-28T00:00:00.000Z",
      updatedAt: "2026-07-28T00:00:00.000Z",
      archivedAt: null,
    };
    const version: AssetVersion<"image"> = {
      id: versionId,
      assetId,
      kind: "image",
      revision: 1,
      payload: {
        width: 1,
        height: 1,
        mimeType: "image/png",
        contentSha256: stored.sha256,
        thumbnailRef: null,
        generationRunId: "run-1",
        sourceMetadata: { exactPrompt: "A recovered image" },
        visualAnalysisStatus: "not-requested",
      },
      contentRefs: [stored],
      parentVersionIds: [],
      changeReason: "generated",
      actor: { type: "user", id: "local-user" },
      createdAt: "2026-07-28T00:00:00.000Z",
    };
    await source.assetHeads.put(head);
    await source.assetVersions.put(version);
    await source.studioRecords.put({
      kind: "preset",
      id: "preset-1",
      updatedAt: "2026-07-28T00:00:00.000Z",
      record: {
        id: "preset-1",
        kind: "preset",
        name: "Recovered preset",
        data: { source: "backup-test" },
        revision: 1,
        createdAt: "2026-07-28T00:00:00.000Z",
        updatedAt: "2026-07-28T00:00:00.000Z",
        archivedAt: null,
      },
    });
    await source.studioMetadata.put({
      key: "studio-snapshot",
      value: {
        schemaVersion: 1,
        createdAt: "2026-07-28T00:00:00.000Z",
      },
      updatedAt: "2026-07-28T00:00:00.000Z",
    });

    const backup = await createWorkspaceBackup(source, sourceStore);
    const parsed = parseWorkspaceBackup(JSON.stringify(backup));
    await restoreWorkspaceBackup(target, targetStore, parsed, "merge");

    await expect(target.assetHeads.get(assetId)).resolves.toEqual(head);
    const restoredVersion = await target.assetVersions.get(versionId);
    expect(restoredVersion?.contentRefs).toHaveLength(1);
    await expect(
      targetStore.get(restoredVersion!.contentRefs[0].objectKey),
    ).resolves.toEqual(bytes);
    await expect(
      target.studioRecords.get(["preset", "preset-1"]),
    ).resolves.toMatchObject({
      record: { name: "Recovered preset" },
    });
    await expect(
      target.studioMetadata.get("studio-snapshot"),
    ).resolves.toMatchObject({
      value: { schemaVersion: 1 },
    });
  });

  it("imports schema version 2 backups with empty Studio repository data", () => {
    const legacy = {
      format: "ai-image-command-center-backup",
      schemaVersion: 2,
      createdAt: "2026-07-28T00:00:00.000Z",
      assetHeads: [],
      assetVersions: [],
      assetEdges: [],
      assetEvents: [],
      generationRuns: [],
      workspaceRecords: [],
      binaries: [],
    };
    expect(parseWorkspaceBackup(JSON.stringify(legacy))).toMatchObject({
      schemaVersion: 3,
      studioRecords: [],
      studioMetadata: [],
    });
  });

  it("rejects unversioned or foreign JSON files", () => {
    expect(() => parseWorkspaceBackup('{"format":"other"}')).toThrow(
      /supported/i,
    );
  });

  it("cancels a merge instead of overwriting conflicting local history", async () => {
    const sourceStore = new IndexedDbObjectStore(source);
    const targetStore = new IndexedDbObjectStore(target);
    const assetId = "conflicting-image" as AssetId;
    const versionId = "conflicting-version" as AssetVersionId;
    const sourceHead: AssetHead<"image"> = {
      id: assetId,
      kind: "image",
      currentVersionId: versionId,
      projectIds: [],
      title: "Backup image",
      tags: [],
      createdAt: "2026-07-28T00:00:00.000Z",
      updatedAt: "2026-07-28T00:00:00.000Z",
      archivedAt: null,
    };
    const localHead: AssetHead<"image"> = {
      ...sourceHead,
      title: "Keep this local image",
    };
    await source.assetHeads.put(sourceHead);
    await target.assetHeads.put(localHead);

    const backup = await createWorkspaceBackup(source, sourceStore);
    await expect(
      restoreWorkspaceBackup(target, targetStore, backup, "merge"),
    ).rejects.toThrow(/cancelled without overwriting/i);
    await expect(target.assetHeads.get(assetId)).resolves.toEqual(localHead);
  });
});
