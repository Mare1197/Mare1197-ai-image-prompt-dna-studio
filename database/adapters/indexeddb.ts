import type { LocalDatabase } from "../../src/infrastructure/local/database";
import {
  STUDIO_DATABASE_SCHEMA_VERSION,
  type StoredStudioRecord,
  type StudioDatabaseSnapshot,
} from "../schema/records";
import { InMemoryStudioStorage } from "./memory";

const METADATA_KEY = "studio-snapshot";

export class IndexedDbStudioStorage extends InMemoryStudioStorage {
  private constructor(
    database: LocalDatabase,
    initialSnapshot: StudioDatabaseSnapshot,
    beforeCommit: (snapshot: StudioDatabaseSnapshot) => Promise<void>,
  ) {
    super({
      initialSnapshot,
      capabilities: {
        durable: true,
        transactional: true,
        structuredQueries: true,
        maxMetadataBytes: null,
      },
      beforeCommit,
    });
    void database;
  }

  static async open(database: LocalDatabase): Promise<IndexedDbStudioStorage> {
    const rows = await database.studioRecords.toArray();
    const metadata = await database.studioMetadata.get(METADATA_KEY);
    const initialSnapshot: StudioDatabaseSnapshot = {
      schemaVersion:
        metadata &&
        typeof metadata.value === "object" &&
        metadata.value &&
        "schemaVersion" in metadata.value
          ? Number(metadata.value.schemaVersion)
          : STUDIO_DATABASE_SCHEMA_VERSION,
      createdAt:
        metadata &&
        typeof metadata.value === "object" &&
        metadata.value &&
        "createdAt" in metadata.value &&
        typeof metadata.value.createdAt === "string"
          ? metadata.value.createdAt
          : new Date().toISOString(),
      records: rows.map((row) => row.record),
    };
    let expectedFingerprint = fingerprint(rows, metadata?.value);

    const beforeCommit = async (snapshot: StudioDatabaseSnapshot) => {
      await database.transaction(
        "rw",
        [database.studioRecords, database.studioMetadata],
        async () => {
          const currentRows = await database.studioRecords.toArray();
          const currentMetadata =
            await database.studioMetadata.get(METADATA_KEY);
          if (
            fingerprint(currentRows, currentMetadata?.value) !==
            expectedFingerprint
          ) {
            throw new Error("Stale IndexedDB Studio writer rejected");
          }
          const nextRows: StoredStudioRecord[] = snapshot.records.map(
            (record) => ({
              kind: record.kind,
              id: record.id,
              updatedAt: record.updatedAt,
              record,
            }),
          );
          const metadataValue = {
            schemaVersion: snapshot.schemaVersion,
            createdAt: snapshot.createdAt,
          };
          await database.studioRecords.clear();
          if (nextRows.length > 0) {
            await database.studioRecords.bulkPut(nextRows);
          }
          await database.studioMetadata.put({
            key: METADATA_KEY,
            value: metadataValue,
            updatedAt: new Date().toISOString(),
          });
          expectedFingerprint = fingerprint(nextRows, metadataValue);
        },
      );
    };

    return new IndexedDbStudioStorage(
      database,
      initialSnapshot,
      beforeCommit,
    );
  }
}

function fingerprint(rows: StoredStudioRecord[], metadata: unknown): string {
  return JSON.stringify({
    metadata,
    records: rows
      .map((row) => [
        row.kind,
        row.id,
        row.record.revision,
        row.updatedAt,
      ])
      .sort(([leftKind, leftId], [rightKind, rightId]) =>
        `${leftKind}/${leftId}`.localeCompare(`${rightKind}/${rightId}`),
      ),
  });
}
