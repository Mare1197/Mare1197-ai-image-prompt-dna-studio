import type {
  IsoDateTime,
  JsonValue,
  ProjectId,
  PromptId,
  PromptVersionId,
} from "../../packages/shared-types/src";
import type { PromptDNA } from "../../packages/prompt-dna/src";

export const STUDIO_DATABASE_SCHEMA_VERSION = 1 as const;

export const STUDIO_RECORD_KINDS = [
  "project",
  "prompt",
  "prompt-version",
  "prompt-dna",
  "bank",
  "preset",
  "character",
  "creature",
  "vehicle",
  "reference",
  "result",
  "workflow",
  "settings",
  "audit",
] as const;

export type StudioRecordKind = (typeof STUDIO_RECORD_KINDS)[number];

export interface StudioRecordBase<Kind extends StudioRecordKind> {
  id: string;
  kind: Kind;
  revision: number;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  archivedAt: IsoDateTime | null;
}

export interface ProjectRecord extends StudioRecordBase<"project"> {
  projectId: ProjectId;
  name: string;
  description: string;
}

export interface PromptRecord extends StudioRecordBase<"prompt"> {
  promptId: PromptId;
  projectId: ProjectId | null;
  title: string;
  originalText: string;
  activeVersionId: PromptVersionId | null;
}

export interface PromptVersionRecord
  extends StudioRecordBase<"prompt-version"> {
  promptVersionId: PromptVersionId;
  promptId: PromptId;
  parentVersionId: PromptVersionId | null;
  label: string;
  cleanRenderPrompt: string | null;
  state: "draft" | "active" | "superseded";
}

export interface PromptDnaRecord extends StudioRecordBase<"prompt-dna"> {
  promptVersionId: PromptVersionId;
  dna: PromptDNA;
}

export interface DataRecord<
  Kind extends Exclude<
    StudioRecordKind,
    "project" | "prompt" | "prompt-version" | "prompt-dna" | "audit"
  >,
> extends StudioRecordBase<Kind> {
  name: string;
  data: JsonValue;
}

export interface BankRecord extends DataRecord<"bank"> {
  bank: string;
  category: string;
  source: "built-in-metadata" | "user";
}

export interface AuditRecord extends StudioRecordBase<"audit"> {
  action: string;
  actorId: string;
  targetKind: StudioRecordKind | null;
  targetId: string | null;
  details: JsonValue;
}

export type PresetRecord = DataRecord<"preset">;
export type CharacterRecord = DataRecord<"character">;
export type CreatureRecord = DataRecord<"creature">;
export type VehicleRecord = DataRecord<"vehicle">;
export type ReferenceRecord = DataRecord<"reference">;
export type ResultRecord = DataRecord<"result">;
export type WorkflowRecord = DataRecord<"workflow">;
export type SettingsRecord = DataRecord<"settings">;

export interface StudioRecordMap {
  project: ProjectRecord;
  prompt: PromptRecord;
  "prompt-version": PromptVersionRecord;
  "prompt-dna": PromptDnaRecord;
  bank: BankRecord;
  preset: PresetRecord;
  character: CharacterRecord;
  creature: CreatureRecord;
  vehicle: VehicleRecord;
  reference: ReferenceRecord;
  result: ResultRecord;
  workflow: WorkflowRecord;
  settings: SettingsRecord;
  audit: AuditRecord;
}

export type StudioRecord = StudioRecordMap[StudioRecordKind];

export interface StudioDatabaseSnapshot {
  schemaVersion: number;
  createdAt: IsoDateTime;
  records: StudioRecord[];
}

export interface StoredStudioRecord {
  kind: StudioRecordKind;
  id: string;
  updatedAt: IsoDateTime;
  record: StudioRecord;
}
