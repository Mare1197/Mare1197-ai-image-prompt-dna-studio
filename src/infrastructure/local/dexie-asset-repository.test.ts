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
const version3Id = "version-prompt-3" as AssetVersionId;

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
  parentVersionIds = revision === 1 ? [] : [version1Id],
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
    parentVersionIds,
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
    const sourceAssetId = "asset-source" as AssetId;
    const sourceVersionId = "version-source" as AssetVersionId;
    await database.assetVersions.add({
      ...promptVersion(sourceVersionId, 1, "Source"),
      assetId: sourceAssetId,
    });
    const edge: AssetEdge = {
      id: "edge-1",
      relation: "derivedFrom",
      fromAssetId: assetId,
      fromVersionId: version1Id,
      toAssetId: sourceAssetId,
      toVersionId: sourceVersionId,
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

  it("requires at least one event belonging to the asset and new version", async () => {
    const missingEventMutation = {
      head: promptHead(version1Id),
      version: promptVersion(version1Id, 1, "Graphite studio"),
      events: [],
      edges: [],
    };

    await expect(
      repository.commitAssetMutation(missingEventMutation),
    ).rejects.toThrow(/event/i);
    await expect(repository.getHead(assetId)).resolves.toBeNull();

    await expect(
      repository.commitAssetMutation({
        ...missingEventMutation,
        events: [
          {
            ...event("event-unrelated", version1Id),
            assetId: "asset-other" as AssetId,
            affectedVersionIds: ["version-other" as AssetVersionId],
          },
        ],
      }),
    ).rejects.toThrow(/event/i);
    await expect(repository.getVersion(version1Id)).resolves.toBeNull();
  });

  it("rejects edges unrelated to the mutated asset", async () => {
    await expect(
      repository.commitAssetMutation({
        head: promptHead(version1Id),
        version: promptVersion(version1Id, 1, "Graphite studio"),
        events: [event("event-1", version1Id)],
        edges: [
          {
            id: "edge-unrelated",
            relation: "derivedFrom",
            fromAssetId: "asset-other-1" as AssetId,
            fromVersionId: null,
            toAssetId: "asset-other-2" as AssetId,
            toVersionId: null,
            metadata: {},
            createdAt: "2026-07-22T00:00:00.000Z",
          },
        ],
      }),
    ).rejects.toThrow(/edge/i);

    await expect(repository.getHead(assetId)).resolves.toBeNull();
  });

  it("enforces first-revision and parent rules", async () => {
    await expect(
      repository.commitAssetMutation({
        head: promptHead(version2Id),
        version: promptVersion(version2Id, 2, "Invalid first revision", []),
        events: [event("event-invalid-first", version2Id)],
        edges: [],
      }),
    ).rejects.toThrow(/revision/i);

    await repository.commitAssetMutation({
      head: promptHead(version1Id),
      version: promptVersion(version1Id, 1, "Graphite studio"),
      events: [event("event-1", version1Id)],
      edges: [],
    });

    await expect(
      repository.commitAssetMutation({
        head: { ...promptHead(version2Id), updatedAt: "2026-07-22T00:02:00.000Z" },
        version: promptVersion(version2Id, 2, "Missing parent", []),
        events: [event("event-missing-parent", version2Id)],
        edges: [],
      }),
    ).rejects.toThrow(/parent/i);
    await expect(repository.getVersion(version2Id)).resolves.toBeNull();
  });

  it("rejects duplicate revisions at the schema and repository boundary", async () => {
    await repository.commitAssetMutation({
      head: promptHead(version1Id),
      version: promptVersion(version1Id, 1, "Graphite studio"),
      events: [event("event-1", version1Id)],
      edges: [],
    });

    await expect(
      database.assetVersions.add(
        promptVersion(version2Id, 1, "Duplicate revision", []),
      ),
    ).rejects.toThrow();
    await expect(
      repository.commitAssetMutation({
        head: { ...promptHead(version2Id), updatedAt: "2026-07-22T00:02:00.000Z" },
        version: promptVersion(version2Id, 1, "Duplicate revision", []),
        events: [event("event-duplicate-revision", version2Id)],
        edges: [],
      }),
    ).rejects.toThrow(/revision/i);
    await expect(repository.getHead(assetId)).resolves.toMatchObject({
      currentVersionId: version1Id,
    });
  });

  it("rejects stale head writers without partial records", async () => {
    await repository.commitAssetMutation({
      head: promptHead(version1Id),
      version: promptVersion(version1Id, 1, "Graphite studio"),
      events: [event("event-1", version1Id)],
      edges: [],
    });
    await repository.commitAssetMutation({
      head: { ...promptHead(version2Id), updatedAt: "2026-07-22T00:02:00.000Z" },
      version: promptVersion(version2Id, 2, "Current text"),
      events: [event("event-2", version2Id)],
      edges: [],
    });

    await expect(
      repository.commitAssetMutation({
        head: { ...promptHead(version3Id), updatedAt: "2026-07-22T00:01:30.000Z" },
        version: promptVersion(version3Id, 3, "Stale write", [version2Id]),
        events: [event("event-stale", version3Id)],
        edges: [],
      }),
    ).rejects.toThrow(/stale/i);

    await expect(repository.getHead(assetId)).resolves.toMatchObject({
      currentVersionId: version2Id,
    });
    await expect(repository.getVersion(version3Id)).resolves.toBeNull();
    await expect(repository.listEvents(assetId)).resolves.toHaveLength(2);
  });

  it("keeps existing head kind and creation time stable", async () => {
    await repository.commitAssetMutation({
      head: promptHead(version1Id),
      version: promptVersion(version1Id, 1, "Graphite studio"),
      events: [event("event-1", version1Id)],
      edges: [],
    });

    await expect(
      repository.commitAssetMutation({
        head: {
          ...promptHead(version2Id),
          createdAt: "2026-07-22T00:01:00.000Z",
          updatedAt: "2026-07-22T00:02:00.000Z",
        },
        version: promptVersion(version2Id, 2, "Changed creation time"),
        events: [event("event-created-at", version2Id)],
        edges: [],
      }),
    ).rejects.toThrow(/createdAt/i);
    await expect(repository.getVersion(version2Id)).resolves.toBeNull();
  });

  it("rejects dangling, foreign, and self parent versions atomically", async () => {
    await repository.commitAssetMutation({
      head: promptHead(version1Id),
      version: promptVersion(version1Id, 1, "Graphite studio"),
      events: [event("event-1", version1Id)],
      edges: [],
    });

    const foreignAssetId = "asset-foreign" as AssetId;
    const foreignVersionId = "version-foreign" as AssetVersionId;
    await database.assetVersions.add({
      ...promptVersion(foreignVersionId, 1, "Foreign"),
      assetId: foreignAssetId,
    });

    for (const extraParentId of [
      "version-dangling" as AssetVersionId,
      foreignVersionId,
      version2Id,
    ]) {
      await expect(
        repository.commitAssetMutation({
          head: {
            ...promptHead(version2Id),
            updatedAt: "2026-07-22T00:02:00.000Z",
          },
          version: promptVersion(version2Id, 2, "Invalid lineage", [
            version1Id,
            extraParentId,
          ]),
          events: [event(`event-parent-${extraParentId}`, version2Id)],
          edges: [],
        }),
      ).rejects.toThrow(/parent/i);
    }

    await expect(repository.getHead(assetId)).resolves.toMatchObject({
      currentVersionId: version1Id,
    });
    await expect(repository.getVersion(version2Id)).resolves.toBeNull();
    await expect(repository.listEvents(assetId)).resolves.toHaveLength(1);
  });

  it("rejects dangling edge versions and rolls back the mutation", async () => {
    await expect(
      repository.commitAssetMutation({
        head: promptHead(version1Id),
        version: promptVersion(version1Id, 1, "Graphite studio"),
        events: [event("event-edge-dangling", version1Id)],
        edges: [
          {
            id: "edge-dangling",
            relation: "derivedFrom",
            fromAssetId: assetId,
            fromVersionId: version1Id,
            toAssetId: "asset-source" as AssetId,
            toVersionId: "version-dangling" as AssetVersionId,
            metadata: {},
            createdAt: "2026-07-22T00:00:00.000Z",
          },
        ],
      }),
    ).rejects.toThrow(/edge version/i);

    await expect(repository.getHead(assetId)).resolves.toBeNull();
    await expect(repository.getVersion(version1Id)).resolves.toBeNull();
    await expect(repository.listEvents(assetId)).resolves.toEqual([]);
  });

  it("rejects edge version and asset ownership mismatches atomically", async () => {
    const actualOwnerId = "asset-actual-owner" as AssetId;
    const claimedOwnerId = "asset-claimed-owner" as AssetId;
    const targetVersionId = "version-target" as AssetVersionId;
    await database.assetVersions.add({
      ...promptVersion(targetVersionId, 1, "Target"),
      assetId: actualOwnerId,
    });

    await expect(
      repository.commitAssetMutation({
        head: promptHead(version1Id),
        version: promptVersion(version1Id, 1, "Graphite studio"),
        events: [event("event-edge-owner", version1Id)],
        edges: [
          {
            id: "edge-owner-mismatch",
            relation: "derivedFrom",
            fromAssetId: assetId,
            fromVersionId: version1Id,
            toAssetId: claimedOwnerId,
            toVersionId: targetVersionId,
            metadata: {},
            createdAt: "2026-07-22T00:00:00.000Z",
          },
        ],
      }),
    ).rejects.toThrow(/ownership/i);

    await expect(repository.getHead(assetId)).resolves.toBeNull();
    await expect(repository.getVersion(version1Id)).resolves.toBeNull();
    await expect(repository.listEvents(assetId)).resolves.toEqual([]);
  });
});
