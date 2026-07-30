import type {
  AssetId,
  AssetVersionId,
  ContentRef,
  IsoDateTime,
} from "@/domain/assets/types";
import type { FinalPromptSnapshot } from "@/domain/prompts/final-prompt";

type Brand<Value, Name extends string> = Value & {
  readonly __brand: Name;
};

export type GenerationRunId = Brand<string, "GenerationRunId">;
export type PreparedGenerationId = Brand<string, "PreparedGenerationId">;
export type ProviderId = Brand<string, "ProviderId">;
export type ProviderEndpointId = Brand<string, "ProviderEndpointId">;
declare const storedObjectEvidence: unique symbol;
declare const verifiedPreparedSubmission: unique symbol;

export interface StoredObjectEvidence extends ContentRef {
  readonly [storedObjectEvidence]: true;
}

export type GenerationStatus =
  | "draft"
  | "prepared"
  | "confirming"
  | "submitting"
  | "storing"
  | "completed"
  | "failed"
  | "cancelled";

export type NamedPresetSize =
  | "square"
  | "portrait"
  | "story"
  | "landscape";

export type ReferenceRole =
  | "style"
  | "characterIdentity"
  | "productIdentity"
  | "pose"
  | "composition"
  | "cameraAngle"
  | "lighting"
  | "colorPalette"
  | "background"
  | "texture"
  | "material"
  | "selectedDetail"
  | "generalInspiration";

export interface GenerationControls {
  presetSize: NamedPresetSize;
  outputCount: number;
  references: Array<{
    versionId: AssetVersionId;
    role: ReferenceRole;
  }>;
  variationStrength: number | null;
  safetyAcknowledged: boolean;
}

export type FreeAccessKind =
  | "monthly-credit"
  | "anonymous-daily-quota"
  | "account-daily-quota"
  | "limited-free-without-billing"
  | "promotional-credit"
  | "paid"
  | "unknown";

export interface GenerationError {
  code:
    | "authentication"
    | "insufficient-credit"
    | "rate-limit"
    | "gated-model"
    | "safety"
    | "timeout"
    | "provider-unavailable"
    | "invalid-response"
    | "unsafe-response"
    | "cancelled"
    | "unknown";
  message: string;
  retryable: boolean;
  cause?: unknown;
}

export interface ProviderEndpoint {
  id: ProviderEndpointId;
  providerId: ProviderId;
  modelId: string;
  providerName?: string;
  label: string;
  quotaClass: FreeAccessKind;
  capability?: "text-to-image";
  supportsReferences?: boolean;
  health?:
    | "live"
    | "degraded"
    | "sleeping"
    | "quota-exhausted"
    | "incompatible"
    | "unknown";
  sourceUrl?: string;
  enabled?: boolean;
  disabledReason?: string | null;
  verifiedAt: IsoDateTime;
}

export interface EndpointInspection {
  endpointId: ProviderEndpointId;
  available: boolean;
  inspectedAt: IsoDateTime;
  message: string | null;
}

export interface ConfirmationRequirement {
  required: boolean;
  reasons: string[];
}

export interface GenerationIntent {
  promptAssetVersionId: AssetVersionId;
  finalPrompt: FinalPromptSnapshot;
  controls: GenerationControls;
}

export interface PreparedGeneration {
  id: PreparedGenerationId;
  endpoint: ProviderEndpoint;
  readonly exactDisplayedPrompt: string;
  readonly exactDisplayedPromptSha256: string;
  readonly providerBoundPrompt: string;
  normalizedControls: GenerationControls;
  providerPayloadSha256: string;
  confirmation: ConfirmationRequirement;
  expiresAt: IsoDateTime;
}

export type VerifiedPreparedSubmission = Readonly<PreparedGeneration> & {
  readonly [verifiedPreparedSubmission]: true;
};

export interface SubmittedGeneration {
  runId: GenerationRunId;
  remoteJobId: string | null;
  status: "submitting" | "storing";
  outputs: ValidatedRemoteOutput[];
}

export interface ValidatedRemoteOutput {
  kind: "remote-output";
  source:
    | { kind: "url"; url: string }
    | { kind: "inline-bytes"; bytes: Uint8Array };
  mimeType: string;
  byteLength: number | null;
  width: number;
  height: number;
  providerSha256: string | null;
}

export interface GenerationProgress {
  status: "submitting" | "storing" | "failed" | "cancelled";
  progress: number | null;
  outputs: ValidatedRemoteOutput[];
  error: GenerationError | null;
}

export interface GenerationRun {
  id: GenerationRunId;
  providerEndpointId: ProviderEndpointId;
  modelId: string;
  promptAssetVersionId: AssetVersionId;
  exactFinalPrompt: string;
  exactFinalPromptSha256: string;
  normalizedControls: GenerationControls;
  providerRequestSha256: string;
  referenceVersionIds: AssetVersionId[];
  status: GenerationStatus;
  quotaClass: FreeAccessKind;
  remoteJobId: string | null;
  outputAssetIds: AssetId[];
  error: GenerationError | null;
  startedAt: IsoDateTime;
  completedAt: IsoDateTime | null;
}
