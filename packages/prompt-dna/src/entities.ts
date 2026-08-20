import { hasValidationErrors } from "../../validation/src";
import { addressesOverlap } from "./address";
import type {
  CreatureSubjectDNA,
  DnaAddress,
  DnaValidationIssue,
  HumanSubjectDNA,
  MutationResult,
  PromptDNA,
  VehicleDNA,
} from "./types";
import { validatePromptDNA } from "./validate";

type DnaEntity = HumanSubjectDNA | CreatureSubjectDNA | VehicleDNA;
type EntityScope = "human" | "creature" | "vehicle";

export function addDnaEntity(
  dna: PromptDNA,
  scope: EntityScope,
  entity: DnaEntity,
  now = new Date().toISOString(),
): MutationResult {
  if (!entityMatchesScope(scope, entity)) {
    return failure(dna, {
      code: "entity-scope-mismatch",
      severity: "error",
      path: null,
      message: `A ${scope} operation received a different entity kind.`,
      source: "schema",
      repairable: false,
    });
  }

  const collection = collectionFor(dna, scope);
  if (collection.some((candidate) => candidate.id === entity.id)) {
    return failure(dna, {
      code: "duplicate-id",
      severity: "error",
      path: `/${scope}s`,
      message: `Entity ID "${entity.id}" already exists.`,
      source: "schema",
      repairable: true,
    });
  }

  const next = structuredClone(dna);
  const nextCollection = collectionFor(next, scope);
  nextCollection.push(structuredClone(entity) as never);
  next.updatedAt = now;
  const validation = validatePromptDNA(next);
  if (!validation.value || hasValidationErrors(validation.issues)) {
    return {
      applied: false,
      dna,
      changes: [],
      issues: validation.issues,
    };
  }
  const target = entityRootAddress(scope, entity.id);
  return {
    applied: true,
    dna: validation.value,
    changes: [
      {
        target,
        before: undefined,
        after: structuredClone(entity) as never,
      },
    ],
    issues: validation.issues,
  };
}

export function removeDnaEntity(
  dna: PromptDNA,
  scope: EntityScope,
  id: string,
  now = new Date().toISOString(),
): MutationResult {
  const target = entityRootAddress(scope, id);
  const collection = collectionFor(dna, scope);
  const entity = collection.find((candidate) => candidate.id === id);
  if (!entity) {
    return failure(dna, {
      code: "missing-entity",
      severity: "error",
      path: target,
      message: `The ${scope} entity does not exist.`,
      source: "schema",
      repairable: true,
    });
  }

  const dependencyExists =
    dna.directives.some((item) => addressesOverlap(item.target, target)) ||
    dna.requestedChanges.some((item) =>
      item.scope.some((address) => addressesOverlap(address, target)),
    ) ||
    dna.exclusions.some(
      (item) => item.target && addressesOverlap(item.target, target),
    ) ||
    dna.references.some((item) =>
      item.populatedTargets.some((address) => addressesOverlap(address, target)),
    );
  if (dependencyExists) {
    return failure(dna, {
      code: "entity-has-dependent-directives",
      severity: "error",
      path: target,
      message:
        "Remove or retarget locks, changes, exclusions, and reference mappings before removing this entity.",
      source: "compatibility",
      repairable: true,
    });
  }

  const next = structuredClone(dna);
  const nextCollection = collectionFor(next, scope);
  const index = nextCollection.findIndex((candidate) => candidate.id === id);
  nextCollection.splice(index, 1);
  next.updatedAt = now;
  const validation = validatePromptDNA(next);
  if (!validation.value || hasValidationErrors(validation.issues)) {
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
    changes: [
      {
        target,
        before: structuredClone(entity) as never,
        after: undefined,
      },
    ],
    issues: validation.issues,
  };
}

function collectionFor(
  dna: PromptDNA,
  scope: EntityScope,
): Array<HumanSubjectDNA | CreatureSubjectDNA | VehicleDNA> {
  if (scope === "human") return dna.humans;
  if (scope === "creature") return dna.creatures;
  return dna.vehicles;
}

function entityMatchesScope(scope: EntityScope, entity: DnaEntity): boolean {
  if (scope === "human") return "kind" in entity && entity.kind === "human";
  if (scope === "creature") {
    return "kind" in entity && entity.kind === "creature";
  }
  return !("kind" in entity);
}

function entityRootAddress(scope: EntityScope, id: string): DnaAddress {
  return { scope, id: id as never, path: "/" } as DnaAddress;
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
