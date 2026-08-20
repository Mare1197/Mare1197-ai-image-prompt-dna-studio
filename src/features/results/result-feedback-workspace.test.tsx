import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { GenerationHistoryItem } from "@studio/generation-history";
import {
  createPromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "@studio/prompt-dna";
import {
  evaluateResult,
  requiredFeedbackCriteria,
  type ResultCriterionAssessment,
} from "@studio/result-feedback";
import type {
  BankEntryId,
  HumanId,
  PromptDNAId,
  PromptVersionId,
} from "@studio/shared-types";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";
import { ResultFeedbackWorkspace } from "./result-feedback-workspace";
import {
  targetForFeedbackCriterion,
  type ResultFeedbackContext,
  type ResultFeedbackWorkspaceSource,
} from "./result-feedback-source";

const NOW = "2026-07-31T00:00:00.000Z";

describe("result feedback workspace UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("shows sole-thickness review and runs lessons or branching only after explicit clicks", async () => {
    const dna = feedbackDna();
    const result = resultItem(dna);
    const assessments: ResultCriterionAssessment[] =
      requiredFeedbackCriteria(dna).map((criterion) => ({
        criterion,
        outcome: criterion === "lighting" ? "failure" : "success",
        target: targetForFeedbackCriterion(dna, criterion),
        notes:
          criterion === "lighting"
            ? "The light is flat."
            : "Matches the Prompt DNA.",
        ...(criterion === "identity"
          ? {
              lesson: {
                statement: "Preserve the approved identity.",
                scopes: ["global" as const],
              },
            }
          : {}),
      }));
    const feedback = evaluateResult({
      id: "feedback-ui",
      resultId: result.id,
      dna,
      parentVersionId: "feedback-history::V1" as PromptVersionId,
      assessments,
      correctionCandidates: [
        {
          id: "light-fix",
          title: "Correct Lighting",
          instruction: "Use controlled high-contrast lighting.",
          resolves: ["lighting"],
          axis: "lighting",
          operations: [
            {
              op: "set",
              target: doc("/lighting/contrast"),
              value: "high contrast",
            },
          ],
          allowedTargets: [doc("/lighting")],
        },
      ],
      createdAt: NOW,
    });
    const context: ResultFeedbackContext = {
      result,
      dna,
      feedback,
      lessons: [],
    };
    const source: ResultFeedbackWorkspaceSource = {
      listResults: vi.fn().mockResolvedValue([result]),
      load: vi.fn().mockResolvedValue(context),
      saveReview: vi.fn().mockResolvedValue(context),
      recordLessons: vi.fn().mockResolvedValue(context),
      createNextBranch: vi.fn().mockResolvedValue({
        feedback,
        variation: {
          parentDnaId: dna.id,
          parentVersionId: feedback.parentVersionId,
          branchName: "Feedback",
          variationNumber: 1,
          dna,
          changed: [doc("/lighting/contrast")],
        },
        version: {
          versionId: "V1-Feedback-1",
        },
      }),
    };

    render(
      <ResultFeedbackWorkspace
        initialResultId={result.id}
        source={source}
      />,
    );

    expect(
      await screen.findByRole("heading", {
        name: /result feedback & learning/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Sole Thickness").length).toBeGreaterThan(0);
    expect(
      screen.getByText(/thin or standard-low only/i),
    ).toBeInTheDocument();
    expect(source.recordLessons).not.toHaveBeenCalled();
    expect(source.createNextBranch).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /record proposed lessons/i }),
    );
    await waitFor(() => expect(source.recordLessons).toHaveBeenCalledTimes(1));

    fireEvent.click(
      screen.getByRole("button", { name: /create linked next branch/i }),
    );
    await waitFor(() =>
      expect(source.createNextBranch).toHaveBeenCalledTimes(1),
    );
    expect(await screen.findByText(/view v1-feedback-1/i)).toBeInTheDocument();
  });
});

function feedbackDna(): PromptDNA {
  const dna = createPromptDNA({
    id: "feedback-ui-dna" as PromptDNAId,
    goal: { title: "Feedback UI", intent: "Review a result" },
    originalPrompt: "Adult editorial portrait",
    now: NOW,
  });
  dna.humans.push({
    id: "feedback-ui-human" as HumanId,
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
      hair: null,
      features: [],
    },
    wardrobe: { outfitId: null, garments: [], stylingNotes: [] },
    footwear: {
      entryId: "thin-shoe" as BankEntryId,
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
    description: "soft side light",
    details: [],
    direction: "side",
    contrast: "soft",
  };
  return dna;
}

function resultItem(dna: PromptDNA): GenerationHistoryItem {
  return {
    id: "result-ui",
    batchId: "batch-ui",
    assetId: "asset-ui",
    assetVersionId: "asset-version-ui",
    promptVersionId: "generated-ui-version" as PromptVersionId,
    dnaId: dna.id,
    cleanRenderPrompt: "Adult editorial portrait with thin-soled footwear.",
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
