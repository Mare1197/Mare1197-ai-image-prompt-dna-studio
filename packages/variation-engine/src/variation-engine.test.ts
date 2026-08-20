import { InMemoryStudioStorage } from "../../../database";
import type {
  BankEntryId,
  HumanId,
  PromptDNAId,
  PromptId,
} from "../../shared-types/src";
import { createPromptDNA, type DnaAddress, type PromptDNA } from "../../prompt-dna/src";
import { composePrompt } from "../../prompt-composer/src";
import { PromptHistoryService } from "../../prompt-history/src";
import {
  generateDefaultVariationBundle,
  generateVariation,
  persistVariation,
} from "./engine";
import type { DefaultVariationCandidates } from "./types";

const NOW = "2026-07-30T00:00:00.000Z";
const LATER = "2026-07-30T01:00:00.000Z";

describe("variation engine", () => {
  it("generates five meaningfully distinct default branches", () => {
    const parent = dna();
    const bundle = generateDefaultVariationBundle(parent, defaults(), {
      now: LATER,
    });

    expect(bundle.map((item) => item.branchName)).toEqual([
      "Cinematic",
      "Editorial",
      "Camera",
      "Lighting",
      "Creative",
    ]);
    expect(new Set(bundle.map((item) => JSON.stringify(item.changed))).size).toBe(5);
    expect(new Set(bundle.map((item) => item.dna.id)).size).toBe(5);
    expect(bundle.every((item) => item.changed.length > 0)).toBe(true);
  });

  it("reports parent, changed, preserved, locked, branch, and number", () => {
    const parent = dna();
    parent.directives.push({
      id: "preserve-light",
      target: { scope: "document", path: "/lighting" },
      lock: "approximate",
      change: "preserve",
      randomization: "disabled",
      priority: 50,
      expectedValueHash: null,
      reason: "keep",
    });
    const result = generateVariation(parent, {
      axis: "camera",
      branchName: "Camera",
      variationNumber: 2,
      id: "dna-camera-2" as PromptDNAId,
      operations: [
        {
          op: "set",
          target: { scope: "document", path: "/camera/angle" },
          value: "overhead",
        },
      ],
      allowedTargets: [{ scope: "document", path: "/camera" }],
      now: LATER,
    });

    expect(result).toMatchObject({
      parentDnaId: parent.id,
      branchName: "Camera",
      variationNumber: 2,
    });
    expect(result.changed).toEqual([
      { scope: "document", path: "/camera/angle" },
    ]);
    expect(result.locked).toContainEqual({
      scope: "document",
      path: "/lighting",
    });
    expect(result.preserved).toContainEqual({
      scope: "document",
      path: "/lighting",
    });
    expect(result.dna.variation?.changed).toEqual(result.changed);
  });

  it("preserves exact locks", () => {
    const parent = dna();
    parent.directives.push({
      id: "exact-camera",
      target: { scope: "document", path: "/camera/angle" },
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "exact",
    });
    expect(() =>
      generateVariation(parent, {
        axis: "camera",
        branchName: "Camera",
        variationNumber: 1,
        id: "dna-locked" as PromptDNAId,
        operations: [
          {
            op: "set",
            target: { scope: "document", path: "/camera/angle" },
            value: "overhead",
          },
        ],
        allowedTargets: [{ scope: "document", path: "/camera" }],
        now: LATER,
      }),
    ).toThrow("exact lock");
    expect(parent.camera?.angle).toBe("low angle");
  });

  it("rejects change-only and axis scope violations", () => {
    const parent = dna();
    const common = {
      branchName: "Camera",
      variationNumber: 1,
      id: "dna-scope" as PromptDNAId,
      now: LATER,
    };
    expect(() =>
      generateVariation(parent, {
        ...common,
        axis: "camera",
        operations: [
          {
            op: "set",
            target: { scope: "document", path: "/lighting/contrast" },
            value: "soft",
          },
        ],
        allowedTargets: [{ scope: "document", path: "/camera" }],
      }),
    ).toThrow("change-only");
    expect(() =>
      generateVariation(parent, {
        ...common,
        axis: "camera",
        operations: [
          {
            op: "set",
            target: { scope: "document", path: "/lighting/contrast" },
            value: "soft",
          },
        ],
        allowedTargets: [{ scope: "document", path: "/lighting" }],
      }),
    ).toThrow("cannot change");
  });

  it("rejects empty and no-op candidates", () => {
    const parent = dna();
    expect(() =>
      generateVariation(parent, {
        axis: "mood",
        branchName: "Mood",
        variationNumber: 1,
        id: "dna-empty" as PromptDNAId,
        operations: [],
        allowedTargets: [{ scope: "document", path: "/mood" }],
      }),
    ).toThrow("at least one");
    expect(() =>
      generateVariation(parent, {
        axis: "camera",
        branchName: "Camera",
        variationNumber: 1,
        id: "dna-noop" as PromptDNAId,
        operations: [
          {
            op: "set",
            target: { scope: "document", path: "/camera/angle" },
            value: "low angle",
          },
        ],
        allowedTargets: [{ scope: "document", path: "/camera" }],
        now: LATER,
      }),
    ).toThrow("no meaningful");
  });

  it("composes and persists a named history branch", async () => {
    const storage = new InMemoryStudioStorage();
    const history = new PromptHistoryService(storage);
    const promptId = "prompt-variation" as PromptId;
    const original = dna();
    await history.initialize({
      promptId,
      title: "Variations",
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
      now: "2026-07-30T00:30:00.000Z",
    });
    const variation = generateVariation(v1.dna, {
      axis: "lighting",
      branchName: "Lighting",
      variationNumber: 1,
      id: "dna-lighting-branch" as PromptDNAId,
      operations: [
        {
          op: "set",
          target: { scope: "document", path: "/lighting/contrast" },
          value: "high contrast",
        },
      ],
      allowedTargets: [{ scope: "document", path: "/lighting" }],
      parentVersionId: v1.storageId,
      now: LATER,
    });

    const persisted = await persistVariation(variation, {
      history,
      promptId,
    });
    expect(persisted.version.versionId).toBe("V1-Lighting-1");
    expect(persisted.version.parentStorageId).toBe(v1.storageId);
    expect(persisted.version.cleanRenderPrompt).toContain("high contrast");
    expect((await history.get(promptId, "V1")).dna.lighting?.contrast).toBe(
      "soft",
    );
  });
});

function dna(): PromptDNA {
  const value = createPromptDNA({
    id: "dna-parent" as PromptDNAId,
    goal: { title: "Street portrait", intent: "Create campaign art" },
    originalPrompt: "Original",
    now: NOW,
  });
  value.humans.push({
    id: "human-1" as HumanId,
    kind: "human",
    role: "primary",
    identity: { profileId: null, name: "Ava", description: null },
    adultStatus: "adult-confirmed",
    appearance: { agePresentation: "adult", hair: null, features: [] },
    wardrobe: { outfitId: null, garments: [], stylingNotes: [] },
    footwear: null,
    pose: null,
    styleSelections: [],
  });
  value.camera = {
    entryId: null,
    description: "35mm view",
    details: [],
    lens: "35mm",
    angle: "low angle",
  };
  value.composition = {
    entryId: null,
    description: "centered",
    details: [],
    framing: "wide",
  };
  value.lighting = {
    entryId: null,
    description: "soft key",
    details: [],
    direction: "side",
    contrast: "soft",
  };
  value.palette = {
    entryId: null,
    description: "cool",
    details: [],
    colors: ["blue"],
  };
  value.mood = { entryId: null, description: "calm", details: [] };
  return value;
}

function defaults(): DefaultVariationCandidates {
  const doc = (path: DnaAddress["path"]): DnaAddress => ({
    scope: "document",
    path,
  });
  return {
    Cinematic: {
      id: "dna-cinematic" as PromptDNAId,
      operations: [{ op: "set", target: doc("/mood/description"), value: "tense cinematic" }],
      allowedTargets: [doc("/mood")],
    },
    Editorial: {
      id: "dna-editorial" as PromptDNAId,
      operations: [{ op: "set", target: doc("/composition/framing"), value: "editorial full length" }],
      allowedTargets: [doc("/composition")],
    },
    Camera: {
      id: "dna-camera" as PromptDNAId,
      operations: [{ op: "set", target: doc("/camera/angle"), value: "overhead" }],
      allowedTargets: [doc("/camera")],
    },
    Lighting: {
      id: "dna-lighting" as PromptDNAId,
      operations: [{ op: "set", target: doc("/lighting/contrast"), value: "high contrast" }],
      allowedTargets: [doc("/lighting")],
    },
    Creative: {
      id: "dna-creative" as PromptDNAId,
      operations: [
        {
          op: "set",
          target: doc("/effects"),
          value: [
            {
              entryId: "effect-creative" as BankEntryId,
              strength: 0.6,
              priority: 50,
            },
          ],
        },
      ],
      allowedTargets: [doc("/effects")],
    },
  };
}

