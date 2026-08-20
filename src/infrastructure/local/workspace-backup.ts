import type { ObjectStore } from "@/application/ports/object-store";
import type {
  AssetEdge,
  AssetEvent,
  AssetHead,
  AssetVersion,
} from "@/domain/assets/types";
import type { GenerationRun } from "@/domain/generations/types";
import type {
  LocalDatabase,
  WorkspaceRecord,
} from "./database";
import type { StoredStudioRecord } from "../../../database/schema/records";
import {
  announceWorkspaceChange,
  withWorkspaceWriteLock,
} from "./cross-tab-lock";

const BACKUP_FORMAT = "ai-image-command-center-backup";
const BACKUP_SCHEMA_VERSION = 3;

interface BackupBinary {
  objectKey: string;
  mimeType: string;
  bytesBase64: string;
}

export interface WorkspaceBackup {
  format: typeof BACKUP_FORMAT;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  createdAt: string;
  assetHeads: AssetHead[];
  assetVersions: AssetVersion[];
  assetEdges: AssetEdge[];
  assetEvents: AssetEvent[];
  generationRuns: GenerationRun[];
  workspaceRecords: WorkspaceRecord[];
  studioRecords: StoredStudioRecord[];
  studioMetadata: WorkspaceRecord[];
  binaries: BackupBinary[];
}

export async function createWorkspaceBackup(
  database: LocalDatabase,
  objectStore: ObjectStore,
): Promise<WorkspaceBackup> {
  const [
    assetHeads,
    assetVersions,
    assetEdges,
    assetEvents,
    generationRuns,
    workspaceRecords,
    studioRecords,
    studioMetadata,
  ] = await Promise.all([
    database.assetHeads.toArray(),
    database.assetVersions.toArray(),
    database.assetEdges.toArray(),
    database.assetEvents.toArray(),
    database.generationRuns.toArray(),
    database.workspaceRecords.toArray(),
    database.studioRecords.toArray(),
    database.studioMetadata.toArray(),
  ]);

  const refs = new Map<string, string>();
  for (const version of assetVersions) {
    for (const contentRef of version.contentRefs) {
      refs.set(contentRef.objectKey, contentRef.mimeType);
    }
  }

  const binaries: BackupBinary[] = [];
  for (const [objectKey, mimeType] of refs) {
    const bytes = await objectStore.get(objectKey);
    if (!bytes) continue;
    binaries.push({
      objectKey,
      mimeType,
      bytesBase64: bytesToBase64(bytes),
    });
  }

  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    assetHeads,
    assetVersions,
    assetEdges,
    assetEvents,
    generationRuns,
    workspaceRecords,
    studioRecords,
    studioMetadata,
    binaries,
  };
}

export function parseWorkspaceBackup(value: string): WorkspaceBackup {
  const parsed = JSON.parse(value) as Omit<
    Partial<WorkspaceBackup>,
    "schemaVersion"
  > & {
    schemaVersion?: number;
  };
  if (
    parsed.format !== BACKUP_FORMAT ||
    (parsed.schemaVersion !== 2 &&
      parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) ||
    !Array.isArray(parsed.assetHeads) ||
    !Array.isArray(parsed.assetVersions) ||
    !Array.isArray(parsed.assetEdges) ||
    !Array.isArray(parsed.assetEvents) ||
    !Array.isArray(parsed.generationRuns) ||
    !Array.isArray(parsed.workspaceRecords) ||
    (parsed.schemaVersion === BACKUP_SCHEMA_VERSION &&
      (!Array.isArray(parsed.studioRecords) ||
        !Array.isArray(parsed.studioMetadata))) ||
    !Array.isArray(parsed.binaries)
  ) {
    throw new Error("This is not a supported Command Center backup");
  }
  return {
    ...(parsed as unknown as WorkspaceBackup),
    schemaVersion: BACKUP_SCHEMA_VERSION,
    studioRecords: parsed.studioRecords ?? [],
    studioMetadata: parsed.studioMetadata ?? [],
  };
}

export async function restoreWorkspaceBackup(
  database: LocalDatabase,
  objectStore: ObjectStore,
  backup: WorkspaceBackup,
  mode: "merge" | "replace",
): Promise<void> {
  await withWorkspaceWriteLock(async () => {
    const keyMap = new Map<string, string>();
    for (const binary of backup.binaries) {
      const extension = extensionForMimeType(binary.mimeType);
      const stored = await objectStore.put({
        bytes: base64ToBytes(binary.bytesBase64),
        extension,
        mimeType: binary.mimeType,
      });
      keyMap.set(binary.objectKey, stored.objectKey);
    }

    const versions = backup.assetVersions.map((version) =>
      remapObjectKeys(version, keyMap),
    );
    let workspaceRecords = backup.workspaceRecords;
    let studioMetadata = backup.studioMetadata;

    await database.transaction(
      "rw",
      [
        database.assetHeads,
        database.assetVersions,
        database.assetEdges,
        database.assetEvents,
        database.generationRuns,
        database.workspaceRecords,
        database.studioRecords,
        database.studioMetadata,
      ],
      async () => {
        if (mode === "replace") {
          await Promise.all([
            database.assetHeads.clear(),
            database.assetVersions.clear(),
            database.assetEdges.clear(),
            database.assetEvents.clear(),
            database.generationRuns.clear(),
            database.workspaceRecords.clear(),
            database.studioRecords.clear(),
            database.studioMetadata.clear(),
          ]);
        } else {
          const conflicts = (
            await Promise.all([
              database.assetHeads.bulkGet(
                backup.assetHeads.map((asset) => asset.id),
              ),
              database.assetVersions.bulkGet(
                backup.assetVersions.map((version) => version.id),
              ),
              database.assetEdges.bulkGet(
                backup.assetEdges.map((edge) => edge.id),
              ),
              database.assetEvents.bulkGet(
                backup.assetEvents.map((event) => event.id),
              ),
              database.generationRuns.bulkGet(
                backup.generationRuns.map((run) => run.id),
              ),
              database.studioRecords.bulkGet(
                backup.studioRecords.map((record) => [
                  record.kind,
                  record.id,
                ]),
              ),
            ])
          ).flat();
          if (conflicts.some(Boolean)) {
            throw new Error(
              "Backup conflicts with existing local asset history; import was cancelled without overwriting data",
            );
          }

          const existingWorkspaceRecords =
            await database.workspaceRecords.bulkGet(
              backup.workspaceRecords.map((record) => record.key),
            );
          const existingWorkspaceKeys = new Set(
            existingWorkspaceRecords
              .filter((record) => record !== undefined)
              .map((record) => record.key),
          );
          workspaceRecords = backup.workspaceRecords.filter(
            (record) => !existingWorkspaceKeys.has(record.key),
          );
          const existingStudioMetadata =
            await database.studioMetadata.bulkGet(
              backup.studioMetadata.map((record) => record.key),
            );
          const existingStudioMetadataKeys = new Set(
            existingStudioMetadata
              .filter((record) => record !== undefined)
              .map((record) => record.key),
          );
          studioMetadata = backup.studioMetadata.filter(
            (record) => !existingStudioMetadataKeys.has(record.key),
          );
        }
        await database.assetHeads.bulkPut(backup.assetHeads);
        await database.assetVersions.bulkPut(versions);
        await database.assetEdges.bulkPut(backup.assetEdges);
        await database.assetEvents.bulkPut(backup.assetEvents);
        await database.generationRuns.bulkPut(backup.generationRuns);
        await database.workspaceRecords.bulkPut(workspaceRecords);
        await database.studioRecords.bulkPut(backup.studioRecords);
        await database.studioMetadata.bulkPut(studioMetadata);
      },
    );
  });
  announceWorkspaceChange("backup-restored");
}

function remapObjectKeys<T>(value: T, keyMap: Map<string, string>): T {
  if (Array.isArray(value)) {
    return value.map((item) => remapObjectKeys(item, keyMap)) as T;
  }
  if (!value || typeof value !== "object") return value;

  const entries = Object.entries(value).map(([key, child]) => {
    if (key === "objectKey" && typeof child === "string") {
      return [key, keyMap.get(child) ?? child];
    }
    return [key, remapObjectKeys(child, keyMap)];
  });
  return Object.fromEntries(entries) as T;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function extensionForMimeType(mimeType: string): string {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/png") return "png";
  return "bin";
}
