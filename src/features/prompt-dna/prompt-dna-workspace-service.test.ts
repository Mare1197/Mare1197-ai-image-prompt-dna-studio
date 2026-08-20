import { InMemoryStudioStorage } from "../../../database";
import {
  serializePromptDNA,
  restorePromptDNA,
  validatePromptDNA,
} from "../../../packages/prompt-dna/src";
import { PromptHistoryService } from "../../../packages/prompt-history/src";
import {
  generateDefaultVariationBundle,
} from "../../../packages/variation-engine/src";
import {
  buildWorkspaceDna,
  createDefaultVariationCandidates,
  derivePromptDnaWorkspace,
  getFieldState,
  setFieldDirectiveState,
  updateEditableField,
} from "./prompt-dna-workspace-service";
import { StudioPromptDnaWorkspacePersistence } from "./prompt-dna-workspace-persistence";

const NOW = "2026-07-31T08:00:00.000Z";

describe("Prompt DNA workspace service", () => {
  it("converts rough input into valid partial DNA and a coherent clean prompt", () => {
    const dna = buildWorkspaceDna(
      "  rain-lit city portrait   of a precision sports coupe  ",
      NOW,
    );
    const validation = validatePromptDNA(dna);
    const derivation = derivePromptDnaWorkspace(dna);

    expect(validation.issues).toEqual([]);
    expect(dna.originalPrompt).toBe(
      "rain-lit city portrait   of a precision sports coupe",
    );
    expect(dna.goal.intent).toBe(
      "rain-lit city portrait of a precision sports coupe",
    );
    expect(derivation.composition?.kind).toBe("CLEAN_RENDER_PROMPT");
    expect(derivation.cleanPrompt).toContain(
      "Rain-lit city portrait of a precision sports coupe",
    );
  });

  it("updates editable fields and preserves exact, change, and randomization state through serialization", () => {
    let dna = buildWorkspaceDna("A restrained automotive portrait", NOW);
    dna = applied(
      updateEditableField(
        dna,
        "environment",
        "a wet graphite parking structure",
        NOW,
      ),
    );
    dna = applied(
      setFieldDirectiveState(
        dna,
        "environment",
        {
          lock: "exact",
          change: "preserve",
          randomization: "required",
        },
        NOW,
      ),
    );

    const restored = restorePromptDNA(serializePromptDNA(dna));
    expect(getFieldState(restored, "environment")).toMatchObject({
      lock: "exact",
      change: "preserve",
      randomization: "required",
    });
    const blocked = updateEditableField(
      restored,
      "environment",
      "a different location",
      NOW,
    );
    expect(blocked.applied).toBe(false);
    expect(blocked.issues[0]?.code).toBe("exact-lock-blocked-mutation");
    expect(restored.environment?.description).toBe(
      "a wet graphite parking structure",
    );
  });

  it("persists the active DNA and five lock-preserving history branches", async () => {
    const storage = new InMemoryStudioStorage();
    const persistence = new StudioPromptDnaWorkspacePersistence(storage);
    let dna = buildWorkspaceDna("A controlled campaign image", NOW);
    dna = applied(
      updateEditableField(dna, "goal-intent", "Create hero campaign art", NOW),
    );
    dna = applied(
      setFieldDirectiveState(
        dna,
        "goal-intent",
        { lock: "exact", change: "preserve" },
        NOW,
      ),
    );
    await persistence.save(dna);

    expect((await persistence.load())?.goal.intent).toBe(
      "Create hero campaign art",
    );
    const branches = await persistence.generateDefaultVariations(dna);
    expect(branches).toHaveLength(5);
    expect(branches.map((branch) => branch.variation.branchName)).toEqual([
      "Cinematic",
      "Editorial",
      "Camera",
      "Lighting",
      "Creative",
    ]);
    expect(
      branches.every((branch) =>
        branch.variation.dna.directives.some(
          (directive) =>
            directive.lock === "exact" &&
            directive.target.scope === "document" &&
            directive.target.path === "/goal/intent",
        ),
      ),
    ).toBe(true);
    expect(
      new Set(
        branches.flatMap((branch) =>
          branch.variation.changed.map((target) => target.path),
        ),
      ).size,
    ).toBe(5);
    expect(
      branches.every(
        (branch) =>
          branch.history.parentVersionId === "V1" &&
          branch.history.versionId.startsWith("V1-"),
      ),
    ).toBe(true);

    const history = new PromptHistoryService(storage);
    const versions = await history.list("prompt-dna-workspace" as never);
    expect(versions).toHaveLength(7);
    expect(versions.find((version) => version.versionId === "V1")?.isActive).toBe(
      true,
    );
  });

  it("routes a default branch around an exact-locked variation field", () => {
    let dna = buildWorkspaceDna("A lock-aware campaign image", NOW);
    dna = applied(
      updateEditableField(dna, "camera-angle", "eye level", NOW),
    );
    dna = applied(
      setFieldDirectiveState(
        dna,
        "camera-angle",
        { lock: "exact", change: "preserve" },
        NOW,
      ),
    );

    const bundle = generateDefaultVariationBundle(
      dna,
      createDefaultVariationCandidates(dna),
      { now: "2026-07-31T09:00:00.000Z" },
    );
    expect(bundle).toHaveLength(5);
    expect(bundle.find((item) => item.branchName === "Camera")?.changed).not.toContainEqual(
      { scope: "document", path: "/camera/angle" },
    );
    expect(
      bundle.every(
        (item) =>
          item.dna.camera?.angle === "eye level" &&
          item.dna.directives.some(
            (directive) =>
              directive.lock === "exact" &&
              directive.target.scope === "document" &&
              directive.target.path === "/camera/angle",
          ),
      ),
    ).toBe(true);
  });
});

function applied(
  result: ReturnType<typeof updateEditableField>,
) {
  if (!result.applied) {
    throw new Error(result.issues.map((issue) => issue.message).join("; "));
  }
  return result.dna;
}
