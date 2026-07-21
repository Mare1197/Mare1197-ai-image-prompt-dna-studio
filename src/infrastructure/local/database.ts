import Dexie, { type Table } from "dexie";

import type {
  AssetEdge,
  AssetEvent,
  AssetHead,
  AssetId,
  AssetVersion,
  AssetVersionId,
} from "@/domain/assets/types";

export class LocalDatabase extends Dexie {
  assetHeads!: Table<AssetHead, AssetId>;
  assetVersions!: Table<AssetVersion, AssetVersionId>;
  assetEdges!: Table<AssetEdge, string>;
  assetEvents!: Table<AssetEvent, string>;

  constructor(name = "ai-image-command-center") {
    super(name);

    this.version(1).stores({
      assetHeads: "&id, kind, currentVersionId, *projectIds, updatedAt, archivedAt",
      assetVersions:
        "&id, assetId, &[assetId+revision], kind, createdAt, *parentVersionIds",
      assetEdges:
        "&id, fromAssetId, toAssetId, relation, fromVersionId, toVersionId, createdAt",
      assetEvents:
        "&id, assetId, commandId, type, occurredAt, *affectedVersionIds",
    });
  }
}
