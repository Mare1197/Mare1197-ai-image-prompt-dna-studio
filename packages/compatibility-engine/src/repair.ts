import {
  addressKey,
  mutatePromptDNA,
  type DnaPatchOperation,
  type PromptDNA,
} from "../../prompt-dna/src";
import type { JsonValue } from "../../shared-types/src";
import type {
  CompatibilityRepair,
  CompatibilityRepairResult,
  CompatibilityReport,
} from "./types";

export function applyCompatibilityRepairs(
  dna: PromptDNA,
  report: CompatibilityReport,
  repairIds: readonly string[] = report.repairs.map((repair) => repair.id),
  now?: string,
): CompatibilityRepairResult {
  const selected = report.repairs.filter((repair) => repairIds.includes(repair.id));
  const skipped: CompatibilityRepair[] = report.repairs.filter(
    (repair) => !repairIds.includes(repair.id),
  );
  if (selected.length === 0) {
    return {
      applied: true,
      dna,
      appliedRepairs: [],
      skippedRepairs: skipped,
      diagnostics: report.diagnostics,
    };
  }

  const result = mutatePromptDNA(
    dna,
    mergeOperations(selected.map((repair) => repair.operation)),
    { now },
  );
  if (!result.applied) {
    return {
      applied: false,
      dna,
      appliedRepairs: [],
      skippedRepairs: report.repairs,
      diagnostics: report.diagnostics,
    };
  }

  return {
    applied: true,
    dna: result.dna,
    appliedRepairs: selected,
    skippedRepairs: skipped,
    diagnostics: report.diagnostics,
  };
}

function mergeOperations(
  operations: readonly DnaPatchOperation[],
): DnaPatchOperation[] {
  const grouped = new Map<string, DnaPatchOperation>();
  for (const operation of operations) {
    const key = addressKey(operation.target);
    const previous = grouped.get(key);
    if (
      previous?.op === "set" &&
      operation.op === "set" &&
      Array.isArray(previous.value) &&
      Array.isArray(operation.value)
    ) {
      const allowed = new Set(operation.value.map(stableJson));
      grouped.set(key, {
        op: "set",
        target: operation.target,
        value: previous.value.filter((item) => allowed.has(stableJson(item))),
      });
      continue;
    }
    if (
      previous?.op === "set" &&
      previous.value === null
    ) {
      continue;
    }
    grouped.set(key, operation);
  }
  return [...grouped.values()];
}

function stableJson(value: JsonValue): string {
  return JSON.stringify(value);
}
