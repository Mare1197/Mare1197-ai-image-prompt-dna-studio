import { BoundaryValidationError } from "../../validation/src";
import type {
  HumanId,
  PromptDNAId,
} from "../../shared-types/src";
import {
  createPromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "../../prompt-dna/src";
import {
  applyPreset,
  applyPresetRecipe,
  composePresets,
  exportPresetLibrary,
  importPresetLibrary,
  resolvePresetRecipe,
} from "./index";
import type {
  PresetDefinition,
  PresetRecipe,
} from "./types";

const NOW = "2026-07-30T10:00:00.000Z";
const LATER = "2026-07-30T11:00:00.000Z";

describe("preset and recipe engine", () => {
  it("partially applies a preset while preserving exact and unrelated locks", () => {
    const source = dna();
    source.directives.push(
      {
        id: "exact-camera",
        target: doc("/camera/angle"),
        lock: "exact",
        change: "preserve",
        randomization: "disabled",
        priority: 100,
        expectedValueHash: null,
        reason: "Keep the approved angle",
      },
      {
        id: "unrelated-mood",
        target: doc("/mood"),
        lock: "approximate",
        change: "preserve",
        randomization: "disabled",
        priority: 40,
        expectedValueHash: null,
        reason: "Keep the mood",
      },
    );
    const originalDirectives = structuredClone(source.directives);
    const result = applyPreset(
      source,
      preset("cinematic", [
        {
          op: "set",
          target: doc("/camera/angle"),
          value: "overhead",
        },
        {
          op: "set",
          target: doc("/lighting/contrast"),
          value: "high contrast",
        },
      ], [doc("/camera"), doc("/lighting")]),
      { now: LATER },
    );

    expect(result.applied).toBe(true);
    expect(result.appliedOperations).toHaveLength(1);
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: "exact-lock-preserved",
        target: doc("/camera/angle"),
      }),
    );
    expect(result.dna.camera?.angle).toBe("low angle");
    expect(result.dna.lighting?.contrast).toBe("high contrast");
    expect(result.dna.directives).toEqual(originalDirectives);
    expect(source.lighting?.contrast).toBe("soft");
  });

  it("allows an explicit preset through an approximate lock without removing it", () => {
    const source = dna();
    source.directives.push({
      id: "approx-light",
      target: doc("/lighting"),
      lock: "approximate",
      change: "preserve",
      randomization: "disabled",
      priority: 50,
      expectedValueHash: null,
      reason: "Keep the broad direction",
    });
    const result = applyPreset(
      source,
      preset(
        "contrast",
        [
          {
            op: "set",
            target: doc("/lighting/contrast"),
            value: "hard editorial contrast",
          },
        ],
        [doc("/lighting")],
      ),
      { now: LATER },
    );

    expect(result.dna.lighting?.contrast).toBe("hard editorial contrast");
    expect(result.dna.directives).toEqual(source.directives);
  });

  it("composes presets deterministically and resolves enabled recipe steps", () => {
    const soft = preset(
      "soft",
      [
        {
          op: "set",
          target: doc("/lighting/contrast"),
          value: "soft glow",
        },
      ],
      [doc("/lighting")],
      ["lighting"],
    );
    const dramatic = preset(
      "dramatic",
      [
        {
          op: "set",
          target: doc("/lighting/contrast"),
          value: "dramatic contrast",
        },
        {
          op: "set",
          target: doc("/camera/angle"),
          value: "overhead",
        },
      ],
      [doc("/lighting"), doc("/camera")],
      ["camera"],
    );
    const unused = preset(
      "unused",
      [{ op: "set", target: doc("/mood/description"), value: "unused" }],
      [doc("/mood")],
    );
    const recipe: PresetRecipe = {
      id: "campaign",
      name: "Campaign Recipe",
      description: "Lighting followed by camera treatment.",
      steps: [
        { presetId: "soft", enabled: true },
        { presetId: "unused", enabled: false },
        { presetId: "dramatic", enabled: true },
      ],
      createdAt: NOW,
      updatedAt: NOW,
    };

    const composed = composePresets([soft, dramatic], {
      id: "composed",
      name: "Composed",
      now: NOW,
    });
    const resolved = resolvePresetRecipe(recipe, [soft, dramatic, unused], {
      now: NOW,
    });
    const result = applyPresetRecipe(dna(), recipe, [soft, dramatic, unused], {
      now: LATER,
    });

    expect(composed.sourcePresetIds).toEqual(["soft", "dramatic"]);
    expect(composed.tags).toEqual(["lighting", "camera"]);
    expect(resolved.sourcePresetIds).toEqual(["soft", "dramatic"]);
    expect(result.dna.lighting?.contrast).toBe("dramatic contrast");
    expect(result.dna.camera?.angle).toBe("overhead");
    expect(result.dna.mood?.description).toBe("calm");
  });

  it("continues safe operations while reporting unsafe or undeclared targets", () => {
    const result = applyPreset(
      dna(),
      preset(
        "mixed",
        [
          { op: "set", target: doc("/originalPrompt"), value: "replace" },
          {
            op: "set",
            target: doc("/camera/angle"),
            value: "eye level",
          },
          {
            op: "set",
            target: doc("/lighting/contrast"),
            value: "hard",
          },
        ],
        [doc("/camera")],
      ),
      { now: LATER },
    );

    expect(result.dna.originalPrompt).toBe("Original");
    expect(result.dna.camera?.angle).toBe("eye level");
    expect(result.dna.lighting?.contrast).toBe("soft");
    expect(result.issues.map((entry) => entry.code)).toEqual([
      "unsafe-preset-target",
      "preset-scope-violation",
    ]);
  });

  it("rejects prohibited footwear through the Prompt DNA validation boundary", () => {
    const source = dna();
    const result = applyPreset(
      source,
      preset(
        "unsafe-shoes",
        [
          {
            op: "set",
            target: {
              scope: "human",
              id: source.humans[0].id,
              path: "/footwear",
            },
            value: {
              entryId: "shoe-platform",
              silhouette: "low-profile-sneaker",
              soleProfile: "thick",
              color: "black",
              materialId: null,
            },
          },
        ],
        [
          {
            scope: "human",
            id: source.humans[0].id,
            path: "/footwear",
          },
        ],
      ),
      { now: LATER },
    );

    expect(result.applied).toBe(false);
    expect(result.dna).toBe(source);
    expect(result.issues[0]).toEqual(
      expect.objectContaining({
        code: "preset-operation-rejected",
      }),
    );
    expect(source.humans[0].footwear?.soleProfile).toBe("thin");
  });

  it("round-trips presets and recipes through a validated portable export", () => {
    const sourcePreset = preset(
      "camera",
      [{ op: "set", target: doc("/camera/angle"), value: "overhead" }],
      [doc("/camera")],
      ["camera"],
    );
    const recipe: PresetRecipe = {
      id: "recipe",
      name: "Camera recipe",
      description: "",
      steps: [{ presetId: "camera", enabled: true }],
      createdAt: NOW,
      updatedAt: NOW,
    };
    const serialized = exportPresetLibrary(
      [
        sourcePreset,
        composePresets([sourcePreset], {
          id: "portable-composition",
          name: "Portable composition",
          now: NOW,
        }),
      ],
      [recipe],
      LATER,
    );
    const restored = importPresetLibrary(serialized);

    expect(restored).toMatchObject({
      format: "prompt-dna-preset-library",
      version: 1,
      exportedAt: LATER,
      recipes: [recipe],
    });
    expect(restored.presets[0]).toEqual(sourcePreset);
    expect(restored.presets[1].sourcePresetIds).toEqual(["camera"]);
    expect(
      applyPresetRecipe(dna(), restored.recipes[0], restored.presets, {
        now: LATER,
      }).dna.camera?.angle,
    ).toBe("overhead");
  });

  it("rejects malformed, unsafe, and referentially invalid imports", () => {
    expect(() => importPresetLibrary("{")).toThrow(BoundaryValidationError);
    const sourcePreset = preset(
      "unsafe",
      [{ op: "set", target: doc("/directives"), value: [] }],
      [doc("/directives")],
    );
    expect(() =>
      exportPresetLibrary([sourcePreset], [], LATER),
    ).toThrow("semantic validation");
    const missingRecipe: PresetRecipe = {
      id: "missing",
      name: "Missing",
      description: "",
      steps: [{ presetId: "not-there", enabled: true }],
      createdAt: NOW,
      updatedAt: NOW,
    };
    expect(() =>
      exportPresetLibrary([], [missingRecipe], LATER),
    ).toThrow("semantic validation");
  });
});

function preset(
  id: string,
  operations: PresetDefinition["operations"],
  targets: DnaAddress[],
  tags: string[] = [],
): PresetDefinition {
  return {
    id,
    name: id,
    description: "",
    tags,
    targets,
    operations,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function doc(path: DnaAddress["path"]): DnaAddress {
  return { scope: "document", path };
}

function dna(): PromptDNA {
  const value = createPromptDNA({
    id: "dna-preset" as PromptDNAId,
    originalPrompt: "Original",
    goal: { title: "Campaign", intent: "Create campaign art" },
    now: NOW,
  });
  value.humans.push({
    id: "human-preset" as HumanId,
    kind: "human",
    role: "primary",
    identity: { profileId: null, name: "Ava", description: null },
    adultStatus: "adult-confirmed",
    appearance: { agePresentation: "adult", hair: null, features: [] },
    wardrobe: { outfitId: null, garments: [], stylingNotes: [] },
    footwear: {
      entryId: "shoe-slim" as never,
      silhouette: "low-profile-sneaker",
      soleProfile: "thin",
      color: "black",
      materialId: null,
    },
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
  value.lighting = {
    entryId: null,
    description: "soft key",
    details: [],
    direction: "side",
    contrast: "soft",
  };
  value.mood = {
    entryId: null,
    description: "calm",
    details: [],
  };
  return value;
}
