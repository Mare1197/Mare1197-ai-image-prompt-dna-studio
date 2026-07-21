import type {
  AssetEdge,
  AssetEvent,
  AssetHead,
  AssetId,
  AssetVersion,
  AssetVersionId,
} from "@/domain/assets/types";
import type {
  AssetMutation,
  AssetRepository,
} from "@/application/ports/asset-repository";
import type { LocalDatabase } from "./database";

export class DexieAssetRepository implements AssetRepository {
  constructor(private readonly database: LocalDatabase) {}

  async commitAssetMutation(mutation: AssetMutation): Promise<void> {
    await this.database.transaction(
      "rw",
      [
        this.database.assetHeads,
        this.database.assetVersions,
        this.database.assetEdges,
        this.database.assetEvents,
      ],
      async () => {
        validateMutationRecords(mutation);

        const existingHead = await this.database.assetHeads.get(
          mutation.head.id,
        );

        if (existingHead) {
          if (existingHead.kind !== mutation.head.kind) {
            throw new Error("Existing asset head kind cannot change");
          }
          if (existingHead.createdAt !== mutation.head.createdAt) {
            throw new Error("Existing asset head createdAt cannot change");
          }
          if (mutation.head.updatedAt < existingHead.updatedAt) {
            throw new Error("Stale asset head write rejected");
          }

          const currentVersion = await this.database.assetVersions.get(
            existingHead.currentVersionId,
          );
          if (!currentVersion) {
            throw new Error("Current asset version is missing");
          }
          if (mutation.version.revision !== currentVersion.revision + 1) {
            throw new Error("Asset revision must progress exactly by one");
          }
          if (
            !mutation.version.parentVersionIds.includes(
              existingHead.currentVersionId,
            )
          ) {
            throw new Error("New version parent must include the current head");
          }
        } else {
          if (mutation.version.revision !== 1) {
            throw new Error("First asset revision must be revision 1");
          }
          if (mutation.version.parentVersionIds.length !== 0) {
            throw new Error("First asset revision cannot have a parent");
          }
        }

        await validateLineageReferences(this.database, mutation);

        await this.database.assetVersions.add(mutation.version);

        if (mutation.edges.length > 0) {
          await this.database.assetEdges.bulkAdd(mutation.edges);
        }

        if (mutation.events.length > 0) {
          await this.database.assetEvents.bulkAdd(mutation.events);
        }

        await this.database.assetHeads.put(mutation.head);
      },
    );
  }

  async getHead(id: AssetId): Promise<AssetHead | null> {
    return (await this.database.assetHeads.get(id)) ?? null;
  }

  async getVersion(id: AssetVersionId): Promise<AssetVersion | null> {
    return (await this.database.assetVersions.get(id)) ?? null;
  }

  async listVersions(assetId: AssetId): Promise<AssetVersion[]> {
    return this.database.assetVersions
      .where("assetId")
      .equals(assetId)
      .sortBy("revision");
  }

  async listEdges(assetId: AssetId): Promise<AssetEdge[]> {
    const [outgoing, incoming] = await Promise.all([
      this.database.assetEdges.where("fromAssetId").equals(assetId).toArray(),
      this.database.assetEdges.where("toAssetId").equals(assetId).toArray(),
    ]);

    return Array.from(
      new Map([...outgoing, ...incoming].map((edge) => [edge.id, edge])).values(),
    );
  }

  async listEvents(assetId: AssetId): Promise<AssetEvent[]> {
    return this.database.assetEvents
      .where("assetId")
      .equals(assetId)
      .sortBy("occurredAt");
  }
}

async function validateLineageReferences(
  database: LocalDatabase,
  mutation: AssetMutation,
): Promise<void> {
  for (const parentVersionId of mutation.version.parentVersionIds) {
    if (parentVersionId === mutation.version.id) {
      throw new Error("Parent version cannot be the new version itself");
    }

    const parentVersion = await database.assetVersions.get(parentVersionId);
    if (!parentVersion) {
      throw new Error("Parent version does not exist");
    }
    if (parentVersion.assetId !== mutation.head.id) {
      throw new Error("Parent version belongs to a different asset");
    }
  }

  for (const edge of mutation.edges) {
    await validateEdgeEndpoint(
      database,
      mutation,
      edge.fromVersionId,
      edge.fromAssetId,
    );
    await validateEdgeEndpoint(
      database,
      mutation,
      edge.toVersionId,
      edge.toAssetId,
    );
  }
}

async function validateEdgeEndpoint(
  database: LocalDatabase,
  mutation: AssetMutation,
  versionId: AssetVersionId | null,
  expectedAssetId: AssetId,
): Promise<void> {
  if (versionId === null) {
    return;
  }

  const version =
    versionId === mutation.version.id
      ? mutation.version
      : await database.assetVersions.get(versionId);

  if (!version) {
    throw new Error("Edge version does not exist");
  }
  if (version.assetId !== expectedAssetId) {
    throw new Error("Edge version ownership does not match its asset endpoint");
  }
}

function validateMutationRecords(mutation: AssetMutation): void {
  if (
    mutation.head.id !== mutation.version.assetId ||
    mutation.head.kind !== mutation.version.kind ||
    mutation.head.currentVersionId !== mutation.version.id
  ) {
    throw new Error("Asset head must point to the committed version");
  }

  if (
    mutation.events.length === 0 ||
    mutation.events.some(
      (event) =>
        event.assetId !== mutation.head.id ||
        !event.affectedVersionIds.includes(mutation.version.id),
    )
  ) {
    throw new Error("Asset mutation requires a related version event");
  }

  if (
    mutation.edges.some(
      (edge) =>
        edge.fromAssetId !== mutation.head.id &&
        edge.toAssetId !== mutation.head.id,
    )
  ) {
    throw new Error("Asset mutation edge must touch the mutated asset");
  }
}
