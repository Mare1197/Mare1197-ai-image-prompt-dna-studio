import type { GenerationStatus, StoredObjectEvidence } from "./types";

export class InvalidGenerationTransitionError extends Error {
  constructor(
    current: GenerationStatus,
    next: GenerationStatus,
    reason?: string,
  ) {
    super(
      `Cannot transition generation from ${current} to ${next}${reason ? `: ${reason}` : ""}`,
    );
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
  storedObjects: readonly StoredObjectEvidence[] = [],
): GenerationStatus {
  if (!validTransitions[current].includes(next)) {
    throw new InvalidGenerationTransitionError(current, next);
  }

  if (
    current === "storing" &&
    next === "completed" &&
    storedObjects.length === 0
  ) {
    throw new InvalidGenerationTransitionError(
      current,
      next,
      "at least one stored object is required",
    );
  }

  return next;
}
