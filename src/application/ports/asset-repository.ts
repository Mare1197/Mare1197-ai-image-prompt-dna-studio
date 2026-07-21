import type {
  AssetEdge,
  AssetEvent,
  AssetHead,
  AssetId,
  AssetVersion,
  AssetVersionId,
} from "@/domain/assets/types";

export interface AssetMutation {
  head: AssetHead;
  version: AssetVersion;
  edges: AssetEdge[];
  events: AssetEvent[];
}

export interface AssetRepository {
  commitAssetMutation(mutation: AssetMutation): Promise<void>;
  getHead(id: AssetId): Promise<AssetHead | null>;
  getVersion(id: AssetVersionId): Promise<AssetVersion | null>;
  listVersions(assetId: AssetId): Promise<AssetVersion[]>;
  listEdges(assetId: AssetId): Promise<AssetEdge[]>;
  listEvents(assetId: AssetId): Promise<AssetEvent[]>;
}
