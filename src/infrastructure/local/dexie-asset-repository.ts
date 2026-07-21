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
    if (
      mutation.head.id !== mutation.version.assetId ||
      mutation.head.kind !== mutation.version.kind ||
      mutation.head.currentVersionId !== mutation.version.id
    ) {
      throw new Error("Asset head must point to the committed version");
    }

    await this.database.transaction(
      "rw",
      [
        this.database.assetHeads,
        this.database.assetVersions,
        this.database.assetEdges,
        this.database.assetEvents,
      ],
      async () => {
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
