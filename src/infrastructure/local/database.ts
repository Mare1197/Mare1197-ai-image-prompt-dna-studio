import Dexie, { type Table } from "dexie";

import type {
  AssetEdge,
  AssetEvent,
  AssetHead,
  AssetId,
  AssetVersion,
  AssetVersionId,
} from "@/domain/assets/types";
import type { GenerationRun } from "@/domain/generations/types";
import type {
  StoredStudioRecord,
  StudioRecordKind,
} from "../../../database/schema/records";

export interface LocalObjectRecord {
  objectKey: string;
  sha256: string;
  mimeType: string;
  byteLength: number;
  bytes: Uint8Array;
  createdAt: string;
}

export interface WorkspaceRecord {
  key: string;
  value: unknown;
  updatedAt: string;
}

export class LocalDatabase extends Dexie {
  assetHeads!: Table<AssetHead, AssetId>;
  assetVersions!: Table<AssetVersion, AssetVersionId>;
  assetEdges!: Table<AssetEdge, string>;
  assetEvents!: Table<AssetEvent, string>;
  objectBlobs!: Table<LocalObjectRecord, string>;
  generationRuns!: Table<GenerationRun, string>;
  workspaceRecords!: Table<WorkspaceRecord, string>;
  studioRecords!: Table<StoredStudioRecord, [StudioRecordKind, string]>;
  studioMetadata!: Table<WorkspaceRecord, string>;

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

    this.version(2).stores({
      assetHeads: "&id, kind, currentVersionId, *projectIds, updatedAt, archivedAt",
      assetVersions:
        "&id, assetId, &[assetId+revision], kind, createdAt, *parentVersionIds",
      assetEdges:
        "&id, fromAssetId, toAssetId, relation, fromVersionId, toVersionId, createdAt",
      assetEvents:
        "&id, assetId, commandId, type, occurredAt, *affectedVersionIds",
      objectBlobs: "&objectKey, sha256, mimeType, createdAt",
      generationRuns:
        "&id, providerEndpointId, promptAssetVersionId, status, startedAt, completedAt",
      workspaceRecords: "&key, updatedAt",
    });

    this.version(3).stores({
      assetHeads: "&id, kind, currentVersionId, *projectIds, updatedAt, archivedAt",
      assetVersions:
        "&id, assetId, &[assetId+revision], kind, createdAt, *parentVersionIds",
      assetEdges:
        "&id, fromAssetId, toAssetId, relation, fromVersionId, toVersionId, createdAt",
      assetEvents:
        "&id, assetId, commandId, type, occurredAt, *affectedVersionIds",
      objectBlobs: "&objectKey, sha256, mimeType, createdAt",
      generationRuns:
        "&id, providerEndpointId, promptAssetVersionId, status, startedAt, completedAt",
      workspaceRecords: "&key, updatedAt",
      studioRecords: "&[kind+id], kind, id, updatedAt",
      studioMetadata: "&key, updatedAt",
    });
  }
}
