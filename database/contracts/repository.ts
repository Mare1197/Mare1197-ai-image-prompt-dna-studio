import type {
  StudioRecordKind,
  StudioRecordMap,
} from "../schema/records";

export interface RepositoryQuery {
  includeArchived?: boolean;
  limit?: number;
  offset?: number;
}

export interface SaveOptions {
  expectedRevision?: number | null;
}

export interface ArchiveOptions {
  expectedRevision: number;
  now: string;
}

export interface StudioRepository<Kind extends StudioRecordKind> {
  get(id: string): Promise<StudioRecordMap[Kind] | null>;
  list(query?: RepositoryQuery): Promise<StudioRecordMap[Kind][]>;
  save(
    record: StudioRecordMap[Kind],
    options?: SaveOptions,
  ): Promise<StudioRecordMap[Kind]>;
  archive(id: string, options: ArchiveOptions): Promise<StudioRecordMap[Kind]>;
}
