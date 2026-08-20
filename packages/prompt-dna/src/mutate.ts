import type { JsonValue } from "../../shared-types/src";
import { hasValidationErrors } from "../../validation/src";
import {
  addressContains,
  addressesOverlap,
  mutableAddressRoot,
  parsePath,
  readAddress,
} from "./address";
import type {
  DnaAddress,
  DnaChange,
  DnaPatchOperation,
  DnaValidationIssue,
  MutationResult,
  PromptDNA,
} from "./types";
import { validatePromptDNA } from "./validate";

export interface MutatePromptDNAOptions {
  allowedTargets?: readonly DnaAddress[];
  now?: string;
}

export function mutatePromptDNA(
  dna: PromptDNA,
  operations: readonly DnaPatchOperation[],
  options: MutatePromptDNAOptions = {},
): MutationResult {
  const issues: DnaValidationIssue[] = [];
  const exactLocks = dna.directives.filter(
    (directive) => directive.lock === "exact",
  );

  for (const operation of operations) {
    if (isProtectedIdentityPath(operation.target)) {
      issues.push({
        code: "protected-identity-path",
        severity: "error",
        path: operation.target,
        message: "Stable IDs, kinds, and schema metadata cannot be mutated.",
        source: "schema",
        repairable: false,
      });
    }
    if (
      exactLocks.some((directive) =>
        addressesOverlap(directive.target, operation.target),
      )
    ) {
      issues.push({
        code: "exact-lock-blocked-mutation",
        severity: "error",
        path: operation.target,
        message: "An exact lock prevents this change.",
        source: "compatibility",
        repairable: false,
      });
    }
    if (
      options.allowedTargets &&
      !options.allowedTargets.some((allowed) =>
        addressContains(allowed, operation.target),
      )
    ) {
      issues.push({
        code: "change-only-scope-violation",
        severity: "error",
        path: operation.target,
        message: "The operation falls outside the approved change-only scope.",
        source: "compatibility",
        repairable: false,
      });
    }
  }

  if (hasValidationErrors(issues)) {
    return {
      applied: false,
      dna,
      changes: [],
      issues,
    };
  }

  const next = structuredClone(dna);
  const changes: DnaChange[] = [];
  for (const operation of operations) {
    const before = readAddress(next, operation.target);
    const applied = applyOperation(next, operation);
    if (!applied) {
      issues.push({
        code: "unresolved-mutation-target",
        severity: "error",
        path: operation.target,
        message: "The mutation target or its parent does not exist.",
        source: "schema",
        repairable: true,
      });
      continue;
    }
    const after = readAddress(next, operation.target);
    changes.push({
      target: operation.target,
      before: before.value,
      after: after.value,
    });
  }

  if (hasValidationErrors(issues)) {
    return { applied: false, dna, changes: [], issues };
  }

  next.updatedAt = options.now ?? new Date().toISOString();
  const validation = validatePromptDNA(next);
  issues.push(...validation.issues);
  if (!validation.value || hasValidationErrors(issues)) {
    return { applied: false, dna, changes: [], issues };
  }

  return {
    applied: true,
    dna: validation.value,
    changes,
    issues,
  };
}

function applyOperation(
  dna: PromptDNA,
  operation: DnaPatchOperation,
): boolean {
  const root = mutableAddressRoot(dna, operation.target);
  if (!root) return false;
  const segments = parsePath(operation.target.path);
  if (segments.length === 0) return false;
  let parent: Record<string, unknown> = root;
  for (const segment of segments.slice(0, -1)) {
    const value = parent[segment];
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return false;
    }
    parent = value as Record<string, unknown>;
  }
  const key = segments.at(-1)!;
  if (operation.op === "remove") {
    if (!(key in parent)) return false;
    delete parent[key];
    return true;
  }
  parent[key] = structuredClone(operation.value) as JsonValue;
  return true;
}

function isProtectedIdentityPath(address: DnaAddress): boolean {
  if (address.scope === "document") {
    return (
      address.path === "/id" ||
      address.path === "/schemaVersion" ||
      address.path === "/createdAt" ||
      /^\/(humans|creatures|vehicles)(?:\/|$)/.test(address.path)
    );
  }
  return address.path === "/id" || address.path === "/kind";
}
