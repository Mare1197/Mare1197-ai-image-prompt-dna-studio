import { fixtureBase } from "../../../banks/core/fixture-base";
import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import type {
  BankEntryId,
  CreatureId,
  HumanId,
  PromptDNAId,
  VehicleId,
} from "../../shared-types/src";
import {
  createPromptDNA,
  type PromptDNA,
  type VehicleDNA,
} from "../../prompt-dna/src";
import { composePrompt } from "./compose";
import {
  PromptCompositionBlockedError,
  PromptCompositionSafetyError,
} from "./types";

const NOW = "2026-07-30T00:00:00.000Z";

describe("prompt composer", () => {
  it("is deterministic and does not compose timestamps or the raw original prompt", () => {
    const dna = sceneDna();
    const first = composePrompt(dna, { bankEntries: entries() });
    const changedTimestamp = structuredClone(dna);
    changedTimestamp.updatedAt = "2026-07-31T00:00:00.000Z";
    const second = composePrompt(changedTimestamp, { bankEntries: entries() });

    expect(first.cleanRenderPrompt).toBe(second.cleanRenderPrompt);
    expect(first.kind).toBe("CLEAN_RENDER_PROMPT");
    expect(first.cleanRenderPrompt).not.toContain(dna.originalPrompt);
    expect(first.cleanRenderPrompt).not.toMatch(/2026-/);
  });

  it("keeps human and creature descriptions in distinct ordered sections", () => {
    const result = composePrompt(sceneDna(), { bankEntries: entries() });

    expect(result.sections.map((section) => section.id)).toEqual(
      expect.arrayContaining(["humans", "creatures"]),
    );
    expect(result.sections.find((section) => section.id === "humans")?.text)
      .toContain("Human subjects:");
    expect(result.sections.find((section) => section.id === "creatures")?.text)
      .toContain("Creature subjects:");
    expect(result.cleanRenderPrompt.indexOf("Human subjects:")).toBeLessThan(
      result.cleanRenderPrompt.indexOf("Creature subjects:"),
    );
  });

  it("renders vehicle identity and customization layers independently", () => {
    const result = composePrompt(sceneDna(), { bankEntries: entries() });
    const vehicles = result.sections.find((section) => section.id === "vehicles")?.text ?? "";

    expect(vehicles).toContain("Mazda");
    expect(vehicles).toContain("RX-7");
    expect(vehicles).toContain("modification:");
    expect(vehicles).toContain("paint:");
    expect(vehicles).toContain("wrap:");
    expect(vehicles).toContain("livery:");
    expect(vehicles).toContain("decal:");
    expect(vehicles.indexOf("paint:")).toBeLessThan(vehicles.indexOf("wrap:"));
    expect(vehicles.indexOf("wrap:")).toBeLessThan(vehicles.indexOf("livery:"));
    expect(vehicles.indexOf("livery:")).toBeLessThan(vehicles.indexOf("decal:"));
  });

  it("preserves lock values and includes only accepted positive reframing", () => {
    const dna = sceneDna();
    dna.directives.push({
      id: "lock-paint",
      target: { scope: "vehicle", id: dna.vehicles[0].id, path: "/paint" },
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "brand color",
    });
    dna.positiveReframing = [
      {
        id: "accepted-slim",
        sourceRuleId: "footwear",
        originalRestriction: "restricted footwear",
        positiveInstruction:
          "Style the footwear with a sleek close-to-ground silhouette and a thin refined sole.",
        status: "accepted",
      },
      {
        id: "proposed-other",
        sourceRuleId: "other",
        originalRestriction: "draft",
        positiveInstruction: "Use a draft visual direction.",
        status: "proposed",
      },
    ];

    const result = composePrompt(dna, { bankEntries: entries() });
    const constraints =
      result.sections.find((section) => section.id === "critical-constraints")
        ?.text ?? "";
    expect(constraints).toContain("Keep vehicle vehicle-1 paint exactly");
    expect(constraints).toContain("thin refined sole");
    expect(constraints).not.toContain("draft visual direction");
    expect(result.preservedLocks).toEqual([
      { scope: "vehicle", id: dna.vehicles[0].id, path: "/paint" },
    ]);
    expect(result.acceptedReframingIds).toEqual(["accepted-slim"]);
  });

  it("uses primary, supporting, and accent style hierarchy in priority order", () => {
    const dna = sceneDna();
    dna.styles = [
      { entryId: id("style-editorial"), strength: 0.5, priority: 20 },
      { entryId: id("style-cinematic"), strength: 0.8, priority: 90 },
      { entryId: id("style-grain"), strength: 0.3, priority: 10 },
    ];

    const result = composePrompt(dna, { bankEntries: entries() });
    const visual =
      result.sections.find((section) => section.id === "visual-direction")
        ?.text ?? "";
    expect(visual).toMatch(
      /primary style: cinematic realism.*supporting style: editorial polish.*accent influence: fine grain texture/i,
    );
  });

  it("provides stable concise, detailed, and structured copy outputs", () => {
    const dna = sceneDna();
    const detailed = composePrompt(dna, {
      bankEntries: entries(),
      mode: "detailed",
    });
    const concise = composePrompt(dna, {
      bankEntries: entries(),
      mode: "concise",
    });

    expect(detailed.cleanRenderPrompt).toBe(detailed.detailedPrompt);
    expect(concise.cleanRenderPrompt).toBe(concise.concisePrompt);
    expect(concise.concisePrompt.length).toBeLessThan(detailed.detailedPrompt.length);
    expect(detailed.structuredText).toContain("Human subjects:\n");
    expect(detailed.structuredText).toContain("Vehicles:\n");
  });

  it("blocks unresolved compatibility conflicts instead of composing contradictions", () => {
    const dna = sceneDna();
    dna.styles = [{ entryId: id("style-cinematic"), strength: 0.8, priority: 90 }];
    dna.effects = [{ entryId: id("effect-conflict"), strength: 0.7, priority: 20 }];
    const conflicting = entries().map((entry) =>
      entry.id === "style-cinematic"
        ? { ...entry, conflictingItems: ["effect-conflict"] }
        : entry.id === "effect-conflict"
          ? { ...entry, conflictingItems: ["style-cinematic"] }
          : entry,
    );

    expect(() => composePrompt(dna, { bankEntries: conflicting })).toThrow(
      PromptCompositionBlockedError,
    );
  });

  it("blocks prohibited footwear and provider-specific language at composition boundaries", () => {
    const dna = sceneDna();
    const prohibited = entries().map((entry) =>
      entry.id === "footwear-low"
        ? {
            ...entry,
            displayName: "Chunky platform sneaker",
            description: "Oversized foam sole",
          }
        : entry,
    );
    expect(() => composePrompt(dna, { bankEntries: prohibited })).toThrow(
      PromptCompositionBlockedError,
    );

    const provider = entries().map((entry) =>
      entry.id === "location-city"
        ? {
            ...entry,
            promptFragment: "Hugging Face city rendering",
          }
        : entry,
    );
    expect(() => composePrompt(dna, { bankEntries: provider })).toThrow(
      PromptCompositionSafetyError,
    );
  });
});

function sceneDna(): PromptDNA {
  const dna = createPromptDNA({
    id: "dna-composer" as PromptDNAId,
    originalPrompt: "RAW_NOT_FOR_RENDER",
    goal: {
      title: "Night automotive editorial",
      intent: "Show distinct subjects sharing one cinematic street scene",
      usage: "campaign key art",
    },
    now: NOW,
  });
  dna.humans.push({
    id: "human-1" as HumanId,
    kind: "human",
    role: "primary",
    identity: {
      profileId: id("character-adult"),
      name: "Ava",
      description: "confident model",
    },
    adultStatus: "adult-confirmed",
    appearance: {
      agePresentation: "mature adult",
      hair: "black",
      features: ["defined cheekbones"],
    },
    wardrobe: {
      outfitId: null,
      garments: [
        {
          entryId: id("wardrobe-jacket"),
          layer: "outerwear",
          editorialAdultOnly: false,
          notes: [],
        },
      ],
      stylingNotes: ["tailored editorial styling"],
    },
    footwear: {
      entryId: id("footwear-low"),
      silhouette: "low-profile-sneaker",
      soleProfile: "thin",
      color: "black",
      materialId: null,
    },
    pose: null,
    styleSelections: [],
  });
  dna.creatures.push({
    id: "creature-1" as CreatureId,
    kind: "creature",
    role: "secondary",
    identity: {
      profileId: id("creature-kaiju"),
      name: "Morrow",
      creatureType: "kaiju",
      description: "watchful guardian",
    },
    anatomy: {
      bodyPlan: "upright reptilian",
      traits: ["long tail", "crown-like horns"],
    },
    scale: { label: "giant", relativeTo: "the skyline" },
    surface: {
      materialIds: [id("material-obsidian")],
      description: "rain-slick scales",
    },
    pose: null,
    styleSelections: [],
  });
  dna.vehicles.push(vehicle());
  dna.environment = {
    entryId: id("location-city"),
    description: "a rain-polished avenue",
    details: ["clear spatial separation between every subject"],
  };
  dna.camera = {
    entryId: id("camera-low"),
    description: "low viewpoint",
    details: [],
    lens: "35mm cinematic lens",
    angle: "three-quarter angle",
  };
  dna.composition = {
    entryId: null,
    description: "layered triangular arrangement",
    details: [],
    framing: "wide full scene",
  };
  dna.lighting = {
    entryId: id("lighting-neon"),
    description: "controlled highlights",
    details: [],
    direction: "side-lit",
    contrast: "high contrast",
  };
  dna.palette = {
    entryId: null,
    description: "cool night palette",
    details: [],
    colors: ["teal", "deep blue", "acid-lime accents"],
  };
  dna.mood = {
    entryId: null,
    description: "confident and mysterious",
    details: [],
  };
  return dna;
}

function vehicle(): VehicleDNA {
  return {
    id: "vehicle-1" as VehicleId,
    role: "primary",
    baseVehicle: {
      bankEntryId: id("vehicle-rx7"),
      manufacturer: "Mazda",
      model: "RX-7",
      generation: "FD",
      yearRange: "1992–2002",
      userCreated: false,
    },
    modification: {
      level: "widebody",
      bodyKitId: id("bodykit-aero"),
      aeroIds: [],
      stance: "low track stance",
      notes: [],
    },
    wheels: {
      entryId: id("wheels-forged"),
      description: "slender split-spoke wheels",
      color: "satin graphite",
    },
    paint: {
      entryId: id("paint-red"),
      color: "candy red",
      finish: "gloss",
    },
    wrap: {
      entryId: id("wrap-geo"),
      description: "angular teal geometry",
      coverage: "partial",
    },
    livery: {
      entryId: id("livery-racing"),
      description: "fictional endurance graphics",
      placement: ["doors", "rear quarters"],
    },
    decals: [
      {
        id: "decal-1",
        entryId: id("decal-number"),
        description: "number 23 roundel",
        placement: "driver door",
      },
    ],
    styleSelections: [],
  };
}

function entries(): BankEntry[] {
  return [
    entry("character", "character-adult", "adult editorial character"),
    entry("wardrobe", "wardrobe-jacket", "tailored leather jacket"),
    entry("wardrobe", "footwear-low", "low-profile canvas sneakers"),
    entry("creature", "creature-kaiju", "architectural kaiju"),
    entry("material", "material-obsidian", "obsidian-like surface"),
    entry("vehicle", "vehicle-rx7", "Mazda RX-7 FD"),
    entry("vehicle", "bodykit-aero", "sculpted widebody aero kit"),
    entry("vehicle", "wheels-forged", "forged split-spoke wheels"),
    entry("vehicle", "paint-red", "candy red paint"),
    entry("wrap", "wrap-geo", "angular geometric wrap"),
    entry("livery", "livery-racing", "fictional endurance livery"),
    entry("decal", "decal-number", "number roundel"),
    entry("location", "location-city", "neon metropolitan avenue"),
    entry("camera", "camera-low", "low three-quarter camera"),
    entry("lighting", "lighting-neon", "controlled neon rim light"),
    entry("style", "style-cinematic", "cinematic realism"),
    entry("style", "style-editorial", "editorial polish"),
    entry("style", "style-grain", "fine grain texture"),
    entry("effect", "effect-conflict", "soft atmospheric bloom"),
  ];
}

function entry(
  bank: BankEntry["bank"],
  entryId: string,
  promptFragment: string,
): BankEntry {
  return {
    ...fixtureBase(bank, "composer", entryId, promptFragment),
    promptFragment,
  };
}

function id(value: string): BankEntryId {
  return value as BankEntryId;
}

