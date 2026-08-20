import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import {
  analyzeCompatibility,
  applyCompatibilityRepairs,
  type CompatibilityReport,
} from "../../compatibility-engine/src";
import {
  composePrompt,
  PromptCompositionBlockedError,
  type PromptComposition,
} from "../../prompt-composer/src";
import type { PromptDNA } from "../../prompt-dna/src";

export type PromptQualityCategory =
  | "goal"
  | "subjects"
  | "scene"
  | "camera-light"
  | "visual-hierarchy"
  | "constraints";

export interface PromptQualityIssue {
  id: string;
  category: PromptQualityCategory;
  severity: "info" | "warning" | "error";
  message: string;
  repair: string;
}

export interface PromptQualityReport {
  score: number;
  categoryScores: Record<PromptQualityCategory, number>;
  issues: PromptQualityIssue[];
  compatibility: CompatibilityReport;
  composition: PromptComposition | null;
  ready: boolean;
}

export function lintAndScorePrompt(
  dna: PromptDNA,
  bankEntries: readonly BankEntry[] = [],
): PromptQualityReport {
  const compatibility = analyzeCompatibility(dna, { bankEntries });
  const issues: PromptQualityIssue[] = [];
  const scores: Record<PromptQualityCategory, number> = {
    goal: 100,
    subjects: 100,
    scene: 100,
    "camera-light": 100,
    "visual-hierarchy": 100,
    constraints: 100,
  };
  penalize(
    !dna.goal.title.trim() || !dna.goal.intent.trim(),
    "goal",
    45,
    "Goal title and intent should both be explicit.",
    "Add a concise purpose and intended visual outcome.",
  );
  penalize(
    dna.humans.length + dna.creatures.length + dna.vehicles.length === 0,
    "subjects",
    70,
    "The prompt has no structured subject.",
    "Add at least one human, creature, or vehicle subject.",
  );
  penalize(
    dna.environment === null,
    "scene",
    35,
    "Environment direction is missing.",
    "Add a coherent location or environment description.",
  );
  penalize(
    dna.camera === null || dna.lighting === null,
    "camera-light",
    35,
    "Camera or lighting direction is incomplete.",
    "Specify one camera hierarchy and one lighting system.",
  );
  penalize(
    dna.styles.length === 0,
    "visual-hierarchy",
    20,
    "No visual style hierarchy is selected.",
    "Choose a primary style and optional supporting/accent styles.",
  );
  penalize(
    dna.directives.some((directive) => directive.lock !== "none") &&
      dna.positiveReframing.every((record) => record.status !== "accepted"),
    "constraints",
    15,
    "Locks are present without accepted positive constraint language.",
    "Accept direct positive reframing for critical preservation rules.",
  );
  for (const diagnostic of compatibility.diagnostics) {
    scores.constraints = Math.max(
      0,
      scores.constraints - (diagnostic.severity === "error" ? 35 : 15),
    );
    issues.push({
      id: diagnostic.id,
      category: "constraints",
      severity: diagnostic.severity,
      message: diagnostic.message,
      repair: diagnostic.explanation,
    });
  }

  let composition: PromptComposition | null = null;
  if (compatibility.diagnostics.length === 0) {
    try {
      composition = composePrompt(dna, { bankEntries });
    } catch (error) {
      if (!(error instanceof PromptCompositionBlockedError)) throw error;
    }
  }
  const score = Math.round(
    Object.values(scores).reduce((sum, value) => sum + value, 0) /
      Object.values(scores).length,
  );
  return {
    score,
    categoryScores: scores,
    issues,
    compatibility,
    composition,
    ready:
      composition !== null &&
      !issues.some((issue) => issue.severity === "error"),
  };

  function penalize(
    condition: boolean,
    category: PromptQualityCategory,
    points: number,
    message: string,
    repair: string,
  ) {
    if (!condition) return;
    scores[category] = Math.max(0, scores[category] - points);
    issues.push({
      id: `quality:${category}:${issues.length + 1}`,
      category,
      severity: points >= 45 ? "error" : "warning",
      message,
      repair,
    });
  }
}

export function repairPromptQuality(
  dna: PromptDNA,
  report: PromptQualityReport,
  repairIds?: readonly string[],
  now?: string,
) {
  return applyCompatibilityRepairs(
    dna,
    report.compatibility,
    repairIds,
    now,
  );
}

