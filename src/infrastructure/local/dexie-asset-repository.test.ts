import "fake-indexeddb/auto";

import type {
  ActorRef,
  AssetEdge,
  AssetEvent,
  AssetHead,
  AssetId,
  AssetVersion,
  AssetVersionId,
  CommandId,
} from "@/domain/assets/types";
import { LocalDatabase } from "./database";
import { DexieAssetRepository } from "./dexie-asset-repository";

const actor: ActorRef = { type: "user", id: "local-user" };
const assetId = "asset-prompt-1" as AssetId;
const version1Id = "version-prompt-1" as AssetVersionId;
const version2Id = "version-prompt-2" as AssetVersionId;

function promptHead(currentVersionId: AssetVersionId): AssetHead<"prompt"> {
  return {
    id: assetId,
    kind: "prompt",
    currentVersionId,
    projectIds: [],
    title: "Graphite studio",
    tags: ["studio"],
    createdAt: "2026-07-22T00:00:00.000Z",
    updatedAt: "2026-07-22T00:00:00.000Z",
    archivedAt: null,
  };
}

function promptVersion(
  id: AssetVersionId,
  revision: number,
  text: string,
): AssetVersion<"prompt"> {
  return {
    id,
    assetId,
    kind: "prompt",
    revision,
    payload: {
      orderedBlockVersionIds: [],
      exactComposedText: text,
      negativeText: null,
      language: "en",
      compositionMetadata: {},
    },
    contentRefs: [],
    parentVersionIds: revision === 1 ? [] : [version1Id],
    changeReason: revision === 1 ? "created" : "edited",
    actor,
    createdAt: `2026-07-22T00:0${revision}:00.000Z`,
  };
}

function event(
  id: string,
  versionId: AssetVersionId,
  commandId = `command-${id}` as CommandId,
): AssetEvent {
  return {
    id,
    assetId,
    type: "asset.version.created",
    commandId,
    actor,
    occurredAt: "2026-07-22T00:00:00.000Z",
    affectedVersionIds: [versionId],
    confirmationEvidence: null,
    inverseCommand: null,
    metadata: {},
  };
}

describe("DexieAssetRepository", () => {
  let database: LocalDatabase;
  let repository: DexieAssetRepository;

  beforeEach(() => {
    database = new LocalDatabase(`asset-repository-${crypto.randomUUID()}`);
    repository = new DexieAssetRepository(database);
  });

  afterEach(async () => {
    await database.delete();
  });

  it("keeps immutable prompt versions while moving the asset head", async () => {
    await repository.commitAssetMutation({
      head: promptHead(version1Id),
      version: promptVersion(version1Id, 1, "Graphite studio"),
      events: [event("event-1", version1Id)],
      edges: [],
    });
    await repository.commitAssetMutation({
      head: {
        ...promptHead(version2Id),
        updatedAt: "2026-07-22T00:02:00.000Z",
      },
      version: promptVersion(version2Id, 2, "Calm graphite studio"),
      events: [event("event-2", version2Id)],
      edges: [],
    });

    await expect(repository.getHead(assetId)).resolves.toMatchObject({
      currentVersionId: version2Id,
    });
    await expect(repository.listVersions(assetId)).resolves.toEqual([
      expect.objectContaining({ id: version1Id, revision: 1 }),
      expect.objectContaining({ id: version2Id, revision: 2 }),
    ]);

    await expect(
      repository.commitAssetMutation({
        head: promptHead(version1Id),
        version: promptVersion(version1Id, 1, "Overwritten text"),
        events: [event("event-overwrite", version1Id)],
        edges: [],
      }),
    ).rejects.toThrow();
    await expect(repository.getVersion(version1Id)).resolves.toMatchObject({
      payload: expect.objectContaining({ exactComposedText: "Graphite studio" }),
    });
  });

  it("stores version-aware edges and durable events", async () => {
    const edge: AssetEdge = {
      id: "edge-1",
      relation: "derivedFrom",
      fromAssetId: assetId,
      fromVersionId: version1Id,
      toAssetId: "asset-source" as AssetId,
      toVersionId: "version-source" as AssetVersionId,
      metadata: { reason: "manual edit" },
      createdAt: "2026-07-22T00:00:00.000Z",
    };
    const createdEvent = event("event-edge", version1Id);

    await repository.commitAssetMutation({
      head: promptHead(version1Id),
      version: promptVersion(version1Id, 1, "Graphite studio"),
      events: [createdEvent],
      edges: [edge],
    });

    await expect(repository.listEdges(assetId)).resolves.toEqual([edge]);
    await expect(repository.listEvents(assetId)).resolves.toEqual([createdEvent]);
  });

  it("rolls back the whole mutation when any record fails", async () => {
    const duplicateEvent = event("event-duplicate", version1Id);

    await expect(
      repository.commitAssetMutation({
        head: promptHead(version1Id),
        version: promptVersion(version1Id, 1, "Graphite studio"),
        events: [duplicateEvent, duplicateEvent],
        edges: [],
      }),
    ).rejects.toThrow();

    await expect(repository.getHead(assetId)).resolves.toBeNull();
    await expect(repository.getVersion(version1Id)).resolves.toBeNull();
    await expect(repository.listEvents(assetId)).resolves.toEqual([]);
  });
});
