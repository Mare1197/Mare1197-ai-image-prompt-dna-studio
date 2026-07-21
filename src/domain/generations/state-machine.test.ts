import {
  InvalidGenerationTransitionError,
  transitionGenerationStatus,
} from "./state-machine";
import type { GenerationStatus } from "./types";

describe("transitionGenerationStatus", () => {
  it("follows the successful generation lifecycle in order", () => {
    const lifecycle: GenerationStatus[] = [
      "draft",
      "prepared",
      "confirming",
      "submitting",
      "storing",
      "completed",
    ];

    for (let index = 0; index < lifecycle.length - 1; index += 1) {
      expect(
        transitionGenerationStatus(lifecycle[index], lifecycle[index + 1]),
      ).toBe(lifecycle[index + 1]);
    }
  });

  it("uses a distinct failed terminal state for generation errors", () => {
    expect(transitionGenerationStatus("submitting", "failed")).toBe("failed");
    expect(() => transitionGenerationStatus("failed", "prepared")).toThrow(
      InvalidGenerationTransitionError,
    );
  });

  it("uses a distinct cancelled terminal state before local storage begins", () => {
    expect(transitionGenerationStatus("confirming", "cancelled")).toBe(
      "cancelled",
    );
    expect(() => transitionGenerationStatus("cancelled", "prepared")).toThrow(
      InvalidGenerationTransitionError,
    );
  });

  it("requires successful storage before completion", () => {
    expect(() => transitionGenerationStatus("submitting", "completed")).toThrow(
      InvalidGenerationTransitionError,
    );
    expect(() => transitionGenerationStatus("storing", "cancelled")).toThrow(
      InvalidGenerationTransitionError,
    );
  });
});
