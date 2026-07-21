import type {
  AssetEdge,
  AssetEvent,
  AssetHead,
  AssetId,
  AssetKind,
  AssetVersion,
  AssetVersionId,
} from "@/domain/assets/types";

export type AssetMutation = {
  [K in AssetKind]: {
    head: AssetHead<K>;
    version: AssetVersion<K>;
    edges: AssetEdge[];
    events: AssetEvent[];
  };
}[AssetKind];

export interface AssetRepository {
  commitAssetMutation(mutation: AssetMutation): Promise<void>;
  getHead(id: AssetId): Promise<AssetHead | null>;
  getVersion(id: AssetVersionId): Promise<AssetVersion | null>;
  listVersions(assetId: AssetId): Promise<AssetVersion[]>;
  listEdges(assetId: AssetId): Promise<AssetEdge[]>;
  listEvents(assetId: AssetId): Promise<AssetEvent[]>;
}
