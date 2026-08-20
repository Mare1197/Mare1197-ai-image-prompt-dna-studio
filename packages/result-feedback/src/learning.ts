import type { IsoDateTime } from "../../shared-types/src";
import type {
  ConfidenceLabel,
  FeedbackLesson,
  FeedbackOutcome,
  LessonConfidence,
  LessonScope,
  LessonScopeKind,
  ResultFeedback,
} from "./types";

export function recordFeedbackLessons(
  existing: readonly FeedbackLesson[],
  feedback: ResultFeedback,
  now: IsoDateTime = feedback.createdAt,
): FeedbackLesson[] {
  const lessons = existing.map((lesson) => structuredClone(lesson));
  for (const assessment of feedback.assessments) {
    if (
      !assessment.lesson ||
      assessment.outcome === "not-applicable" ||
      !assessment.lesson.statement.trim()
    ) {
      continue;
    }
    for (const scope of resolveScopes(
      assessment.lesson.scopes,
      feedback,
    )) {
      const statement = assessment.lesson.statement.trim();
      const key = lessonKey(assessment.criterion, statement, scope);
      const current = lessons.find(
        (lesson) =>
          lessonKey(lesson.criterion, lesson.statement, lesson.scope) === key,
      );
      if (current) {
        if (current.sourceFeedbackIds.includes(feedback.id)) continue;
        addObservation(current, assessment.outcome, feedback.id, now);
      } else {
        const successes = assessment.outcome === "success" ? 1 : 0;
        const failures = assessment.outcome === "failure" ? 1 : 0;
        lessons.push({
          id: `lesson-${hashString(key)}`,
          criterion: assessment.criterion,
          statement,
          scope,
          successes,
          failures,
          confidence: confidence(successes, failures),
          sourceFeedbackIds: [feedback.id],
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }
  return lessons.sort((left, right) => {
    const scopeOrder = scopeKey(left.scope).localeCompare(
      scopeKey(right.scope),
    );
    return (
      scopeOrder ||
      left.criterion.localeCompare(right.criterion) ||
      left.statement.localeCompare(right.statement)
    );
  });
}

export function confidenceLabel(
  successes: number,
  failures: number,
): ConfidenceLabel {
  return confidence(successes, failures).label;
}

function resolveScopes(
  kinds: readonly LessonScopeKind[],
  feedback: ResultFeedback,
): LessonScope[] {
  const scopes: LessonScope[] = [];
  for (const kind of [...new Set(kinds)]) {
    if (kind === "global") {
      scopes.push({ kind: "global" });
    } else if (kind === "project" && feedback.context.projectId) {
      scopes.push({
        kind: "project",
        projectId: feedback.context.projectId,
      });
    } else if (kind === "preset") {
      scopes.push(
        ...feedback.context.presetIds.map((presetId) => ({
          kind: "preset" as const,
          presetId,
        })),
      );
    } else if (kind === "model" && feedback.context.modelAdapter) {
      scopes.push({
        kind: "model",
        adapterId: feedback.context.modelAdapter.adapterId,
        modelId: feedback.context.modelAdapter.modelId,
      });
    }
  }
  return uniqueScopes(scopes);
}

function addObservation(
  lesson: FeedbackLesson,
  outcome: FeedbackOutcome,
  feedbackId: string,
  now: IsoDateTime,
): void {
  if (outcome === "success") lesson.successes += 1;
  if (outcome === "failure") lesson.failures += 1;
  lesson.sourceFeedbackIds.push(feedbackId);
  lesson.confidence = confidence(lesson.successes, lesson.failures);
  lesson.updatedAt = now;
}

function confidence(successes: number, failures: number): LessonConfidence {
  const observations = successes + failures;
  const consistency =
    observations === 0 ? 0 : Math.max(successes, failures) / observations;
  let label: ConfidenceLabel = "low";
  if (observations >= 5 && consistency >= 0.8) {
    label = "high";
  } else if (observations >= 3 && consistency >= 2 / 3) {
    label = "medium";
  }
  return {
    label,
    score: round(consistency * Math.min(observations / 5, 1)),
    observations,
    consistency: round(consistency),
  };
}

function lessonKey(
  criterion: string,
  statement: string,
  scope: LessonScope,
): string {
  return `${scopeKey(scope)}|${criterion}|${statement.trim().toLowerCase()}`;
}

function scopeKey(scope: LessonScope): string {
  if (scope.kind === "global") return "global";
  if (scope.kind === "project") return `project:${scope.projectId}`;
  if (scope.kind === "preset") return `preset:${scope.presetId}`;
  return `model:${scope.adapterId}:${scope.modelId ?? ""}`;
}

function uniqueScopes(scopes: readonly LessonScope[]): LessonScope[] {
  const seen = new Set<string>();
  return scopes.filter((scope) => {
    const key = scopeKey(scope);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function round(value: number): number {
  return Math.round(value * 1_000) / 1_000;
}
