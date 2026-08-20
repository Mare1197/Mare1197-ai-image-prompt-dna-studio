import type {
  Brand,
  JsonValue,
  PromptDNAId,
  PromptVersionId,
  ReferenceId,
  ReferenceRole,
} from "../../shared-types/src";
import type {
  DnaAddress,
  DnaChange,
  NormalizedRect,
  PromptDNA,
  PromptDNAReference,
} from "../../prompt-dna/src";

export const MINIMUM_SUPPORTED_ACTIVE_REFERENCES = 4 as const;

export type ReferenceAssetVersionId = Brand<
  string,
  "ReferenceAssetVersionId"
>;

export interface ReferenceVersionLink {
  referenceId: ReferenceId;
  assetId: string;
  assetVersionId: ReferenceAssetVersionId;
  promptVersionId: PromptVersionId | null;
}

export interface ReferenceEngineState {
  dna: PromptDNA;
  versionLinks: ReferenceVersionLink[];
}

export interface ReferenceRegistration {
  referenceId: ReferenceId;
  assetId: string;
  assetVersionId: ReferenceAssetVersionId;
  promptVersionId?: PromptVersionId | null;
  roles: ReferenceRole[];
  priority: number;
  weight: number;
  crop: NormalizedRect | null;
  focusRegions: NormalizedRect[];
  state: "include" | "ignore";
  locked: boolean;
  notes: string;
  populatedTargets?: DnaAddress[];
}

export type ReferenceUpdate = Partial<
  Pick<
    PromptDNAReference,
    | "roles"
    | "priority"
    | "weight"
    | "crop"
    | "focusRegions"
    | "state"
    | "notes"
  >
>;

export interface ManagedReference {
  reference: PromptDNAReference;
  versionLink: ReferenceVersionLink;
}

export interface ReferenceEngineIssue {
  code: string;
  severity: "info" | "warning" | "error";
  message: string;
  referenceId: ReferenceId | null;
  target: DnaAddress | null;
  proposalIds: string[];
}

export interface ReferenceStateResult {
  applied: boolean;
  state: ReferenceEngineState;
  issues: ReferenceEngineIssue[];
}

export interface ReferenceExtractionCandidate {
  id: string;
  referenceId: ReferenceId;
  assetVersionId: ReferenceAssetVersionId;
  role: ReferenceRole;
  target: DnaAddress;
  value: JsonValue;
  confidence: number;
  explanation: string;
}

export type ReferenceExtractionProposalStatus =
  | "ready"
  | "warning"
  | "blocked";

export interface ReferenceExtractionProposal
  extends ReferenceExtractionCandidate {
  status: ReferenceExtractionProposalStatus;
  issueCodes: string[];
}

export interface ReferenceExtractionReport {
  dnaId: PromptDNAId;
  dnaUpdatedAt: string;
  allowedTargets: DnaAddress[];
  proposals: ReferenceExtractionProposal[];
  warnings: ReferenceEngineIssue[];
}

export interface ReferenceExtractionApplyOptions {
  now?: string;
}

export interface ReferenceExtractionApplyResult {
  applied: boolean;
  state: ReferenceEngineState;
  selectedProposalIds: string[];
  changes: DnaChange[];
  issues: ReferenceEngineIssue[];
}

export interface ReferenceRoleTargetRule {
  scope: DnaAddress["scope"];
  pathPrefixes: readonly string[];
}

export interface ReferenceRolePolicy {
  label: string;
  targetRules: readonly ReferenceRoleTargetRule[];
}
