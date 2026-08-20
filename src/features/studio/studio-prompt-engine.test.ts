import type { PromptDNAId } from "@studio/shared-types";
import { buildStudioPrompt } from "./studio-prompt-engine";

const NOW = "2026-07-30T00:00:00.000Z";

describe("Studio Prompt DNA boundary", () => {
  it("turns rough input into valid DNA and a coherent active clean prompt", () => {
    const result = buildStudioPrompt({
      rawPrompt: "  graphite observatory in rain ",
      projectIntent: "Create campaign key art",
      visualDirection: "midnight city with controlled teal light",
      presetSize: "landscape",
      dnaId: "dna-studio" as PromptDNAId,
      now: NOW,
    });

    expect(result.dna.originalPrompt).toBe("graphite observatory in rain");
    expect(result.dna.environment?.description).toBe(
      "midnight city with controlled teal light",
    );
    expect(result.composition.kind).toBe("CLEAN_RENDER_PROMPT");
    expect(result.composition.cleanRenderPrompt).toContain(
      "Create campaign key art",
    );
    expect(result.composition.cleanRenderPrompt).toContain(
      "graphite observatory in rain",
    );
    expect(result.composition.cleanRenderPrompt).toContain(
      "midnight city with controlled teal light",
    );
  });

  it("keeps references in DNA without adding them as raw prompt text", () => {
    const result = buildStudioPrompt({
      rawPrompt: "editorial portrait",
      projectIntent: "",
      visualDirection: "",
      presetSize: "portrait",
      references: [
        { assetId: "reference-one", role: "composition" },
        { assetId: "reference-two", role: "lighting" },
      ],
      now: NOW,
    });

    expect(result.dna.references).toHaveLength(2);
    expect(result.dna.references[1]).toMatchObject({
      referenceId: "reference-two",
      roles: ["lighting"],
      priority: 99,
    });
    expect(result.composition.cleanRenderPrompt).not.toContain("reference-one");
  });
});
