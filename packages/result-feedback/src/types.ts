import type {
  IsoDateTime,
  ProjectId,
  PromptDNAId,
  PromptVersionId,
} from "../../shared-types/src";
import type {
  DnaAddress,
  DnaPatchOperation,
  ModelAdapterSelection,
  PromptDNA,
} from "../../prompt-dna/src";

export const CHARACTER_FEEDBACK_CRITERIA = [
  "character",
  "count",
  "identity",
  "wardrobe",
  "lingerie",
  "footwear",
  "sole-thickness",
] as const;

export const CREATURE_FEEDBACK_CRITERIA = [
  "monster-type",
  "monster-scale",
  "monster-anatomy",
  "subject-separation",
] as const;

export const VEHICLE_FEEDBACK_CRITERIA = [
  "vehicle-model",
  "modifications",
  "wheels",
  "stance",
  "paint",
  "wrap",
  "livery",
  "decals",
] as const;

export const SCENE_FEEDBACK_CRITERIA = [
  "composition",
  "camera",
  "lighting",
  "style",
  "effects",
  "environment",
] as const;

export const QUALITY_FEEDBACK_CRITERIA = [
  "technical-quality",
  "creative-quality",
] as const;

export type CharacterFeedbackCriterion =
  (typeof CHARACTER_FEEDBACK_CRITERIA)[number];
export type CreatureFeedbackCriterion =
  (typeof CREATURE_FEEDBACK_CRITERIA)[number];
export type VehicleFeedbackCriterion =
  (typeof VEHICLE_FEEDBACK_CRITERIA)[number];
export type SceneFeedbackCriterion =
  (typeof SCENE_FEEDBACK_CRITERIA)[number];
export type QualityFeedbackCriterion =
  (typeof QUALITY_FEEDBACK_CRITERIA)[number];
export type FeedbackCriterion =
  | CharacterFeedbackCriterion
  | CreatureFeedbackCriterion
  | VehicleFeedbackCriterion
  | SceneFeedbackCriterion
  | QualityFeedbackCriterion;

export type FeedbackCategory = "subject" | "vehicle" | "scene" | "quality";
export type FeedbackOutcome = "success" | "failure" | "not-applicable";
export type LessonScopeKind = "global" | "project" | "preset" | "model";
export type ConfidenceLabel = "low" | "medium" | "high";

export interface FeedbackLessonProposal {
  statement: string;
  scopes: LessonScopeKind[];
}

export interface ResultCriterionAssessment {
  criterion: FeedbackCriterion;
  outcome: FeedbackOutcome;
  target: DnaAddress | null;
  notes: string;
  lesson?: FeedbackLessonProposal;
}

export interface CorrectionCandidate {
  id: string;
  title: string;
  instruction: string;
  resolves: FeedbackCriterion[];
  axis: string;
  operations: DnaPatchOperation[];
  allowedTargets: DnaAddress[];
}

export interface FeedbackContext {
  projectId: ProjectId | null;
  presetIds: string[];
  modelAdapter: ModelAdapterSelection | null;
}

export interface EvaluateResultInput {
  id: string;
  resultId: string;
  dna: PromptDNA;
  parentVersionId: PromptVersionId | null;
  assessments: ResultCriterionAssessment[];
  correctionCandidates?: readonly CorrectionCandidate[];
  context?: Partial<FeedbackContext>;
  createdAt?: IsoDateTime;
}

export interface SuccessfulFieldLockSuggestion {
  target: DnaAddress;
  criterion: FeedbackCriterion;
  recommendedLock: "exact" | "approximate";
  currentValue: unknown;
  reason: string;
}

export interface ResultFeedback {
  id: string;
  resultId: string;
  sourceDnaId: PromptDNAId;
  parentVersionId: PromptVersionId | null;
  requiredCriteria: FeedbackCriterion[];
  assessments: ResultCriterionAssessment[];
  successes: ResultCriterionAssessment[];
  failures: ResultCriterionAssessment[];
  smallestCorrection: CorrectionCandidate | null;
  lockSuggestions: SuccessfulFieldLockSuggestion[];
  context: FeedbackContext;
  createdAt: IsoDateTime;
}

export type LessonScope =
  | { kind: "global" }
  | { kind: "project"; projectId: ProjectId }
  | { kind: "preset"; presetId: string }
  | {
      kind: "model";
      adapterId: ModelAdapterSelection["adapterId"];
      modelId: string | null;
    };

export interface LessonConfidence {
  label: ConfidenceLabel;
  score: number;
  observations: number;
  consistency: number;
}

export interface FeedbackLesson {
  id: string;
  criterion: FeedbackCriterion;
  statement: string;
  scope: LessonScope;
  successes: number;
  failures: number;
  confidence: LessonConfidence;
  sourceFeedbackIds: string[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface FeedbackVariationRequest {
  parent: PromptDNA;
  id: PromptDNAId;
  parentVersionId: PromptVersionId;
  branchName: string;
  variationNumber: number;
  axis: string;
  operations: readonly DnaPatchOperation[];
  allowedTargets: readonly DnaAddress[];
  now: IsoDateTime;
}

export interface FeedbackVariationBranch {
  parentDnaId: PromptDNAId;
  parentVersionId: PromptVersionId | null;
  branchName: string;
  variationNumber: number;
  dna: PromptDNA;
  changed: DnaAddress[];
}

export interface FeedbackVariationBoundary {
  create(
    request: FeedbackVariationRequest,
  ): FeedbackVariationBranch | Promise<FeedbackVariationBranch>;
}

export interface FeedbackHistoryAppendRequest {
  feedback: ResultFeedback;
  variation: FeedbackVariationBranch;
  parentVersionId: PromptVersionId;
  title: string;
  direction: string;
  now: IsoDateTime;
}

export interface FeedbackHistoryBoundary<Version = unknown> {
  append(
    request: FeedbackHistoryAppendRequest,
  ): Version | Promise<Version>;
}

export interface CreateNextFeedbackBranchOptions<Version = unknown> {
  id: PromptDNAId;
  variation: FeedbackVariationBoundary;
  history: FeedbackHistoryBoundary<Version>;
  branchName?: string;
  variationNumber?: number;
  title?: string;
  now?: IsoDateTime;
}

export interface LinkedFeedbackBranch<Version = unknown> {
  feedback: ResultFeedback;
  variation: FeedbackVariationBranch;
  version: Version;
}
