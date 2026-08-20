import type {
  CreateNextFeedbackBranchOptions,
  FeedbackVariationBranch,
  LinkedFeedbackBranch,
  ResultFeedback,
} from "./types";
import type { PromptDNA } from "../../prompt-dna/src";

export async function createLinkedNextFeedbackBranch<Version>(
  feedback: ResultFeedback,
  parent: PromptDNA,
  options: CreateNextFeedbackBranchOptions<Version>,
): Promise<LinkedFeedbackBranch<Version>> {
  if (feedback.sourceDnaId !== parent.id) {
    throw new Error("Feedback does not belong to the supplied parent Prompt DNA");
  }
  if (!feedback.parentVersionId) {
    throw new Error("A linked feedback branch requires a parent history version");
  }
  if (!feedback.smallestCorrection) {
    throw new Error("Feedback has no applicable correction to branch from");
  }
  const branchName = options.branchName?.trim() || "Feedback";
  const variationNumber = options.variationNumber ?? 1;
  if (!Number.isInteger(variationNumber) || variationNumber < 1) {
    throw new Error("Feedback variation number must be a positive integer");
  }
  const now = options.now ?? new Date().toISOString();
  const correction = feedback.smallestCorrection;
  const variation = await options.variation.create({
    parent: structuredClone(parent),
    id: options.id,
    parentVersionId: feedback.parentVersionId,
    branchName,
    variationNumber,
    axis: correction.axis,
    operations: correction.operations,
    allowedTargets: correction.allowedTargets,
    now,
  });
  assertLinkedVariation(
    variation,
    parent,
    options.id,
    feedback.parentVersionId,
    branchName,
    variationNumber,
  );
  const version = await options.history.append({
    feedback,
    variation,
    parentVersionId: feedback.parentVersionId,
    title: options.title?.trim() || `${branchName} correction`,
    direction: branchName,
    now,
  });
  return { feedback, variation, version };
}

function assertLinkedVariation(
  variation: FeedbackVariationBranch,
  parent: PromptDNA,
  expectedId: PromptDNA["id"],
  parentVersionId: NonNullable<ResultFeedback["parentVersionId"]>,
  branchName: string,
  variationNumber: number,
): void {
  if (
    variation.parentDnaId !== parent.id ||
    variation.parentVersionId !== parentVersionId
  ) {
    throw new Error("Variation boundary returned an unlinked branch");
  }
  if (variation.dna.id !== expectedId) {
    throw new Error("Variation boundary changed the requested child DNA ID");
  }
  if (
    variation.branchName !== branchName ||
    variation.variationNumber !== variationNumber
  ) {
    throw new Error("Variation boundary changed the requested branch identity");
  }
  if (
    variation.dna.variation?.parentDnaId !== parent.id ||
    variation.dna.variation.parentVersionId !== parentVersionId
  ) {
    throw new Error("Variation Prompt DNA is missing parent lineage");
  }
  if (variation.changed.length === 0) {
    throw new Error("Variation boundary returned a branch with no changes");
  }
}
