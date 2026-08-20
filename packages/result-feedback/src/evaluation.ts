import {
  addressContains,
  addressesOverlap,
  mutatePromptDNA,
  readAddress,
  type DnaAddress,
  type PromptDNA,
} from "../../prompt-dna/src";
import type {
  CorrectionCandidate,
  EvaluateResultInput,
  FeedbackCategory,
  FeedbackContext,
  FeedbackCriterion,
  ResultCriterionAssessment,
  ResultFeedback,
  SuccessfulFieldLockSuggestion,
} from "./types";
import {
  CHARACTER_FEEDBACK_CRITERIA,
  CREATURE_FEEDBACK_CRITERIA,
  QUALITY_FEEDBACK_CRITERIA,
  SCENE_FEEDBACK_CRITERIA,
  VEHICLE_FEEDBACK_CRITERIA,
} from "./types";

const EXACT_LOCK_CRITERIA = new Set<FeedbackCriterion>([
  "identity",
  "footwear",
  "sole-thickness",
  "monster-type",
  "monster-scale",
  "monster-anatomy",
  "vehicle-model",
  "modifications",
  "wheels",
  "stance",
  "paint",
  "wrap",
  "livery",
  "decals",
]);

export function requiredFeedbackCriteria(
  dna: PromptDNA,
): FeedbackCriterion[] {
  const criteria: FeedbackCriterion[] = ["count"];
  if (dna.humans.length > 0) {
    criteria.push(
      ...CHARACTER_FEEDBACK_CRITERIA.filter(
        (criterion) => criterion !== "count",
      ),
    );
  }
  if (dna.creatures.length > 0) {
    criteria.push(
      ...CREATURE_FEEDBACK_CRITERIA.filter(
        (criterion) => criterion !== "subject-separation",
      ),
    );
  }
  if (dna.humans.length + dna.creatures.length + dna.vehicles.length > 1) {
    criteria.push("subject-separation");
  }
  if (dna.vehicles.length > 0) {
    criteria.push(...VEHICLE_FEEDBACK_CRITERIA);
  }
  criteria.push(...SCENE_FEEDBACK_CRITERIA, ...QUALITY_FEEDBACK_CRITERIA);
  return unique(criteria);
}

export function feedbackCategoryFor(
  criterion: FeedbackCriterion,
): FeedbackCategory {
  if (
    (VEHICLE_FEEDBACK_CRITERIA as readonly FeedbackCriterion[]).includes(
      criterion,
    )
  ) {
    return "vehicle";
  }
  if (
    (SCENE_FEEDBACK_CRITERIA as readonly FeedbackCriterion[]).includes(
      criterion,
    )
  ) {
    return "scene";
  }
  if (
    (QUALITY_FEEDBACK_CRITERIA as readonly FeedbackCriterion[]).includes(
      criterion,
    )
  ) {
    return "quality";
  }
  return "subject";
}

export function evaluateResult(input: EvaluateResultInput): ResultFeedback {
  const id = requiredText(input.id, "Feedback ID");
  const resultId = requiredText(input.resultId, "Result ID");
  const requiredCriteria = requiredFeedbackCriteria(input.dna);
  assertCompleteAssessments(requiredCriteria, input.assessments);
  const assessments = structuredClone(input.assessments);
  const failures = assessments.filter(
    (assessment) => assessment.outcome === "failure",
  );
  const successes = assessments.filter(
    (assessment) => assessment.outcome === "success",
  );
  for (const failure of failures) {
    if (!failure.notes.trim()) {
      throw new Error(
        `Failure assessment ${failure.criterion} requires review notes`,
      );
    }
  }
  const context = normalizeContext(input);
  const createdAt = input.createdAt ?? new Date().toISOString();
  return {
    id,
    resultId,
    sourceDnaId: input.dna.id,
    parentVersionId: input.parentVersionId,
    requiredCriteria,
    assessments,
    successes,
    failures,
    smallestCorrection: chooseSmallestCorrection(
      input.dna,
      failures,
      input.correctionCandidates ?? [],
    ),
    lockSuggestions: suggestSuccessfulFieldLocks(input.dna, successes),
    context,
    createdAt,
  };
}

export function evaluateResultBatch(
  inputs: readonly EvaluateResultInput[],
): ResultFeedback[] {
  const resultIds = new Set<string>();
  return inputs.map((input) => {
    if (resultIds.has(input.resultId)) {
      throw new Error(`Result ${input.resultId} appears more than once`);
    }
    resultIds.add(input.resultId);
    return evaluateResult(input);
  });
}

export function chooseSmallestCorrection(
  dna: PromptDNA,
  failures: readonly ResultCriterionAssessment[],
  candidates: readonly CorrectionCandidate[],
): CorrectionCandidate | null {
  const failed = new Set(
    failures
      .filter((assessment) => assessment.outcome === "failure")
      .map((assessment) => assessment.criterion),
  );
  if (failed.size === 0) return null;

  const useful = candidates.filter((candidate) => {
    if (
      !candidate.id.trim() ||
      !candidate.title.trim() ||
      !candidate.instruction.trim() ||
      !candidate.axis.trim() ||
      candidate.operations.length === 0 ||
      candidate.allowedTargets.length === 0 ||
      !candidate.resolves.some((criterion) => failed.has(criterion))
    ) {
      return false;
    }
    if (
      candidate.operations.some(
        (operation) =>
          !isSafeCorrectionTarget(operation.target) ||
          !candidate.allowedTargets.some((target) =>
            addressContains(target, operation.target),
          ),
      )
    ) {
      return false;
    }
    const result = mutatePromptDNA(dna, candidate.operations, {
      allowedTargets: candidate.allowedTargets,
      now: dna.updatedAt,
    });
    return (
      result.applied &&
      result.changes.some(
        (change) =>
          JSON.stringify(change.before) !== JSON.stringify(change.after),
      )
    );
  });

  useful.sort((left, right) => {
    const operationDifference =
      left.operations.length - right.operations.length;
    if (operationDifference !== 0) return operationDifference;
    const specificityDifference =
      averagePathDepth(right) - averagePathDepth(left);
    if (specificityDifference !== 0) return specificityDifference;
    const leftCoverage = left.resolves.filter((criterion) =>
      failed.has(criterion),
    ).length;
    const rightCoverage = right.resolves.filter((criterion) =>
      failed.has(criterion),
    ).length;
    if (leftCoverage !== rightCoverage) return rightCoverage - leftCoverage;
    const payloadDifference =
      JSON.stringify(left.operations).length -
      JSON.stringify(right.operations).length;
    return payloadDifference || left.id.localeCompare(right.id);
  });
  return useful[0] ? structuredClone(useful[0]) : null;
}

export function suggestSuccessfulFieldLocks(
  dna: PromptDNA,
  successes: readonly ResultCriterionAssessment[],
): SuccessfulFieldLockSuggestion[] {
  const suggestions: SuccessfulFieldLockSuggestion[] = [];
  for (const success of successes) {
    if (success.outcome !== "success" || !success.target) continue;
    const current = readAddress(dna, success.target);
    if (!current.found) continue;
    const existingExact = dna.directives.some(
      (directive) =>
        directive.lock === "exact" &&
        addressesOverlap(directive.target, success.target!),
    );
    if (existingExact) continue;
    if (
      suggestions.some((suggestion) =>
        addressesEqual(suggestion.target, success.target!),
      )
    ) {
      continue;
    }
    const recommendedLock = EXACT_LOCK_CRITERIA.has(success.criterion)
      ? "exact"
      : "approximate";
    suggestions.push({
      target: structuredClone(success.target),
      criterion: success.criterion,
      recommendedLock,
      currentValue: structuredClone(current.value),
      reason:
        recommendedLock === "exact"
          ? `Preserve the successful ${success.criterion} value exactly in the next branch.`
          : `Keep the successful ${success.criterion} direction while allowing controlled refinement.`,
    });
  }
  return suggestions;
}

function assertCompleteAssessments(
  required: readonly FeedbackCriterion[],
  assessments: readonly ResultCriterionAssessment[],
): void {
  const counts = new Map<FeedbackCriterion, number>();
  for (const assessment of assessments) {
    counts.set(
      assessment.criterion,
      (counts.get(assessment.criterion) ?? 0) + 1,
    );
  }
  const duplicates = [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([criterion]) => criterion);
  if (duplicates.length > 0) {
    throw new Error(
      `Result feedback has duplicate assessments: ${duplicates.join(", ")}`,
    );
  }
  const missing = required.filter((criterion) => !counts.has(criterion));
  if (missing.length > 0) {
    throw new Error(
      `Result feedback is missing required assessments: ${missing.join(", ")}`,
    );
  }
}

function normalizeContext(input: EvaluateResultInput): FeedbackContext {
  return {
    projectId: input.context?.projectId ?? input.dna.projectId,
    presetIds: unique(
      (input.context?.presetIds ?? []).map((presetId) =>
        requiredText(presetId, "Preset ID"),
      ),
    ),
    modelAdapter:
      input.context?.modelAdapter === undefined
        ? structuredClone(input.dna.modelAdapter)
        : structuredClone(input.context.modelAdapter),
  };
}

function averagePathDepth(candidate: CorrectionCandidate): number {
  return (
    candidate.operations.reduce(
      (sum, operation) =>
        sum + operation.target.path.split("/").filter(Boolean).length,
      0,
    ) / candidate.operations.length
  );
}

function isSafeCorrectionTarget(target: DnaAddress): boolean {
  if (target.scope !== "document") {
    return target.path !== "/id" && target.path !== "/kind";
  }
  const reserved = [
    "/id",
    "/schemaVersion",
    "/projectId",
    "/originalPrompt",
    "/activeVersionId",
    "/humans",
    "/creatures",
    "/vehicles",
    "/directives",
    "/requestedChanges",
    "/exclusions",
    "/variation",
    "/extensions",
    "/createdAt",
    "/updatedAt",
  ];
  return !reserved.some(
    (path) =>
      target.path === path ||
      target.path.startsWith(`${path}/`) ||
      path.startsWith(`${target.path}/`),
  );
}

function addressesEqual(left: DnaAddress, right: DnaAddress): boolean {
  return (
    left.scope === right.scope &&
    left.path === right.path &&
    (left.scope === "document" ||
      (right.scope !== "document" && left.id === right.id))
  );
}

function requiredText(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required`);
  return normalized;
}

function unique<Value>(values: readonly Value[]): Value[] {
  return [...new Set(values)];
}
