import { InMemoryStudioStorage } from "../../../database";
import type {
  BankEntryId,
  CreatureId,
  HumanId,
  ProjectId,
  PromptDNAId,
  PromptId,
  PromptVersionId,
  VehicleId,
} from "../../shared-types/src";
import {
  createPromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "../../prompt-dna/src";
import { composePrompt } from "../../prompt-composer/src";
import { PromptHistoryService } from "../../prompt-history/src";
import {
  generateVariation,
  persistVariation,
  type VariationAxis,
  type VariationResult,
} from "../../variation-engine/src";
import {
  createLinkedNextFeedbackBranch,
  evaluateResult,
  evaluateResultBatch,
  recordFeedbackLessons,
  requiredFeedbackCriteria,
} from "./index";
import type {
  CorrectionCandidate,
  FeedbackCriterion,
  ResultCriterionAssessment,
  ResultFeedback,
} from "./types";

const NOW = "2026-07-30T12:00:00.000Z";
const LATER = "2026-07-30T13:00:00.000Z";

describe("result feedback evaluation", () => {
  it("requires every applicable subject, vehicle, scene, and quality criterion", () => {
    const source = fullDna();
    const required = requiredFeedbackCriteria(source);

    expect(required).toEqual(
      expect.arrayContaining([
        "character",
        "count",
        "identity",
        "wardrobe",
        "lingerie",
        "footwear",
        "sole-thickness",
        "monster-type",
        "monster-scale",
        "monster-anatomy",
        "subject-separation",
        "vehicle-model",
        "modifications",
        "wheels",
        "stance",
        "paint",
        "wrap",
        "livery",
        "decals",
        "composition",
        "camera",
        "lighting",
        "style",
        "effects",
        "environment",
        "technical-quality",
        "creative-quality",
      ]),
    );
    const incomplete = successfulAssessments(source).filter(
      (assessment) => assessment.criterion !== "vehicle-model",
    );
    expect(() =>
      evaluateResult({
        id: "feedback-incomplete",
        resultId: "result-incomplete",
        dna: source,
        parentVersionId: "prompt::V1" as PromptVersionId,
        assessments: incomplete,
        createdAt: NOW,
      }),
    ).toThrow("vehicle-model");
  });

  it("records successes and failures, suggests locks, and chooses the smallest valid correction", () => {
    const source = fullDna();
    source.directives.push({
      id: "exact-camera",
      target: doc("/camera/angle"),
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "Keep the angle",
    });
    const reviewed = successfulAssessments(source).map((assessment) =>
      assessment.criterion === "lighting"
        ? {
            ...assessment,
            outcome: "failure" as const,
            target: doc("/lighting/contrast"),
            notes: "The lighting is too flat.",
          }
        : assessment,
    );
    const candidates: CorrectionCandidate[] = [
      {
        id: "blocked-camera",
        title: "Change camera",
        instruction: "Change the locked camera and lighting.",
        resolves: ["lighting"],
        axis: "camera",
        operations: [
          {
            op: "set",
            target: doc("/camera/angle"),
            value: "overhead",
          },
        ],
        allowedTargets: [doc("/camera")],
      },
      {
        id: "broad",
        title: "Broad scene correction",
        instruction: "Change lighting and mood.",
        resolves: ["lighting"],
        axis: "lighting",
        operations: [
          {
            op: "set",
            target: doc("/lighting/contrast"),
            value: "high contrast",
          },
          {
            op: "set",
            target: doc("/mood/description"),
            value: "dramatic",
          },
        ],
        allowedTargets: [doc("/lighting"), doc("/mood")],
      },
      {
        id: "minimal",
        title: "Increase contrast",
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
        allowedTargets: [doc("/lighting/contrast")],
      },
    ];
    const feedback = evaluateResult({
      id: "feedback-1",
      resultId: "result-1",
      dna: source,
      parentVersionId: "prompt::V1" as PromptVersionId,
      assessments: reviewed,
      correctionCandidates: candidates,
      createdAt: NOW,
    });

    expect(feedback.failures.map((entry) => entry.criterion)).toEqual([
      "lighting",
    ]);
    expect(feedback.successes).toHaveLength(reviewed.length - 1);
    expect(feedback.smallestCorrection?.id).toBe("minimal");
    expect(feedback.lockSuggestions).toContainEqual(
      expect.objectContaining({
        criterion: "identity",
        recommendedLock: "exact",
      }),
    );
    expect(feedback.lockSuggestions).not.toContainEqual(
      expect.objectContaining({
        target: doc("/camera/angle"),
      }),
    );
    expect(source.lighting?.contrast).toBe("soft");
  });

  it("evaluates a batch independently and never auto-selects a winner", () => {
    const source = simpleDna();
    const base = {
      dna: source,
      parentVersionId: "prompt::V1" as PromptVersionId,
      assessments: successfulAssessments(source),
      createdAt: NOW,
    };
    const batch = evaluateResultBatch([
      {
        ...base,
        id: "feedback-a",
        resultId: "result-a",
      },
      {
        ...base,
        id: "feedback-b",
        resultId: "result-b",
      },
    ]);

    expect(batch.map((feedback) => feedback.resultId)).toEqual([
      "result-a",
      "result-b",
    ]);
    expect(
      batch.every(
        (feedback) =>
          !Object.hasOwn(feedback, "winner") &&
          !Object.hasOwn(feedback, "selected") &&
          !Object.hasOwn(feedback, "rank"),
      ),
    ).toBe(true);
    expect(() =>
      evaluateResultBatch([
        { ...base, id: "one", resultId: "duplicate" },
        { ...base, id: "two", resultId: "duplicate" },
      ]),
    ).toThrow("appears more than once");
  });

  it("keeps global, project, preset, and model lessons separately scoped with confidence", () => {
    const source = simpleDna();
    source.projectId = "project-feedback" as ProjectId;
    source.modelAdapter = {
      adapterId: "chatgpt-images",
      modelId: "gpt-image",
    };
    const makeFeedback = (sequence: number): ResultFeedback =>
      evaluateResult({
        id: `feedback-learning-${sequence}`,
        resultId: `result-learning-${sequence}`,
        dna: source,
        parentVersionId: "prompt::V1" as PromptVersionId,
        assessments: successfulAssessments(source).map((assessment) =>
          assessment.criterion === "lighting"
            ? {
                ...assessment,
                lesson: {
                  statement: "Side lighting preserves facial structure.",
                  scopes: ["global", "project", "preset", "model"],
                },
              }
            : assessment,
        ),
        context: { presetIds: ["portrait-recipe"] },
        createdAt: NOW,
      });

    let lessons = recordFeedbackLessons([], makeFeedback(1));
    expect(lessons.map((lesson) => lesson.scope.kind).sort()).toEqual([
      "global",
      "model",
      "preset",
      "project",
    ]);
    expect(lessons.every((lesson) => lesson.confidence.label === "low")).toBe(
      true,
    );
    lessons = recordFeedbackLessons(lessons, makeFeedback(1));
    expect(lessons.every((lesson) => lesson.confidence.observations === 1)).toBe(
      true,
    );
    lessons = recordFeedbackLessons(lessons, makeFeedback(2));
    lessons = recordFeedbackLessons(lessons, makeFeedback(3));
    expect(
      lessons.every((lesson) => lesson.confidence.label === "medium"),
    ).toBe(true);
    lessons = recordFeedbackLessons(lessons, makeFeedback(4));
    lessons = recordFeedbackLessons(lessons, makeFeedback(5));
    expect(lessons.every((lesson) => lesson.confidence.label === "high")).toBe(
      true,
    );
    expect(
      lessons.find((lesson) => lesson.scope.kind === "model")?.scope,
    ).toEqual({
      kind: "model",
      adapterId: "chatgpt-images",
      modelId: "gpt-image",
    });
  });
});

describe("linked feedback branch", () => {
  it("creates the correction only through injected variation and history boundaries", async () => {
    const storage = new InMemoryStudioStorage();
    const history = new PromptHistoryService(storage);
    const promptId = "prompt-feedback" as PromptId;
    const original = simpleDna();
    await history.initialize({
      promptId,
      title: "Feedback",
      originalText: "Original",
      dna: original,
      now: NOW,
    });
    const v1 = await history.save({
      promptId,
      dna: original,
      composition: composePrompt(original),
      title: "V1",
      kind: "major",
      now: "2026-07-30T12:30:00.000Z",
    });
    const feedback = failedLightingFeedback(v1.dna, v1.storageId);
    let variationCalls = 0;
    let historyCalls = 0;

    const linked = await createLinkedNextFeedbackBranch(feedback, v1.dna, {
      id: "dna-feedback-next" as PromptDNAId,
      branchName: "Feedback",
      now: LATER,
      variation: {
        create: (request) => {
          variationCalls += 1;
          return generateVariation(request.parent, {
            axis: request.axis as VariationAxis,
            branchName: request.branchName,
            variationNumber: request.variationNumber,
            id: request.id,
            operations: request.operations,
            allowedTargets: request.allowedTargets,
            parentVersionId: request.parentVersionId,
            now: request.now,
          });
        },
      },
      history: {
        append: async (request) => {
          historyCalls += 1;
          expect(request.parentVersionId).toBe(v1.storageId);
          return (
            await persistVariation(
              request.variation as VariationResult,
              {
                history,
                promptId,
                title: request.title,
              },
            )
          ).version;
        },
      },
    });

    expect(variationCalls).toBe(1);
    expect(historyCalls).toBe(1);
    expect(linked.variation.dna.lighting?.contrast).toBe("high contrast");
    expect(linked.version.versionId).toBe("V1-Feedback-1");
    expect(linked.version.parentStorageId).toBe(v1.storageId);
    expect((await history.get(promptId, "V1")).dna.lighting?.contrast).toBe(
      "soft",
    );
  });

  it("rejects an unlinked variation before calling history", async () => {
    const source = simpleDna();
    const parentVersionId = "prompt::V1" as PromptVersionId;
    const feedback = failedLightingFeedback(source, parentVersionId);
    let historyCalls = 0;

    await expect(
      createLinkedNextFeedbackBranch(feedback, source, {
        id: "dna-bad-child" as PromptDNAId,
        now: LATER,
        variation: {
          create: () => ({
            parentDnaId: "different-parent" as PromptDNAId,
            parentVersionId,
            branchName: "Feedback",
            variationNumber: 1,
            dna: source,
            changed: [doc("/lighting/contrast")],
          }),
        },
        history: {
          append: () => {
            historyCalls += 1;
            return { id: "should-not-save" };
          },
        },
      }),
    ).rejects.toThrow("unlinked");
    expect(historyCalls).toBe(0);
  });
});

function failedLightingFeedback(
  dna: PromptDNA,
  parentVersionId: PromptVersionId,
): ResultFeedback {
  return evaluateResult({
    id: `feedback-${dna.id}`,
    resultId: `result-${dna.id}`,
    dna,
    parentVersionId,
    assessments: successfulAssessments(dna).map((assessment) =>
      assessment.criterion === "lighting"
        ? {
            ...assessment,
            outcome: "failure" as const,
            notes: "The lighting is too flat.",
          }
        : assessment,
    ),
    correctionCandidates: [
      {
        id: "lighting-correction",
        title: "Increase contrast",
        instruction: "Use directional high-contrast lighting.",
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
}

function successfulAssessments(
  dna: PromptDNA,
): ResultCriterionAssessment[] {
  return requiredFeedbackCriteria(dna).map((criterion) => ({
    criterion,
    outcome: "success",
    target: targetFor(dna, criterion),
    notes: "Matches the intended Prompt DNA.",
  }));
}

function targetFor(
  dna: PromptDNA,
  criterion: FeedbackCriterion,
): DnaAddress | null {
  const humanId = dna.humans[0]?.id;
  const creatureId = dna.creatures[0]?.id;
  const vehicleId = dna.vehicles[0]?.id;
  switch (criterion) {
    case "character":
      return humanId ? { scope: "human", id: humanId, path: "/role" } : null;
    case "identity":
      return humanId
        ? { scope: "human", id: humanId, path: "/identity" }
        : null;
    case "wardrobe":
      return humanId
        ? { scope: "human", id: humanId, path: "/wardrobe" }
        : null;
    case "lingerie":
      return humanId
        ? { scope: "human", id: humanId, path: "/wardrobe/garments" }
        : null;
    case "footwear":
      return humanId
        ? { scope: "human", id: humanId, path: "/footwear" }
        : null;
    case "sole-thickness":
      return humanId
        ? {
            scope: "human",
            id: humanId,
            path: "/footwear/soleProfile",
          }
        : null;
    case "monster-type":
      return creatureId
        ? { scope: "creature", id: creatureId, path: "/identity/creatureType" }
        : null;
    case "monster-scale":
      return creatureId
        ? { scope: "creature", id: creatureId, path: "/scale" }
        : null;
    case "monster-anatomy":
      return creatureId
        ? { scope: "creature", id: creatureId, path: "/anatomy" }
        : null;
    case "subject-separation":
      return doc("/composition");
    case "vehicle-model":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/baseVehicle" }
        : null;
    case "modifications":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/modification" }
        : null;
    case "wheels":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/wheels" }
        : null;
    case "stance":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/modification/stance" }
        : null;
    case "paint":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/paint" }
        : null;
    case "wrap":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/wrap" }
        : null;
    case "livery":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/livery" }
        : null;
    case "decals":
      return vehicleId
        ? { scope: "vehicle", id: vehicleId, path: "/decals" }
        : null;
    case "composition":
      return doc("/composition");
    case "camera":
      return doc("/camera");
    case "lighting":
      return doc("/lighting/contrast");
    case "style":
      return doc("/styles");
    case "effects":
      return doc("/effects");
    case "environment":
      return doc("/environment");
    default:
      return null;
  }
}

function simpleDna(): PromptDNA {
  const value = createPromptDNA({
    id: "dna-feedback" as PromptDNAId,
    goal: { title: "Portrait", intent: "Create campaign art" },
    originalPrompt: "Original",
    now: NOW,
  });
  value.humans.push({
    id: "human-feedback" as HumanId,
    kind: "human",
    role: "primary",
    identity: { profileId: null, name: "Ava", description: null },
    adultStatus: "adult-confirmed",
    appearance: { agePresentation: "adult", hair: null, features: [] },
    wardrobe: { outfitId: null, garments: [], stylingNotes: [] },
    footwear: {
      entryId: "shoe-slim" as BankEntryId,
      silhouette: "low-profile-sneaker",
      soleProfile: "thin",
      color: "black",
      materialId: null,
    },
    pose: null,
    styleSelections: [],
  });
  value.environment = {
    entryId: null,
    description: "quiet studio",
    details: [],
  };
  value.camera = {
    entryId: null,
    description: "35mm view",
    details: [],
    lens: "35mm",
    angle: "low angle",
  };
  value.composition = {
    entryId: null,
    description: "separate clear silhouette",
    details: [],
    framing: "wide",
  };
  value.lighting = {
    entryId: null,
    description: "soft side key",
    details: [],
    direction: "side",
    contrast: "soft",
  };
  return value;
}

function fullDna(): PromptDNA {
  const value = simpleDna();
  value.creatures.push({
    id: "creature-feedback" as CreatureId,
    kind: "creature",
    role: "secondary",
    identity: {
      profileId: null,
      name: "Sentinel",
      creatureType: "synthetic creature",
      description: null,
    },
    anatomy: {
      bodyPlan: "quadruped",
      traits: ["distinct silhouette"],
    },
    scale: { label: "large", relativeTo: "human" },
    surface: { materialIds: [], description: "brushed alloy" },
    pose: null,
    styleSelections: [],
  });
  value.vehicles.push({
    id: "vehicle-feedback" as VehicleId,
    role: "secondary",
    baseVehicle: {
      bankEntryId: null,
      manufacturer: "Nissan",
      model: "Skyline GT-R",
      generation: "R34",
      yearRange: "1999-2002",
      userCreated: false,
    },
    modification: {
      level: "drift-tuned",
      bodyKitId: null,
      aeroIds: [],
      stance: "low drift stance",
      notes: [],
    },
    wheels: {
      entryId: null,
      description: "six-spoke wheels",
      color: "silver",
    },
    paint: {
      entryId: null,
      color: "blue",
      finish: "gloss",
    },
    wrap: {
      entryId: null,
      description: "silver accent",
      coverage: "accent",
    },
    livery: {
      entryId: null,
      description: "fictional race livery",
      placement: ["doors"],
    },
    decals: [
      {
        id: "decal-one",
        entryId: null,
        description: "number panel",
        placement: "door",
      },
    ],
    styleSelections: [],
  });
  return value;
}

function doc(path: DnaAddress["path"]): DnaAddress {
  return { scope: "document", path };
}
