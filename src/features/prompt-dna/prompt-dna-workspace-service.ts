import {
  analyzeCompatibility,
  type CompatibilityReport,
} from "../../../packages/compatibility-engine/src";
import {
  type PromptComposition,
  PromptCompositionBlockedError,
  PromptCompositionSafetyError,
} from "../../../packages/prompt-composer/src";
import {
  addressKey,
  addressesOverlap,
  applyDnaTargetState,
  createPromptDNAFromRoughInput,
  mutatePromptDNA,
  readAddress,
  readDnaTargetState,
  type DnaAddress,
  type DnaDirective,
  type DnaValidationIssue,
  type ExclusionRule,
  type MutationResult,
  type PromptDNA,
  type PositiveReframeRecord,
  validatePromptDNA,
} from "../../../packages/prompt-dna/src";
import {
  lintAndScorePrompt,
  type PromptQualityIssue,
  type PromptQualityReport,
} from "../../../packages/prompt-quality/src";
import {
  createPositiveReframing,
  type PositiveReframingResult,
} from "../../../packages/positive-reframing/src";
import type {
  DefaultVariationCandidates,
} from "../../../packages/variation-engine/src";
import type {
  JsonValue,
  PromptDNAId,
} from "../../../packages/shared-types/src";

export type EditableDnaFieldKey =
  | "goal-title"
  | "goal-intent"
  | "environment"
  | "camera-description"
  | "camera-lens"
  | "camera-angle"
  | "lighting-description"
  | "lighting-direction"
  | "lighting-contrast";

export interface EditableDnaField {
  key: EditableDnaFieldKey;
  label: string;
  section: "Goal" | "Environment" | "Camera" | "Lighting";
  multiline: boolean;
}

export const EDITABLE_DNA_FIELDS: readonly EditableDnaField[] = [
  {
    key: "goal-title",
    label: "Goal title",
    section: "Goal",
    multiline: false,
  },
  {
    key: "goal-intent",
    label: "Goal intent",
    section: "Goal",
    multiline: true,
  },
  {
    key: "environment",
    label: "Environment direction",
    section: "Environment",
    multiline: true,
  },
  {
    key: "camera-description",
    label: "Camera direction",
    section: "Camera",
    multiline: true,
  },
  {
    key: "camera-lens",
    label: "Lens",
    section: "Camera",
    multiline: false,
  },
  {
    key: "camera-angle",
    label: "Camera angle",
    section: "Camera",
    multiline: false,
  },
  {
    key: "lighting-description",
    label: "Lighting direction",
    section: "Lighting",
    multiline: true,
  },
  {
    key: "lighting-direction",
    label: "Light position",
    section: "Lighting",
    multiline: false,
  },
  {
    key: "lighting-contrast",
    label: "Lighting contrast",
    section: "Lighting",
    multiline: false,
  },
] as const;

export interface DnaFieldState {
  lock: DnaDirective["lock"];
  change: DnaDirective["change"];
  randomization: DnaDirective["randomization"];
  excluded: boolean;
}

export interface WorkspaceIssue {
  id: string;
  severity: "info" | "warning" | "error";
  message: string;
  repair: string | null;
  source: "validation" | "quality" | "composition";
}

export interface PromptDnaWorkspaceDerivation {
  composition: PromptComposition | null;
  cleanPrompt: string;
  quality: PromptQualityReport | null;
  compatibility: CompatibilityReport;
  issues: WorkspaceIssue[];
  positiveReframing: PositiveReframingResult;
}

export function buildWorkspaceDna(roughInput: string, now?: string): PromptDNA {
  return createPromptDNAFromRoughInput(roughInput, { now });
}

export function getEditableFieldValue(
  dna: PromptDNA,
  key: EditableDnaFieldKey,
): string {
  switch (key) {
    case "goal-title":
      return dna.goal.title;
    case "goal-intent":
      return dna.goal.intent;
    case "environment":
      return dna.environment?.description ?? "";
    case "camera-description":
      return dna.camera?.description ?? "";
    case "camera-lens":
      return dna.camera?.lens ?? "";
    case "camera-angle":
      return dna.camera?.angle ?? "";
    case "lighting-description":
      return dna.lighting?.description ?? "";
    case "lighting-direction":
      return dna.lighting?.direction ?? "";
    case "lighting-contrast":
      return dna.lighting?.contrast ?? "";
  }
}

export function getEditableFieldAddress(
  key: EditableDnaFieldKey,
): DnaAddress {
  const pathByKey: Record<EditableDnaFieldKey, DnaAddress["path"]> = {
    "goal-title": "/goal/title",
    "goal-intent": "/goal/intent",
    environment: "/environment/description",
    "camera-description": "/camera/description",
    "camera-lens": "/camera/lens",
    "camera-angle": "/camera/angle",
    "lighting-description": "/lighting/description",
    "lighting-direction": "/lighting/direction",
    "lighting-contrast": "/lighting/contrast",
  };
  return { scope: "document", path: pathByKey[key] };
}

export function updateEditableField(
  dna: PromptDNA,
  key: EditableDnaFieldKey,
  value: string,
  now?: string,
): MutationResult {
  const prepared = ensureFieldContainer(dna, key, now);
  if (!prepared.applied) return prepared;
  const target = getEditableFieldAddress(key);
  const normalized = value.trim() || null;
  return mutatePromptDNA(
    prepared.dna,
    [{ op: "set", target, value: normalized }],
    { now },
  );
}

export function getFieldState(
  dna: PromptDNA,
  key: EditableDnaFieldKey,
): DnaFieldState {
  const target = getEditableFieldAddress(key);
  const state = readDnaTargetState(dna, target);
  return {
    lock: state.lock,
    change: state.change,
    randomization: state.randomization,
    excluded: state.excluded,
  };
}

export function setFieldDirectiveState(
  dna: PromptDNA,
  key: EditableDnaFieldKey,
  changes: Partial<
    Pick<DnaFieldState, "lock" | "change" | "randomization">
  >,
  now?: string,
): MutationResult {
  const prepared = ensureFieldContainer(dna, key, now);
  if (!prepared.applied) return prepared;
  const target = getEditableFieldAddress(key);
  return applyDnaTargetState(
    prepared.dna,
    target,
    changes,
    {
      now,
      reason: "Set in the Prompt DNA workspace.",
    },
  );
}

export function setFieldExcluded(
  dna: PromptDNA,
  key: EditableDnaFieldKey,
  excluded: boolean,
  now?: string,
): MutationResult {
  const prepared = ensureFieldContainer(dna, key, now);
  if (!prepared.applied) return prepared;
  const target = getEditableFieldAddress(key);
  const field = EDITABLE_DNA_FIELDS.find((candidate) => candidate.key === key)!;
  return applyDnaTargetState(
    prepared.dna,
    target,
    { excluded },
    { now, exclusionValue: field.label },
  );
}

export function addGlobalExclusion(
  dna: PromptDNA,
  value: string,
  now?: string,
): MutationResult {
  const normalized = value.trim();
  if (!normalized) {
    return mutationFailure(dna, {
      code: "empty-exclusion",
      severity: "error",
      path: "/exclusions",
      message: "Enter a term or property to exclude.",
      source: "schema",
      repairable: true,
    });
  }
  const exclusions = [
    ...dna.exclusions,
    {
      id: `exclusion:term:${stableSlug(normalized)}:${dna.exclusions.length + 1}`,
      target: null,
      kind: "term",
      value: normalized,
      source: "user",
      hard: false,
    } satisfies ExclusionRule,
  ];
  return replaceExclusions(dna, exclusions, now);
}

export function removeExclusion(
  dna: PromptDNA,
  exclusionId: string,
  now?: string,
): MutationResult {
  return replaceExclusions(
    dna,
    dna.exclusions.filter((candidate) => candidate.id !== exclusionId),
    now,
  );
}

export function acceptPositiveReframing(
  dna: PromptDNA,
  record: PositiveReframeRecord,
  now?: string,
): MutationResult {
  const records = dna.positiveReframing.filter(
    (candidate) => candidate.id !== record.id,
  );
  records.push({ ...record, status: "accepted" });
  return mutatePromptDNA(
    dna,
    [
      {
        op: "set",
        target: { scope: "document", path: "/positiveReframing" },
        value: toJson(records),
      },
    ],
    { now },
  );
}

export function derivePromptDnaWorkspace(
  dna: PromptDNA,
): PromptDnaWorkspaceDerivation {
  const validation = validatePromptDNA(dna);
  const compatibility = analyzeCompatibility(dna);
  const validationIssues = validation.issues.map(toWorkspaceValidationIssue);
  let quality: PromptQualityReport | null = null;
  let composition: PromptComposition | null = null;
  const issues: WorkspaceIssue[] = [...validationIssues];

  if (validation.value && !hasErrors(validation.issues)) {
    try {
      quality = lintAndScorePrompt(validation.value);
      composition = quality.composition;
      issues.push(...quality.issues.map(toWorkspaceQualityIssue));
    } catch (error) {
      if (
        error instanceof PromptCompositionSafetyError ||
        error instanceof PromptCompositionBlockedError
      ) {
        issues.push({
          id: "composition:blocked",
          severity: "error",
          message: error.message,
          repair:
            "Review the highlighted DNA fields and compatibility constraints.",
          source: "composition",
        });
      } else {
        throw error;
      }
    }
  }

  return {
    composition,
    cleanPrompt: composition?.cleanRenderPrompt ?? "",
    quality,
    compatibility,
    issues: deduplicateIssues(issues),
    positiveReframing: createPositiveReframing(dna, compatibility),
  };
}

export function createDefaultVariationCandidates(
  parent: PromptDNA,
): DefaultVariationCandidates {
  const documentTarget = (
    path: DnaAddress["path"],
  ): DnaAddress => ({ scope: "document", path });
  const mood = {
    entryId: parent.mood?.entryId ?? null,
    description: variationCue(
      parent.mood?.description,
      "cinematic atmosphere with layered depth and deliberate tension",
    ),
    details: parent.mood?.details ?? [],
  };
  const composition = {
    entryId: parent.composition?.entryId ?? null,
    description: variationCue(
      parent.composition?.description,
      "polished editorial composition with disciplined negative space",
    ),
    details: parent.composition?.details ?? [],
    framing: variationCue(
      parent.composition?.framing,
      "editorial full-frame balance",
    ),
  };
  const camera = {
    entryId: parent.camera?.entryId ?? null,
    description: variationCue(
      parent.camera?.description,
      "dynamic observational camera language",
    ),
    details: parent.camera?.details ?? [],
    lens: variationCue(parent.camera?.lens, "35mm environmental lens"),
    angle: variationCue(parent.camera?.angle, "subtle low-angle viewpoint"),
  };
  const lighting = {
    entryId: parent.lighting?.entryId ?? null,
    description: variationCue(
      parent.lighting?.description,
      "sculpted directional key light with controlled falloff",
    ),
    details: parent.lighting?.details ?? [],
    direction: variationCue(
      parent.lighting?.direction,
      "three-quarter side light",
    ),
    contrast: variationCue(
      parent.lighting?.contrast,
      "crisp cinematic contrast",
    ),
  };
  const environment = {
    entryId: parent.environment?.entryId ?? null,
    description: variationCue(
      parent.environment?.description,
      "imaginative environmental details with a coherent physical setting",
    ),
    details: [
      ...(parent.environment?.details ?? []),
      "one unexpected but visually coherent storytelling detail",
    ],
  };

  return {
    Cinematic: candidate("cinematic", [
      parent.mood
        ? {
            path: "/mood/description",
            value: mood.description,
          }
        : { path: "/mood", value: mood },
      parent.lighting
        ? {
            path: "/lighting/description",
            value: variationCue(
              parent.lighting.description,
              "cinematic motivated light with atmospheric depth",
            ),
          }
        : { path: "/lighting", value: lighting },
    ]),
    Editorial: candidate("editorial", [
      parent.composition
        ? {
            path: "/composition/framing",
            value: composition.framing,
          }
        : { path: "/composition", value: composition },
      parent.camera
        ? { path: "/camera/lens", value: "50mm editorial perspective" }
        : { path: "/camera", value: camera },
    ]),
    Camera: candidate("camera", [
      parent.camera
        ? { path: "/camera/angle", value: camera.angle }
        : { path: "/camera", value: camera },
      parent.composition
        ? {
            path: "/composition/description",
            value: variationCue(
              parent.composition.description,
              "camera-led spatial composition",
            ),
          }
        : { path: "/composition", value: composition },
    ]),
    Lighting: candidate("lighting", [
      parent.lighting
        ? { path: "/lighting/contrast", value: lighting.contrast }
        : { path: "/lighting", value: lighting },
      parent.mood
        ? {
            path: "/mood/description",
            value: variationCue(
              parent.mood.description,
              "mood shaped by precise directional light",
            ),
          }
        : { path: "/mood", value: mood },
    ]),
    Creative: candidate("creative", [
      parent.environment
        ? {
            path: "/environment/description",
            value: environment.description,
          }
        : { path: "/environment", value: environment },
      parent.mood
        ? {
            path: "/mood/description",
            value: variationCue(
              parent.mood.description,
              "unexpected but coherent visual storytelling",
            ),
          }
        : { path: "/mood", value: mood },
    ]),
  };

  function candidate(
    branch: string,
    options: Array<{ path: DnaAddress["path"]; value: JsonValue }>,
  ) {
    const selected = options.find(({ path }) => {
      const target = documentTarget(path);
      return !parent.directives.some(
        (directive) =>
          directive.lock === "exact" &&
          addressesOverlap(directive.target, target),
      );
    });
    if (!selected) {
      throw new Error(
        `${branch} variation is unavailable because every supported target is exact-locked.`,
      );
    }
    const target = documentTarget(selected.path);
    return {
      id: `dna-${branch}-${crypto.randomUUID()}` as PromptDNAId,
      operations: [{ op: "set" as const, target, value: selected.value }],
      allowedTargets: [target],
    };
  }
}

function ensureFieldContainer(
  dna: PromptDNA,
  key: EditableDnaFieldKey,
  now?: string,
): MutationResult {
  if (key.startsWith("goal-")) {
    return unchangedMutation(dna);
  }
  if (key === "environment" && dna.environment === null) {
    return mutatePromptDNA(
      dna,
      [
        {
          op: "set",
          target: { scope: "document", path: "/environment" },
          value: { entryId: null, description: null, details: [] },
        },
      ],
      { now },
    );
  }
  if (key.startsWith("camera-") && dna.camera === null) {
    return mutatePromptDNA(
      dna,
      [
        {
          op: "set",
          target: { scope: "document", path: "/camera" },
          value: {
            entryId: null,
            description: null,
            details: [],
            lens: null,
            angle: null,
          },
        },
      ],
      { now },
    );
  }
  if (key.startsWith("lighting-") && dna.lighting === null) {
    return mutatePromptDNA(
      dna,
      [
        {
          op: "set",
          target: { scope: "document", path: "/lighting" },
          value: {
            entryId: null,
            description: null,
            details: [],
            direction: null,
            contrast: null,
          },
        },
      ],
      { now },
    );
  }
  return unchangedMutation(dna);
}

function replaceExclusions(
  dna: PromptDNA,
  exclusions: readonly ExclusionRule[],
  now?: string,
): MutationResult {
  return mutatePromptDNA(
    dna,
    [
      {
        op: "set",
        target: { scope: "document", path: "/exclusions" },
        value: toJson(exclusions),
      },
    ],
    { now },
  );
}

function unchangedMutation(dna: PromptDNA): MutationResult {
  return {
    applied: true,
    dna,
    changes: [],
    issues: [],
  };
}

function mutationFailure(
  dna: PromptDNA,
  issue: DnaValidationIssue,
): MutationResult {
  return {
    applied: false,
    dna,
    changes: [],
    issues: [issue],
  };
}

function toWorkspaceValidationIssue(
  issue: DnaValidationIssue,
): WorkspaceIssue {
  return {
    id: `validation:${issue.code}:${formatIssuePath(issue.path)}`,
    severity: issue.severity,
    message: issue.message,
    repair: issue.repairable ? "Correct this field before continuing." : null,
    source: "validation",
  };
}

function toWorkspaceQualityIssue(issue: PromptQualityIssue): WorkspaceIssue {
  return {
    id: issue.id,
    severity: issue.severity,
    message: issue.message,
    repair: issue.repair,
    source: "quality",
  };
}

function deduplicateIssues(issues: readonly WorkspaceIssue[]): WorkspaceIssue[] {
  const seen = new Set<string>();
  return issues.filter((issue) => {
    const key = `${issue.source}:${issue.id}:${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function hasErrors(issues: readonly DnaValidationIssue[]): boolean {
  return issues.some((issue) => issue.severity === "error");
}

function formatIssuePath(path: DnaValidationIssue["path"]): string {
  if (typeof path === "string") return path;
  if (!path) return "document";
  return addressKey(path);
}

function variationCue(value: string | null | undefined, cue: string): string {
  const current = value?.trim() ?? "";
  if (!current) return cue;
  if (!current.toLocaleLowerCase("en").includes(cue.toLocaleLowerCase("en"))) {
    return `${current}; ${cue}`;
  }
  return `${current}; alternate ${cue}`;
}

function stableSlug(value: string): string {
  return (
    value
      .toLocaleLowerCase("en")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "rule"
  );
}

function toJson(value: unknown): JsonValue {
  return structuredClone(value) as JsonValue;
}

export function fieldHasValue(
  dna: PromptDNA,
  key: EditableDnaFieldKey,
): boolean {
  return readAddress(dna, getEditableFieldAddress(key)).found;
}
