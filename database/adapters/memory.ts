import type {
  ArchiveOptions,
  RepositoryQuery,
  SaveOptions,
  StudioRepository,
} from "../contracts/repository";
import type {
  StorageCapabilities,
  StudioStorage,
} from "../contracts/studio-storage";
import {
  STUDIO_DATABASE_SCHEMA_VERSION,
  STUDIO_RECORD_KINDS,
  type StudioDatabaseSnapshot,
  type StudioRecord,
  type StudioRecordKind,
  type StudioRecordMap,
} from "../schema/records";
import { migrateStudioSnapshot } from "../migrations";
import { validateStudioRecord } from "../validation/records";

type RecordState = Map<
  StudioRecordKind,
  Map<string, StudioRecord>
>;

interface MemoryStorageOptions {
  initialSnapshot?: StudioDatabaseSnapshot;
  capabilities?: Partial<StorageCapabilities>;
  beforeCommit?: (snapshot: StudioDatabaseSnapshot) => Promise<void> | void;
  deferIntegrity?: boolean;
}

const IMMUTABLE_KINDS = new Set<StudioRecordKind>([
  "prompt-version",
  "prompt-dna",
  "audit",
]);

export class InMemoryStudioStorage implements StudioStorage {
  readonly capabilities: StorageCapabilities;
  readonly projects = this.repository("project");
  readonly prompts = this.repository("prompt");
  readonly promptVersions = this.repository("prompt-version");
  readonly promptDna = this.repository("prompt-dna");
  readonly banks = this.repository("bank");
  readonly presets = this.repository("preset");
  readonly characters = this.repository("character");
  readonly creatures = this.repository("creature");
  readonly vehicles = this.repository("vehicle");
  readonly references = this.repository("reference");
  readonly results = this.repository("result");
  readonly workflows = this.repository("workflow");
  readonly settings = this.repository("settings");
  readonly audit = this.repository("audit");

  private state: RecordState;
  private createdAt: string;
  private readonly beforeCommit?: MemoryStorageOptions["beforeCommit"];
  private readonly deferIntegrity: boolean;

  constructor(options: MemoryStorageOptions = {}) {
    this.capabilities = {
      durable: false,
      transactional: true,
      structuredQueries: true,
      maxMetadataBytes: null,
      ...options.capabilities,
    };
    this.beforeCommit = options.beforeCommit;
    this.deferIntegrity = options.deferIntegrity ?? false;
    const initial = options.initialSnapshot
      ? migrateStudioSnapshot(options.initialSnapshot)
      : {
          schemaVersion: STUDIO_DATABASE_SCHEMA_VERSION,
          createdAt: new Date().toISOString(),
          records: [],
        };
    this.createdAt = initial.createdAt;
    this.state = stateFromRecords(initial.records);
    assertReferentialIntegrity(this.state);
  }

  async transaction<T>(
    work: (storage: StudioStorage) => Promise<T>,
  ): Promise<T> {
    const draft = new InMemoryStudioStorage({
      initialSnapshot: await this.snapshot(),
      capabilities: this.capabilities,
      deferIntegrity: true,
    });
    const result = await work(draft);
    assertReferentialIntegrity(draft.state);
    await this.commitCandidate(cloneState(draft.state), draft.createdAt);
    return result;
  }

  async snapshot(): Promise<StudioDatabaseSnapshot> {
    return snapshotFromState(this.state, this.createdAt);
  }

  async restore(
    value: StudioDatabaseSnapshot,
    mode: "merge" | "replace",
  ): Promise<void> {
    const snapshot = migrateStudioSnapshot(value);
    const candidate =
      mode === "replace" ? emptyState() : cloneState(this.state);
    for (const record of snapshot.records) {
      const collection = candidate.get(record.kind)!;
      if (mode === "merge" && collection.has(record.id)) {
        throw new Error(
          `Restore conflict for ${record.kind}/${record.id}; no records were changed`,
        );
      }
      collection.set(record.id, structuredClone(record));
    }
    assertReferentialIntegrity(candidate);
    await this.commitCandidate(
      candidate,
      mode === "replace" ? snapshot.createdAt : this.createdAt,
    );
  }

  protected async saveRecord<Kind extends StudioRecordKind>(
    kind: Kind,
    value: StudioRecordMap[Kind],
    options: SaveOptions = {},
  ): Promise<StudioRecordMap[Kind]> {
    const record = validateStudioRecord(value);
    if (record.kind !== kind) {
      throw new Error(`Repository ${kind} cannot store ${record.kind}`);
    }
    const candidate = cloneState(this.state);
    const collection = candidate.get(kind)!;
    const existing = collection.get(record.id);
    if (!existing) {
      if (
        options.expectedRevision !== undefined &&
        options.expectedRevision !== null
      ) {
        throw new Error("New record expectedRevision must be null or omitted");
      }
      if (record.revision !== 1) {
        throw new Error("New record revision must be 1");
      }
    } else {
      if (IMMUTABLE_KINDS.has(kind)) {
        throw new Error(`${kind} records are append-only`);
      }
      if (options.expectedRevision !== existing.revision) {
        throw new Error("Stale record write rejected");
      }
      if (record.revision !== existing.revision + 1) {
        throw new Error("Record revision must progress exactly by one");
      }
      if (record.createdAt !== existing.createdAt) {
        throw new Error("Record createdAt cannot change");
      }
      if (record.updatedAt < existing.updatedAt) {
        throw new Error("Record updatedAt cannot move backwards");
      }
    }
    collection.set(record.id, structuredClone(record));
    if (!this.deferIntegrity) assertReferentialIntegrity(candidate);
    await this.commitCandidate(candidate, this.createdAt);
    return structuredClone(record) as StudioRecordMap[Kind];
  }

  protected async archiveRecord<Kind extends StudioRecordKind>(
    kind: Kind,
    id: string,
    options: ArchiveOptions,
  ): Promise<StudioRecordMap[Kind]> {
    if (IMMUTABLE_KINDS.has(kind)) {
      throw new Error(`${kind} records are append-only and cannot be archived`);
    }
    const existing = this.state.get(kind)!.get(id);
    if (!existing) throw new Error(`${kind}/${id} does not exist`);
    if (existing.revision !== options.expectedRevision) {
      throw new Error("Stale record archive rejected");
    }
    const archived = {
      ...structuredClone(existing),
      revision: existing.revision + 1,
      updatedAt: options.now,
      archivedAt: options.now,
    } as StudioRecordMap[Kind];
    return this.saveRecord(kind, archived, {
      expectedRevision: options.expectedRevision,
    });
  }

  protected async getRecord<Kind extends StudioRecordKind>(
    kind: Kind,
    id: string,
  ): Promise<StudioRecordMap[Kind] | null> {
    const value = this.state.get(kind)!.get(id);
    return value
      ? (structuredClone(value) as StudioRecordMap[Kind])
      : null;
  }

  protected async listRecords<Kind extends StudioRecordKind>(
    kind: Kind,
    query: RepositoryQuery = {},
  ): Promise<StudioRecordMap[Kind][]> {
    const offset = Math.max(0, query.offset ?? 0);
    const limit = Math.max(0, query.limit ?? Number.MAX_SAFE_INTEGER);
    return Array.from(this.state.get(kind)!.values())
      .filter((record) => query.includeArchived || record.archivedAt === null)
      .sort(
        (left, right) =>
          right.updatedAt.localeCompare(left.updatedAt) ||
          left.id.localeCompare(right.id),
      )
      .slice(offset, offset + limit)
      .map((record) => structuredClone(record) as StudioRecordMap[Kind]);
  }

  private repository<Kind extends StudioRecordKind>(
    kind: Kind,
  ): StudioRepository<Kind> {
    return {
      get: (id) => this.getRecord(kind, id),
      list: (query) => this.listRecords(kind, query),
      save: (record, options) => this.saveRecord(kind, record, options),
      archive: (id, options) => this.archiveRecord(kind, id, options),
    };
  }

  private async commitCandidate(
    candidate: RecordState,
    createdAt: string,
  ): Promise<void> {
    const snapshot = snapshotFromState(candidate, createdAt);
    await this.beforeCommit?.(snapshot);
    this.state = candidate;
    this.createdAt = createdAt;
  }
}

function emptyState(): RecordState {
  return new Map(
    STUDIO_RECORD_KINDS.map((kind) => [
      kind,
      new Map<string, StudioRecord>(),
    ]),
  );
}

function stateFromRecords(records: StudioRecord[]): RecordState {
  const state = emptyState();
  for (const value of records) {
    const record = validateStudioRecord(value);
    const collection = state.get(record.kind)!;
    if (collection.has(record.id)) {
      throw new Error(`Duplicate ${record.kind}/${record.id}`);
    }
    collection.set(record.id, structuredClone(record));
  }
  return state;
}

function cloneState(state: RecordState): RecordState {
  return stateFromRecords(
    Array.from(state.values()).flatMap((records) =>
      Array.from(records.values()),
    ),
  );
}

function snapshotFromState(
  state: RecordState,
  createdAt: string,
): StudioDatabaseSnapshot {
  const records = STUDIO_RECORD_KINDS.flatMap((kind) =>
    Array.from(state.get(kind)!.values()).sort((left, right) =>
      left.id.localeCompare(right.id),
    ),
  );
  return {
    schemaVersion: STUDIO_DATABASE_SCHEMA_VERSION,
    createdAt,
    records: structuredClone(records),
  };
}

function assertReferentialIntegrity(state: RecordState): void {
  const projects = state.get("project")!;
  const prompts = state.get("prompt")!;
  const versions = state.get("prompt-version")!;
  for (const value of prompts.values()) {
    const prompt = value as StudioRecordMap["prompt"];
    if (prompt.projectId && !projects.has(prompt.projectId)) {
      throw new Error(`Prompt ${prompt.id} references a missing project`);
    }
    if (prompt.activeVersionId) {
      const active = versions.get(prompt.activeVersionId) as
        | StudioRecordMap["prompt-version"]
        | undefined;
      if (!active || active.promptId !== prompt.promptId) {
        throw new Error(`Prompt ${prompt.id} has an invalid active version`);
      }
    }
  }
  for (const value of versions.values()) {
    const version = value as StudioRecordMap["prompt-version"];
    const prompt = prompts.get(version.promptId) as
      | StudioRecordMap["prompt"]
      | undefined;
    if (!prompt || prompt.promptId !== version.promptId) {
      throw new Error(`Prompt version ${version.id} references a missing prompt`);
    }
    if (version.parentVersionId) {
      const parent = versions.get(version.parentVersionId) as
        | StudioRecordMap["prompt-version"]
        | undefined;
      if (!parent || parent.promptId !== version.promptId) {
        throw new Error(`Prompt version ${version.id} has an invalid parent`);
      }
    }
  }
  for (const value of state.get("prompt-dna")!.values()) {
    const dna = value as StudioRecordMap["prompt-dna"];
    if (!versions.has(dna.promptVersionId)) {
      throw new Error(`Prompt DNA ${dna.id} references a missing prompt version`);
    }
  }
}
