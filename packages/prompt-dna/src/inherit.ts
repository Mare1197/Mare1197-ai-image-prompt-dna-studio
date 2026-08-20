import type {
  PromptDNAId,
  PromptVersionId,
} from "../../shared-types/src";
import { mutatePromptDNA } from "./mutate";
import type {
  DnaPatchOperation,
  MutationResult,
  PromptDNA,
} from "./types";

export interface InheritPromptDNAOptions {
  id: PromptDNAId;
  parentVersionId?: PromptVersionId | null;
  branchName: string;
  variationNumber: number;
  operations: readonly DnaPatchOperation[];
  now?: string;
}

export function inheritPromptDNA(
  parent: PromptDNA,
  options: InheritPromptDNAOptions,
): MutationResult {
  const now = options.now ?? new Date().toISOString();
  const child = structuredClone(parent);
  child.id = options.id;
  child.activeVersionId = null;
  child.createdAt = now;
  child.updatedAt = now;

  const result = mutatePromptDNA(child, options.operations, { now });
  if (!result.applied) return result;

  const locked = result.dna.directives
    .filter((directive) => directive.lock !== "none")
    .map((directive) => directive.target);
  const preserved = result.dna.directives
    .filter((directive) => directive.change === "preserve")
    .map((directive) => directive.target);

  return {
    ...result,
    dna: {
      ...result.dna,
      variation: {
        parentDnaId: parent.id,
        parentVersionId: options.parentVersionId ?? parent.activeVersionId,
        branchName: options.branchName,
        variationNumber: options.variationNumber,
        changed: result.changes.map((change) => change.target),
        preserved,
        locked,
      },
    },
  };
}
