import type { JsonValue } from "../../shared-types/src";
import {
  addressContains,
  addressKey,
  parsePath,
  readAddress,
} from "./address";
import type {
  DnaAddress,
  DnaChange,
  DnaDirective,
  DnaValidationIssue,
  ExclusionRule,
  MutationResult,
  PromptDNA,
} from "./types";
import { validatePromptDNA } from "./validate";

export interface DnaTargetState {
  lock: DnaDirective["lock"];
  change: DnaDirective["change"];
  randomization: DnaDirective["randomization"];
  excluded: boolean;
  inherited: boolean;
  targetExists: boolean;
}

export type DnaTargetStatePatch = Partial<
  Pick<
    DnaTargetState,
    "lock" | "change" | "randomization" | "excluded"
  >
>;

export interface ApplyDnaTargetStateOptions {
  now?: string;
  priority?: number;
  reason?: string | null;
  exclusionValue?: string;
}

export interface DnaStateTargetDescriptor {
  key: string;
  address: DnaAddress;
  group: string;
  label: string;
  depth: number;
}

export const DEFAULT_DNA_TARGET_STATE = {
  lock: "none",
  change: "flexible",
  randomization: "disabled",
  excluded: false,
} as const;

/**
 * Reads the effective state at a stable DNA address. Directives and exclusions
 * on an ancestor (including an entity or document root) apply to all nested
 * fields. Exact locks are intentionally strongest because mutation enforcement
 * uses the same overlap semantics.
 */
export function readDnaTargetState(
  dna: PromptDNA,
  target: DnaAddress,
): DnaTargetState {
  const targetKey = addressKey(target);
  const applicableDirectives = dna.directives.filter((directive) =>
    addressContains(directive.target, target),
  );
  const closestDirective = [...applicableDirectives].sort(compareSpecificity)[0];
  const exactLock = applicableDirectives.some(
    (directive) => directive.lock === "exact",
  );
  const approximateLock = applicableDirectives.some(
    (directive) => directive.lock === "approximate",
  );
  const applicableExclusions = dna.exclusions.filter(
    (exclusion) =>
      exclusion.target && addressContains(exclusion.target, target),
  );
  const inherited =
    applicableDirectives.some(
      (directive) => addressKey(directive.target) !== targetKey,
    ) ||
    applicableExclusions.some(
      (exclusion) =>
        exclusion.target && addressKey(exclusion.target) !== targetKey,
    );

  return {
    lock: exactLock
      ? "exact"
      : approximateLock
        ? "approximate"
        : (closestDirective?.lock ?? DEFAULT_DNA_TARGET_STATE.lock),
    change:
      closestDirective?.change ?? DEFAULT_DNA_TARGET_STATE.change,
    randomization:
      closestDirective?.randomization ??
      DEFAULT_DNA_TARGET_STATE.randomization,
    excluded: applicableExclusions.length > 0,
    inherited,
    targetExists: readAddress(dna, target).found,
  };
}

/**
 * Applies state metadata without changing the addressed DNA value. This is a
 * dedicated metadata mutation so an exact lock can still be reviewed or
 * deliberately removed, including an exact lock at the document root.
 */
export function applyDnaTargetState(
  dna: PromptDNA,
  target: DnaAddress,
  patch: DnaTargetStatePatch,
  options: ApplyDnaTargetStateOptions = {},
): MutationResult {
  const targetIssue = validateStateTarget(dna, target);
  if (targetIssue) return failure(dna, targetIssue);

  const next = structuredClone(dna);
  const key = addressKey(target);
  const currentDirective = next.directives.find(
    (directive) => addressKey(directive.target) === key,
  );
  const nextDirectiveState = {
    lock:
      patch.lock ??
      currentDirective?.lock ??
      DEFAULT_DNA_TARGET_STATE.lock,
    change:
      patch.change ??
      currentDirective?.change ??
      DEFAULT_DNA_TARGET_STATE.change,
    randomization:
      patch.randomization ??
      currentDirective?.randomization ??
      DEFAULT_DNA_TARGET_STATE.randomization,
  };

  next.directives = next.directives.filter(
    (directive) => addressKey(directive.target) !== key,
  );
  if (!isDefaultDirectiveState(nextDirectiveState)) {
    next.directives.push({
      id: currentDirective?.id ?? metadataId("directive", key),
      target: structuredClone(target),
      ...nextDirectiveState,
      priority: options.priority ?? currentDirective?.priority ?? 50,
      expectedValueHash: currentDirective?.expectedValueHash ?? null,
      reason:
        options.reason ??
        currentDirective?.reason ??
        "Set through Prompt DNA state controls.",
    });
  }

  if (patch.excluded !== undefined) {
    const currentUserExclusion = next.exclusions.find(
      (exclusion) =>
        exclusion.target &&
        addressKey(exclusion.target) === key &&
        exclusion.source === "user" &&
        !exclusion.hard,
    );
    next.exclusions = next.exclusions.filter(
      (exclusion) =>
        !(
          exclusion.target &&
          addressKey(exclusion.target) === key &&
          exclusion.source === "user" &&
          !exclusion.hard
        ),
    );
    if (patch.excluded && !hasDirectExclusion(next.exclusions, target)) {
      const value =
        options.exclusionValue?.trim() || humanizeAddress(target);
      next.exclusions.push({
        id:
          currentUserExclusion?.id ?? metadataId("exclusion", key),
        target: structuredClone(target),
        kind: "property",
        value,
        source: "user",
        hard: false,
      });
    }
  }

  next.updatedAt = options.now ?? new Date().toISOString();
  const validation = validatePromptDNA(next);
  if (
    !validation.value ||
    validation.issues.some((issue) => issue.severity === "error")
  ) {
    return {
      applied: false,
      dna,
      changes: [],
      issues: validation.issues,
    };
  }

  return {
    applied: true,
    dna: validation.value,
    changes: metadataChanges(dna, validation.value),
    issues: validation.issues,
  };
}

export function listPopulatedDnaStateTargets(
  dna: PromptDNA,
): DnaStateTargetDescriptor[] {
  const targets: DnaStateTargetDescriptor[] = [];
  addDescriptor(
    targets,
    { scope: "document", path: "/" },
    "Document",
    "Entire DNA document",
  );

  const documentFields: Array<[keyof PromptDNA, string]> = [
    ["goal", "Goal"],
    ["originalPrompt", "Original prompt"],
    ["environment", "Environment"],
    ["camera", "Camera"],
    ["composition", "Composition"],
    ["lighting", "Lighting"],
    ["palette", "Palette"],
    ["mood", "Mood"],
    ["styles", "Styles"],
    ["effects", "Effects"],
    ["materials", "Materials"],
    ["references", "References"],
    ["positiveReframing", "Positive reframing"],
    ["modelAdapter", "Model adapter"],
    ["outputSettings", "Output settings"],
  ];
  for (const [field, label] of documentFields) {
    const value = dna[field];
    if (!isPopulated(value)) continue;
    visitValue(
      targets,
      value,
      { scope: "document", path: `/${field}` },
      "Document",
      label,
    );
  }

  for (const human of dna.humans) {
    visitEntity(
      targets,
      human,
      {
        scope: "human",
        id: human.id,
        path: "/",
      },
      `Human · ${human.identity.name || human.identity.description || human.id}`,
      "Entire human",
    );
  }
  for (const creature of dna.creatures) {
    visitEntity(
      targets,
      creature,
      {
        scope: "creature",
        id: creature.id,
        path: "/",
      },
      `Creature · ${
        creature.identity.name || creature.identity.creatureType || creature.id
      }`,
      "Entire creature",
    );
  }
  for (const vehicle of dna.vehicles) {
    const vehicleName =
      `${vehicle.baseVehicle.manufacturer} ${vehicle.baseVehicle.model}`.trim();
    visitEntity(
      targets,
      vehicle,
      {
        scope: "vehicle",
        id: vehicle.id,
        path: "/",
      },
      `Vehicle · ${vehicleName || vehicle.id}`,
      "Entire vehicle",
    );
  }
  return targets;
}

function visitEntity(
  targets: DnaStateTargetDescriptor[],
  entity: object,
  root: Exclude<DnaAddress, { scope: "document" }>,
  group: string,
  rootLabel: string,
): void {
  addDescriptor(targets, root, group, rootLabel);
  for (const [key, value] of Object.entries(entity)) {
    if (key === "id" || key === "kind" || !isPopulated(value)) continue;
    visitValue(
      targets,
      value,
      { ...root, path: `/${escapeSegment(key)}` },
      group,
      humanizeSegment(key),
    );
  }
}

function visitValue(
  targets: DnaStateTargetDescriptor[],
  value: unknown,
  address: DnaAddress,
  group: string,
  label: string,
): void {
  addDescriptor(targets, address, group, label);
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (!isPopulated(child)) continue;
    visitValue(
      targets,
      child,
      {
        ...address,
        path: `${address.path}/${escapeSegment(key)}`,
      } as DnaAddress,
      group,
      humanizeSegment(key),
    );
  }
}

function addDescriptor(
  targets: DnaStateTargetDescriptor[],
  address: DnaAddress,
  group: string,
  label: string,
): void {
  targets.push({
    key: addressKey(address),
    address,
    group,
    label,
    depth: parsePath(address.path).length,
  });
}

function isPopulated(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") {
    return Object.values(value).some(isPopulated);
  }
  return true;
}

function compareSpecificity(left: DnaDirective, right: DnaDirective): number {
  const depthDifference =
    parsePath(right.target.path).length - parsePath(left.target.path).length;
  return depthDifference || right.priority - left.priority;
}

function isDefaultDirectiveState(
  state: Pick<DnaTargetState, "lock" | "change" | "randomization">,
): boolean {
  return (
    state.lock === DEFAULT_DNA_TARGET_STATE.lock &&
    state.change === DEFAULT_DNA_TARGET_STATE.change &&
    state.randomization === DEFAULT_DNA_TARGET_STATE.randomization
  );
}

function validateStateTarget(
  dna: PromptDNA,
  target: DnaAddress,
): DnaValidationIssue | null {
  if (
    target.scope === "document" &&
    /^\/(humans|creatures|vehicles)(?:\/|$)/.test(target.path)
  ) {
    return {
      code: "unstable-entity-address",
      severity: "error",
      path: target,
      message:
        "Humans, creatures, and vehicles must be addressed by stable entity ID.",
      source: "schema",
      repairable: true,
    };
  }
  if (!readAddress(dna, target).found) {
    return {
      code: "unresolved-dna-address",
      severity: "error",
      path: target,
      message: "The state target points to a missing entity or field.",
      source: "schema",
      repairable: true,
    };
  }
  return null;
}

function hasDirectExclusion(
  exclusions: readonly ExclusionRule[],
  target: DnaAddress,
): boolean {
  const key = addressKey(target);
  return exclusions.some(
    (exclusion) =>
      exclusion.target && addressKey(exclusion.target) === key,
  );
}

function metadataChanges(before: PromptDNA, after: PromptDNA): DnaChange[] {
  const changes: DnaChange[] = [];
  if (JSON.stringify(before.directives) !== JSON.stringify(after.directives)) {
    changes.push({
      target: { scope: "document", path: "/directives" },
      before: toJson(before.directives),
      after: toJson(after.directives),
    });
  }
  if (JSON.stringify(before.exclusions) !== JSON.stringify(after.exclusions)) {
    changes.push({
      target: { scope: "document", path: "/exclusions" },
      before: toJson(before.exclusions),
      after: toJson(after.exclusions),
    });
  }
  return changes;
}

function metadataId(kind: "directive" | "exclusion", key: string): string {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const readable = key
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 180);
  return `${kind}:${readable || "root"}:${(hash >>> 0).toString(16)}`;
}

function humanizeAddress(target: DnaAddress): string {
  const scope =
    target.scope === "document"
      ? "document"
      : `${target.scope} ${target.id}`;
  const path = parsePath(target.path).map(humanizeSegment).join(" / ");
  return path ? `${scope} ${path}` : `entire ${scope}`;
}

function humanizeSegment(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .replace(/^./, (character) => character.toUpperCase());
}

function escapeSegment(value: string): string {
  return value.replace(/~/g, "~0").replace(/\//g, "~1");
}

function toJson(value: unknown): JsonValue {
  return structuredClone(value) as JsonValue;
}

function failure(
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
