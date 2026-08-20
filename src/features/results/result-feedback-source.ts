import {
  IndexedDbStudioStorage,
  type AuditRecord,
  type SettingsRecord,
  type StudioStorage,
} from "@studio/database";
import {
  GenerationHistoryService,
  type GenerationHistoryItem,
} from "@studio/generation-history";
import { composePrompt, type PromptComposition } from "@studio/prompt-composer";
import {
  PromptHistoryService,
  type PromptHistoryVersion,
} from "@studio/prompt-history";
import {
  validatePromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "@studio/prompt-dna";
import {
  createLinkedNextFeedbackBranch,
  evaluateResult,
  recordFeedbackLessons,
  type CorrectionCandidate,
  type FeedbackCriterion,
  type FeedbackLesson,
  type LessonScopeKind,
  type LinkedFeedbackBranch,
  type ResultCriterionAssessment,
  type ResultFeedback,
} from "@studio/result-feedback";
import type {
  JsonValue,
  PromptDNAId,
  PromptId,
  PromptVersionId,
} from "@studio/shared-types";
import {
  generateVariation,
  persistVariation,
  type VariationAxis,
  type VariationResult,
} from "@studio/variation-engine";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";
import type { AssetVersionId } from "@/domain/assets/types";

const LESSONS_ID = "result-feedback:lessons";

export interface ResultDnaGateway {
  load(item: GenerationHistoryItem): Promise<PromptDNA | null>;
}

export interface ResultReviewInput {
  resultId: string;
  assessments: ResultCriterionAssessment[];
  correctionCandidate?: CorrectionCandidate | null;
}

export interface ResultFeedbackContext {
  result: GenerationHistoryItem;
  dna: PromptDNA;
  feedback: ResultFeedback | null;
  lessons: FeedbackLesson[];
}

export interface ResultFeedbackWorkspaceSource {
  listResults(): Promise<GenerationHistoryItem[]>;
  load(resultId: string): Promise<ResultFeedbackContext>;
  saveReview(input: ResultReviewInput): Promise<ResultFeedbackContext>;
  recordLessons(resultId: string): Promise<ResultFeedbackContext>;
  createNextBranch(
    resultId: string,
    selectedLocks: DnaAddress[],
  ): Promise<LinkedFeedbackBranch<PromptHistoryVersion>>;
}

export function createResultFeedbackWorkspaceSource(
  storage: StudioStorage,
  dnaGateway: ResultDnaGateway = {
    load: async () => null,
  },
): ResultFeedbackWorkspaceSource {
  const generationHistory = new GenerationHistoryService(storage);

  const loadResultAndDna = async (resultId: string) => {
    const result = (await generationHistory.list()).find(
      (candidate) => candidate.id === resultId,
    );
    if (!result) throw new Error(`Result ${resultId} does not exist.`);
    const persistedDna = (await storage.promptDna.list()).find(
      (record) =>
        record.promptVersionId === result.promptVersionId ||
        record.dna.id === result.dnaId,
    )?.dna;
    const dna = persistedDna ?? (await dnaGateway.load(result));
    if (!dna) {
      throw new Error(
        "This result predates Prompt DNA snapshot persistence and cannot be reviewed structurally.",
      );
    }
    const validation = validatePromptDNA(dna);
    if (!validation.value || validation.issues.some((issue) => issue.severity === "error")) {
      throw new Error(
        `The result Prompt DNA is invalid: ${validation.issues
          .map((issue) => issue.message)
          .join("; ")}`,
      );
    }
    return { result, dna: validation.value };
  };

  const loadContext = async (resultId: string): Promise<ResultFeedbackContext> => {
    const { result, dna } = await loadResultAndDna(resultId);
    const [storedFeedback, lessons] = await Promise.all([
      loadStoredFeedback(storage, resultId),
      loadLessons(storage),
    ]);
    return {
      result,
      dna,
      feedback: storedFeedback?.feedback ?? null,
      lessons,
    };
  };

  return {
    listResults: () => generationHistory.list(),
    load: loadContext,

    async saveReview(input) {
      const { result, dna } = await loadResultAndDna(input.resultId);
      const historyLink = await ensureResultHistory(storage, result, dna);
      const feedback = evaluateResult({
        id: `feedback:${crypto.randomUUID()}`,
        resultId: result.id,
        dna,
        parentVersionId: historyLink.parentVersionId,
        assessments: input.assessments,
        correctionCandidates: input.correctionCandidate
          ? [input.correctionCandidate]
          : [],
        context: {
          projectId: dna.projectId,
          presetIds: [],
          modelAdapter: dna.modelAdapter ?? {
            adapterId: result.providerId,
            modelId: result.modelId,
          },
        },
      });
      await saveFeedbackRecord(storage, {
        feedback,
        dna,
        promptId: historyLink.promptId,
      });
      await writeAudit(storage, {
        action: "result-feedback.reviewed",
        targetId: result.id,
        details: {
          feedbackId: feedback.id,
          successes: feedback.successes.length,
          failures: feedback.failures.length,
          correctionProposed: Boolean(feedback.smallestCorrection),
        },
      });
      return loadContext(input.resultId);
    },

    async recordLessons(resultId) {
      const stored = await requireStoredFeedback(storage, resultId);
      const current = await loadLessons(storage);
      const next = recordFeedbackLessons(current, stored.feedback);
      await saveLessons(storage, next);
      await writeAudit(storage, {
        action: "result-feedback.lessons-recorded",
        targetId: resultId,
        details: {
          feedbackId: stored.feedback.id,
          lessonCount: next.length,
        },
      });
      return loadContext(resultId);
    },

    async createNextBranch(resultId, selectedLocks) {
      const stored = await requireStoredFeedback(storage, resultId);
      const allowedLocks = new Map(
        stored.feedback.lockSuggestions.map((suggestion) => [
          addressKey(suggestion.target),
          suggestion,
        ]),
      );
      const lockSuggestions = selectedLocks.map((target) => {
        const suggestion = allowedLocks.get(addressKey(target));
        if (!suggestion) {
          throw new Error(
            `The selected lock ${addressKey(target)} was not suggested by this review.`,
          );
        }
        return suggestion;
      });
      const history = new PromptHistoryService(storage);
      const linked = await createLinkedNextFeedbackBranch(
        stored.feedback,
        stored.dna,
        {
          id: `feedback-dna:${crypto.randomUUID()}` as PromptDNAId,
          branchName: "Feedback",
          variation: {
            create(request) {
              const variation = generateVariation(request.parent, {
                axis: request.axis as VariationAxis,
                branchName: request.branchName,
                variationNumber: request.variationNumber,
                id: request.id,
                operations: request.operations,
                allowedTargets: request.allowedTargets,
                parentVersionId: request.parentVersionId,
                now: request.now,
              });
              if (lockSuggestions.length === 0) return variation;
              const dna = structuredClone(variation.dna);
              for (const suggestion of lockSuggestions) {
                if (
                  dna.directives.some(
                    (directive) =>
                      addressKey(directive.target) ===
                        addressKey(suggestion.target) &&
                      directive.lock === suggestion.recommendedLock,
                  )
                ) {
                  continue;
                }
                dna.directives.push({
                  id: `feedback-lock:${crypto.randomUUID()}`,
                  target: structuredClone(suggestion.target),
                  lock: suggestion.recommendedLock,
                  change: "preserve",
                  randomization: "disabled",
                  priority:
                    suggestion.recommendedLock === "exact" ? 100 : 70,
                  expectedValueHash: null,
                  reason: suggestion.reason,
                });
              }
              const validation = validatePromptDNA(dna);
              if (
                !validation.value ||
                validation.issues.some((issue) => issue.severity === "error")
              ) {
                throw new Error(
                  `Suggested locks produced invalid Prompt DNA: ${validation.issues
                    .map((issue) => issue.message)
                    .join("; ")}`,
                );
              }
              return {
                ...variation,
                dna: validation.value,
                locked: [
                  ...variation.locked,
                  ...lockSuggestions.map((suggestion) =>
                    structuredClone(suggestion.target),
                  ),
                ],
              };
            },
          },
          history: {
            append: async (request) =>
              (
                await persistVariation(request.variation as VariationResult, {
                  history,
                  promptId: stored.promptId,
                  title: request.title,
                })
              ).version,
          },
        },
      );
      await writeAudit(storage, {
        action: "result-feedback.branch-created",
        targetId: resultId,
        details: {
          feedbackId: stored.feedback.id,
          branchVersionId: linked.version.storageId,
          selectedLockCount: selectedLocks.length,
        },
      });
      return linked;
    },
  };
}

interface StoredFeedback {
  feedback: ResultFeedback;
  dna: PromptDNA;
  promptId: PromptId;
}

async function ensureResultHistory(
  storage: StudioStorage,
  result: GenerationHistoryItem,
  dna: PromptDNA,
): Promise<{ promptId: PromptId; parentVersionId: PromptVersionId }> {
  const existing = await loadStoredFeedback(storage, result.id);
  if (existing?.feedback.parentVersionId) {
    return {
      promptId: existing.promptId,
      parentVersionId: existing.feedback.parentVersionId,
    };
  }

  const promptId = `feedback-history:${result.id}` as PromptId;
  const history = new PromptHistoryService(storage);
  if (!(await storage.prompts.get(promptId))) {
    await history.initialize({
      promptId,
      projectId: dna.projectId,
      title: `Result review ${result.id}`,
      originalText: dna.originalPrompt,
      dna,
    });
  }
  const versions = await history.list(promptId);
  const existingSource = versions.find(
    (version) =>
      version.versionId === "V1" &&
      version.cleanRenderPrompt === result.cleanRenderPrompt,
  );
  if (existingSource) {
    return {
      promptId,
      parentVersionId: existingSource.storageId,
    };
  }
  const version = await history.save({
    promptId,
    dna,
    composition: resultComposition(dna, result.cleanRenderPrompt),
    title: "Generated result source",
    kind: "major",
  });
  return { promptId, parentVersionId: version.storageId };
}

function resultComposition(
  dna: PromptDNA,
  exactPrompt: string,
): PromptComposition {
  const composition = composePrompt(dna);
  return {
    ...composition,
    cleanRenderPrompt: exactPrompt,
    concisePrompt: exactPrompt,
    detailedPrompt: exactPrompt,
    structuredText: exactPrompt,
  };
}

async function saveFeedbackRecord(
  storage: StudioStorage,
  value: StoredFeedback,
): Promise<void> {
  const id = feedbackRecordId(value.feedback.resultId);
  const current = await storage.settings.get(id);
  const now = new Date().toISOString();
  const record: SettingsRecord = {
    id,
    kind: "settings",
    name: `Feedback for ${value.feedback.resultId}`,
    data: {
      type: "result-feedback-review",
      promptId: value.promptId,
      feedback: value.feedback,
      dna: value.dna,
    } as unknown as JsonValue,
    revision: (current?.revision ?? 0) + 1,
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
    archivedAt: null,
  };
  await storage.settings.save(
    record,
    current ? { expectedRevision: current.revision } : undefined,
  );
}

async function loadStoredFeedback(
  storage: StudioStorage,
  resultId: string,
): Promise<StoredFeedback | null> {
  const record = await storage.settings.get(feedbackRecordId(resultId));
  const data = objectValue(record?.data);
  if (
    data?.type !== "result-feedback-review" ||
    typeof data.promptId !== "string" ||
    !data.feedback ||
    !data.dna
  ) {
    return null;
  }
  const validation = validatePromptDNA(data.dna);
  if (!validation.value) return null;
  const raw = objectValue(data.feedback);
  if (
    !raw ||
    typeof raw.id !== "string" ||
    typeof raw.resultId !== "string" ||
    !Array.isArray(raw.assessments) ||
    (typeof raw.parentVersionId !== "string" &&
      raw.parentVersionId !== null)
  ) {
    return null;
  }
  try {
    const feedback = evaluateResult({
      id: raw.id,
      resultId: raw.resultId,
      dna: validation.value,
      parentVersionId: raw.parentVersionId as PromptVersionId | null,
      assessments: raw.assessments as unknown as ResultCriterionAssessment[],
      correctionCandidates: raw.smallestCorrection
        ? [raw.smallestCorrection as unknown as CorrectionCandidate]
        : [],
      context: objectValue(raw.context) as unknown as
        | ResultFeedback["context"]
        | undefined,
      createdAt:
        typeof raw.createdAt === "string" ? raw.createdAt : undefined,
    });
    return {
      feedback,
      dna: validation.value,
      promptId: data.promptId as PromptId,
    };
  } catch {
    return null;
  }
}

async function requireStoredFeedback(
  storage: StudioStorage,
  resultId: string,
): Promise<StoredFeedback> {
  const stored = await loadStoredFeedback(storage, resultId);
  if (!stored) {
    throw new Error("Save a complete result review before this action.");
  }
  return stored;
}

async function loadLessons(storage: StudioStorage): Promise<FeedbackLesson[]> {
  const record = await storage.settings.get(LESSONS_ID);
  const data = objectValue(record?.data);
  if (data?.type !== "result-feedback-lessons" || !Array.isArray(data.lessons)) {
    return [];
  }
  return data.lessons.filter(isFeedbackLesson) as unknown as FeedbackLesson[];
}

async function saveLessons(
  storage: StudioStorage,
  lessons: FeedbackLesson[],
): Promise<void> {
  const current = await storage.settings.get(LESSONS_ID);
  const now = new Date().toISOString();
  await storage.settings.save(
    {
      id: LESSONS_ID,
      kind: "settings",
      name: "Result feedback lessons",
      data: {
        type: "result-feedback-lessons",
        lessons,
      } as unknown as JsonValue,
      revision: (current?.revision ?? 0) + 1,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      archivedAt: null,
    },
    current ? { expectedRevision: current.revision } : undefined,
  );
}

function isFeedbackLesson(value: JsonValue): boolean {
  const lesson = objectValue(value);
  return Boolean(
    lesson &&
      typeof lesson.id === "string" &&
      typeof lesson.criterion === "string" &&
      typeof lesson.statement === "string" &&
      lesson.scope &&
      lesson.confidence,
  );
}

async function writeAudit(
  storage: StudioStorage,
  input: {
    action: string;
    targetId: string;
    details: JsonValue;
  },
): Promise<void> {
  const now = new Date().toISOString();
  const record: AuditRecord = {
    id: `audit:${crypto.randomUUID()}`,
    kind: "audit",
    action: input.action,
    actorId: "local-user",
    targetKind: "result",
    targetId: input.targetId,
    details: input.details,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
  };
  await storage.audit.save(record);
}

function feedbackRecordId(resultId: string): string {
  return `result-feedback:${resultId}`;
}

function objectValue(
  value: JsonValue | undefined,
): Record<string, JsonValue> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

function addressKey(address: DnaAddress): string {
  return address.scope === "document"
    ? `document${address.path}`
    : `${address.scope}:${address.id}${address.path}`;
}

export function targetForFeedbackCriterion(
  dna: PromptDNA,
  criterion: FeedbackCriterion,
): DnaAddress | null {
  const humanId = dna.humans[0]?.id;
  const creatureId = dna.creatures[0]?.id;
  const vehicleId = dna.vehicles[0]?.id;
  switch (criterion) {
    case "character":
      return humanId ? { scope: "human", id: humanId, path: "/role" } : null;
    case "identity":
      return humanId
        ? { scope: "human", id: humanId, path: "/identity" }
        : null;
    case "wardrobe":
    case "lingerie":
      return humanId
        ? { scope: "human", id: humanId, path: "/wardrobe" }
        : null;
    case "footwear":
      return humanId
        ? { scope: "human", id: humanId, path: "/footwear" }
        : null;
    case "sole-thickness":
      return humanId
        ? { scope: "human", id: humanId, path: "/footwear/soleProfile" }
        : null;
    case "monster-type":
      return creatureId
        ? { scope: "creature", id: creatureId, path: "/identity/creatureType" }
        : null;
    case "monster-scale":
      return creatureId
        ? { scope: "creature", id: creatureId, path: "/scale" }
        : null;
    case "monster-anatomy":
      return creatureId
        ? { scope: "creature", id: creatureId, path: "/anatomy" }
        : null;
    case "subject-separation":
    case "composition":
      return { scope: "document", path: "/composition" };
    case "vehicle-model":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/baseVehicle" }
        : null;
    case "modifications":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/modification" }
        : null;
    case "wheels":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/wheels" }
        : null;
    case "stance":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/modification/stance" }
        : null;
    case "paint":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/paint" }
        : null;
    case "wrap":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/wrap" }
        : null;
    case "livery":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/livery" }
        : null;
    case "decals":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/decals" }
        : null;
    case "camera":
      return { scope: "document", path: "/camera" };
    case "lighting":
      return { scope: "document", path: "/lighting/contrast" };
    case "style":
      return { scope: "document", path: "/styles" };
    case "effects":
      return { scope: "document", path: "/effects" };
    case "environment":
      return { scope: "document", path: "/environment" };
    default:
      return null;
  }
}

export function variationAxisForCriterion(
  criterion: FeedbackCriterion,
): VariationAxis | null {
  const mapping: Partial<Record<FeedbackCriterion, VariationAxis>> = {
    character: "character",
    identity: "character",
    wardrobe: "wardrobe",
    lingerie: "lingerie",
    footwear: "footwear",
    "sole-thickness": "footwear",
    "monster-type": "monster",
    "monster-scale": "monster-scale",
    "monster-anatomy": "monster",
    "subject-separation": "composition",
    "vehicle-model": "vehicle",
    modifications: "modification",
    wheels: "wheels",
    stance: "modification",
    paint: "paint",
    wrap: "wrap",
    livery: "livery",
    decals: "decals",
    composition: "composition",
    camera: "camera",
    lighting: "lighting",
    style: "style",
    effects: "effects",
    environment: "location",
  };
  return mapping[criterion] ?? null;
}

export function parseCorrectionValue(value: string): JsonValue {
  const normalized = value.trim();
  if (!normalized) throw new Error("Correction value is required.");
  try {
    return JSON.parse(normalized) as JsonValue;
  } catch {
    return normalized;
  }
}

export function createLessonAssessment(
  assessment: ResultCriterionAssessment,
  statement: string,
  scopes: LessonScopeKind[],
): ResultCriterionAssessment {
  return statement.trim() && scopes.length > 0
    ? {
        ...assessment,
        lesson: {
          statement: statement.trim(),
          scopes,
        },
      }
    : assessment;
}

export const indexedDbResultDnaGateway: ResultDnaGateway = {
  async load(item) {
    const version = await getLocalRuntime().database.assetVersions.get(
      item.assetVersionId as AssetVersionId,
    );
    if (version?.kind !== "image") return null;
    const candidate = version.payload.sourceMetadata.promptDna;
    const validation = validatePromptDNA(candidate);
    return validation.value ?? null;
  },
};

let indexedDbSourcePromise: Promise<ResultFeedbackWorkspaceSource> | null =
  null;

async function getIndexedDbSource(): Promise<ResultFeedbackWorkspaceSource> {
  if (!indexedDbSourcePromise) {
    indexedDbSourcePromise = (async () => {
      const storage = await IndexedDbStudioStorage.open(
        getLocalRuntime().database,
      );
      return createResultFeedbackWorkspaceSource(
        storage,
        indexedDbResultDnaGateway,
      );
    })();
  }
  return indexedDbSourcePromise;
}

export const indexedDbResultFeedbackWorkspaceSource: ResultFeedbackWorkspaceSource =
  {
    listResults: async () => (await getIndexedDbSource()).listResults(),
    load: async (resultId) => (await getIndexedDbSource()).load(resultId),
    saveReview: async (input) =>
      (await getIndexedDbSource()).saveReview(input),
    recordLessons: async (resultId) =>
      (await getIndexedDbSource()).recordLessons(resultId),
    createNextBranch: async (resultId, selectedLocks) =>
      (await getIndexedDbSource()).createNextBranch(resultId, selectedLocks),
  };
