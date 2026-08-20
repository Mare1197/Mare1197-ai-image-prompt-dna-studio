import { InMemoryStudioStorage } from "@studio/database";
import {
  GenerationHistoryService,
  type GenerationHistoryItem,
} from "@studio/generation-history";
import {
  createPromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "@studio/prompt-dna";
import {
  requiredFeedbackCriteria,
  type ResultCriterionAssessment,
} from "@studio/result-feedback";
import type {
  BankEntryId,
  HumanId,
  PromptDNAId,
  PromptVersionId,
} from "@studio/shared-types";
import {
  createResultFeedbackWorkspaceSource,
  targetForFeedbackCriterion,
} from "./result-feedback-source";

const NOW = "2026-07-31T00:00:00.000Z";

describe("result feedback workspace source", () => {
  it("records scoped lessons only on request and creates a linked correction branch with selected success locks", async () => {
    const storage = new InMemoryStudioStorage();
    const dna = sourceDna();
    const result = resultItem(dna);
    await new GenerationHistoryService(storage).saveBatch([result]);
    const source = createResultFeedbackWorkspaceSource(storage, {
      load: async () => structuredClone(dna),
    });
    const assessments: ResultCriterionAssessment[] =
      requiredFeedbackCriteria(dna).map((criterion) => ({
        criterion,
        outcome: criterion === "lighting" ? "failure" : "success",
        target: targetForFeedbackCriterion(dna, criterion),
        notes:
          criterion === "lighting"
            ? "The light is too flat."
            : "Matches the intended Prompt DNA.",
        ...(criterion === "identity"
          ? {
              lesson: {
                statement: "Preserve the approved face identity.",
                scopes: ["global" as const, "model" as const],
              },
            }
          : {}),
      }));
    const lightingTarget = doc("/lighting/contrast");
    const reviewed = await source.saveReview({
      resultId: result.id,
      assessments,
      correctionCandidate: {
        id: "lighting-fix",
        title: "Increase contrast",
        instruction: "Use controlled high-contrast side lighting.",
        resolves: ["lighting"],
        axis: "lighting",
        operations: [
          {
            op: "set",
            target: lightingTarget,
            value: "high contrast",
          },
        ],
        allowedTargets: [doc("/lighting")],
      },
    });

    expect(reviewed.feedback?.smallestCorrection?.id).toBe("lighting-fix");
    expect(reviewed.lessons).toEqual([]);
    const withLessons = await source.recordLessons(result.id);
    expect(withLessons.lessons.map((lesson) => lesson.scope.kind).sort()).toEqual(
      ["global", "model"],
    );
    expect(withLessons.lessons.every((lesson) => lesson.confidence.label === "low"))
      .toBe(true);

    const identityLock = reviewed.feedback?.lockSuggestions.find(
      (suggestion) => suggestion.criterion === "identity",
    );
    expect(identityLock).toBeDefined();
    const linked = await source.createNextBranch(result.id, [
      identityLock!.target,
    ]);

    expect(linked.version.parentStorageId).toBe(
      reviewed.feedback?.parentVersionId,
    );
    expect(linked.version.versionId).toBe("V1-Feedback-1");
    expect(linked.variation.dna.lighting?.contrast).toBe("high contrast");
    expect(linked.variation.dna.directives).toContainEqual(
      expect.objectContaining({
        target: identityLock!.target,
        lock: "exact",
        change: "preserve",
      }),
    );
    const parentDna = (
      await storage.promptDna.list()
    ).find(
      (record) =>
        record.promptVersionId === reviewed.feedback?.parentVersionId,
    )?.dna;
    expect(parentDna?.lighting?.contrast).toBe("soft");
    expect(
      parentDna?.directives.some(
        (directive) =>
          directive.target.scope === "human" &&
          directive.target.path === "/identity",
      ),
    ).toBe(false);
  });
});

function sourceDna(): PromptDNA {
  const dna = createPromptDNA({
    id: "feedback-source-dna" as PromptDNAId,
    goal: { title: "Portrait", intent: "Create editorial art" },
    originalPrompt: "Editorial portrait",
    now: NOW,
  });
  dna.humans.push({
    id: "feedback-human" as HumanId,
    kind: "human",
    role: "primary",
    identity: {
      profileId: null,
      name: "Ava",
      description: "Approved identity",
    },
    adultStatus: "adult-confirmed",
    appearance: {
      agePresentation: "adult",
      hair: "dark bob",
      features: [],
    },
    wardrobe: { outfitId: null, garments: [], stylingNotes: [] },
    footwear: {
      entryId: "low-profile-shoe" as BankEntryId,
      silhouette: "low-profile-sneaker",
      soleProfile: "thin",
      color: "black",
      materialId: null,
    },
    pose: null,
    styleSelections: [],
  });
  dna.lighting = {
    entryId: null,
    description: "soft side key",
    details: [],
    direction: "side",
    contrast: "soft",
  };
  return dna;
}

function resultItem(dna: PromptDNA): GenerationHistoryItem {
  return {
    id: "result-feedback-ui",
    batchId: "batch-feedback-ui",
    assetId: "asset-feedback-ui",
    assetVersionId: "asset-version-feedback-ui",
    promptVersionId: "generated-prompt-version" as PromptVersionId,
    dnaId: dna.id,
    cleanRenderPrompt: "An adult editorial portrait with thin-soled footwear.",
    providerId: "chatgpt-images",
    modelId: "gpt-image-2",
    presetSize: "portrait",
    favorite: false,
    rating: null,
    notes: "",
    createdAt: NOW,
  };
}

function doc(path: DnaAddress["path"]): DnaAddress {
  return { scope: "document", path };
}
