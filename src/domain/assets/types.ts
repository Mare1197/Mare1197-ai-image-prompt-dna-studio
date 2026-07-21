type Brand<Value, Name extends string> = Value & {
  readonly __brand: Name;
};

export type AssetId = Brand<string, "AssetId">;
export type AssetVersionId = Brand<string, "AssetVersionId">;
export type AssetEdgeId = Brand<string, "AssetEdgeId">;
export type AssetEventId = Brand<string, "AssetEventId">;
export type ProjectId = Brand<string, "ProjectId">;
export type CommandId = Brand<string, "CommandId">;
export type IsoDateTime = Brand<string, "IsoDateTime"> | string;

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type AssetKind =
  | "prompt"
  | "promptBlock"
  | "image"
  | "batch"
  | "reference"
  | "preset"
  | "style"
  | "template"
  | "character"
  | "product"
  | "chat"
  | "recipe"
  | "project"
  | "workSession"
  | "variationProfile"
  | "workspaceSnapshot"
  | "collection"
  | "note";

export interface ActorRef {
  type: "user" | "agent" | "system";
  id: string | null;
}

export interface ContentRef {
  sha256: string;
  mimeType: string;
  byteLength: number;
  objectKey: string;
}

export interface PromptPayload {
  orderedBlockVersionIds: AssetVersionId[];
  exactComposedText: string;
  negativeText: string | null;
  language: string;
  compositionMetadata: Record<string, JsonValue>;
}

export interface PromptBlockPayload {
  label: string;
  text: string;
  locked: boolean;
}

export interface ImagePayload {
  width: number;
  height: number;
  mimeType: string;
  contentSha256: string;
  thumbnailRef: ContentRef | null;
  generationRunId: string | null;
  sourceMetadata: Record<string, JsonValue>;
  visualAnalysisStatus: "not-requested" | "pending" | "completed" | "failed";
}

export interface BatchPayload {
  orderedGenerationRunIds: string[];
  selectedAssetIds: AssetId[];
  comparisonState: Record<string, JsonValue>;
  intent: string;
}

export interface LabeledAssetPayload {
  label: string;
  description: string;
  metadata: Record<string, JsonValue>;
}

export interface ChatPayload {
  messages: JsonValue[];
  citedVersionIds: AssetVersionId[];
  proposals: JsonValue[];
}

export interface RecipePayload extends LabeledAssetPayload {
  nodeKinds: Array<
    "prompt" | "references" | "contextStyle" | "generate" | "results"
  >;
  edges: Array<{ from: number; to: number }>;
}

export interface ProjectPayload extends LabeledAssetPayload {
  memberAssetIds: AssetId[];
}

export interface WorkSessionPayload extends LabeledAssetPayload {
  projectId: ProjectId;
  memberAssetIds: AssetId[];
}

export interface WorkspaceSnapshotPayload {
  projectId: ProjectId | null;
  state: Record<string, JsonValue>;
}

export interface CollectionPayload extends LabeledAssetPayload {
  memberAssetIds: AssetId[];
}

export interface NotePayload {
  text: string;
}

export interface AssetPayloadByKind {
  prompt: PromptPayload;
  promptBlock: PromptBlockPayload;
  image: ImagePayload;
  batch: BatchPayload;
  reference: LabeledAssetPayload;
  preset: LabeledAssetPayload;
  style: LabeledAssetPayload;
  template: LabeledAssetPayload;
  character: LabeledAssetPayload;
  product: LabeledAssetPayload;
  chat: ChatPayload;
  recipe: RecipePayload;
  project: ProjectPayload;
  workSession: WorkSessionPayload;
  variationProfile: LabeledAssetPayload;
  workspaceSnapshot: WorkspaceSnapshotPayload;
  collection: CollectionPayload;
  note: NotePayload;
}

export interface AssetHead<K extends AssetKind = AssetKind> {
  id: AssetId;
  kind: K;
  currentVersionId: AssetVersionId;
  projectIds: ProjectId[];
  title: string;
  tags: string[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  archivedAt: IsoDateTime | null;
}

export interface AssetVersion<K extends AssetKind = AssetKind> {
  id: AssetVersionId;
  assetId: AssetId;
  kind: K;
  revision: number;
  payload: AssetPayloadByKind[K];
  contentRefs: ContentRef[];
  parentVersionIds: AssetVersionId[];
  changeReason: string;
  actor: ActorRef;
  createdAt: IsoDateTime;
}

export type AssetRelation =
  | "derivedFrom"
  | "generatedFrom"
  | "usesReference"
  | "usesStyle"
  | "variantOf"
  | "belongsToBatch"
  | "belongsToProject"
  | "attachedToChat"
  | "savedAsPreset"
  | "supersedes";

export interface AssetEdge {
  id: AssetEdgeId | string;
  relation: AssetRelation;
  fromAssetId: AssetId;
  fromVersionId: AssetVersionId | null;
  toAssetId: AssetId;
  toVersionId: AssetVersionId | null;
  metadata: Record<string, JsonValue>;
  createdAt: IsoDateTime;
}

export interface AssetEvent {
  id: AssetEventId | string;
  assetId: AssetId;
  type: string;
  commandId: CommandId;
  actor: ActorRef;
  occurredAt: IsoDateTime;
  affectedVersionIds: AssetVersionId[];
  confirmationEvidence: JsonValue;
  inverseCommand: JsonValue;
  metadata: Record<string, JsonValue>;
}
