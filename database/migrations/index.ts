import type {
  StudioDatabaseSnapshot,
  StudioRecord,
} from "../schema/records";
import { STUDIO_DATABASE_SCHEMA_VERSION } from "../schema/records";
import { validateStudioSnapshot } from "../validation/records";

interface LegacySnapshotV0 {
  schemaVersion: 0;
  createdAt: string;
  records: StudioRecord[];
}

type Migration = (snapshot: unknown) => unknown;

const migrations = new Map<number, Migration>([
  [
    0,
    (value) => {
      const legacy = value as LegacySnapshotV0;
      return {
        schemaVersion: 1,
        createdAt: legacy.createdAt,
        records: legacy.records ?? [],
      };
    },
  ],
]);

export function migrateStudioSnapshot(
  value: unknown,
): StudioDatabaseSnapshot {
  if (!value || typeof value !== "object" || !("schemaVersion" in value)) {
    throw new Error("Studio database schemaVersion is missing");
  }
  let current: unknown = structuredClone(value);
  let version = Number(
    (current as { schemaVersion: unknown }).schemaVersion,
  );
  if (!Number.isInteger(version) || version < 0) {
    throw new Error("Studio database schemaVersion is invalid");
  }
  while (version < STUDIO_DATABASE_SCHEMA_VERSION) {
    const migrate = migrations.get(version);
    if (!migrate) {
      throw new Error(`No Studio database migration exists for version ${version}`);
    }
    current = migrate(current);
    version = Number(
      (current as { schemaVersion: unknown }).schemaVersion,
    );
  }
  if (version !== STUDIO_DATABASE_SCHEMA_VERSION) {
    throw new Error(`Unsupported Studio database schema version ${version}`);
  }
  return validateStudioSnapshot(current);
}
