import type { GenerationStatus } from "./types";

export class InvalidGenerationTransitionError extends Error {
  constructor(current: GenerationStatus, next: GenerationStatus) {
    super(`Cannot transition generation from ${current} to ${next}`);
    this.name = "InvalidGenerationTransitionError";
  }
}

const validTransitions: Record<GenerationStatus, readonly GenerationStatus[]> = {
  draft: ["prepared", "failed", "cancelled"],
  prepared: ["confirming", "failed", "cancelled"],
  confirming: ["submitting", "failed", "cancelled"],
  submitting: ["storing", "failed", "cancelled"],
  storing: ["completed", "failed"],
  completed: [],
  failed: [],
  cancelled: [],
};

export function transitionGenerationStatus(
  current: GenerationStatus,
  next: GenerationStatus,
): GenerationStatus {
  if (!validTransitions[current].includes(next)) {
    throw new InvalidGenerationTransitionError(current, next);
  }

  return next;
}
