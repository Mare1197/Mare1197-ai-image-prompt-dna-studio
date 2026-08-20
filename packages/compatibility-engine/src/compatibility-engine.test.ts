import { fixtureBase } from "../../../banks/core/fixture-base";
import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import type {
  BankEntryId,
  CreatureId,
  HumanId,
  PromptDNAId,
  ReferenceId,
  VehicleId,
} from "../../shared-types/src";
import {
  createPromptDNA,
  type PromptDNA,
  type VehicleDNA,
} from "../../prompt-dna/src";
import { createPositiveReframing } from "../../positive-reframing/src";
import { analyzeCompatibility } from "./analyze";
import { applyCompatibilityRepairs } from "./repair";

const NOW = "2026-07-30T00:00:00.000Z";
const LATER = "2026-07-30T01:00:00.000Z";

describe("compatibility engine", () => {
  it("removes the lower-priority bank conflict and explains the immutable repair", () => {
    const dna = baseDna();
    dna.styles = [{ entryId: id("style-a"), strength: 0.8, priority: 90 }];
    dna.effects = [{ entryId: id("effect-b"), strength: 0.7, priority: 20 }];
    const entries = [
      bank("style", "style-a", ["effect-b"]),
      bank("effect", "effect-b", ["style-a"]),
    ];

    const report = analyzeCompatibility(dna, { bankEntries: entries });
    expect(report.diagnostics[0]).toMatchObject({
      code: "bank-conflict",
      resolution: "remove-lower-priority",
      autoRepairable: true,
    });
    expect(report.repairs[0]?.explanation).toContain("higher-priority");

    const result = applyCompatibilityRepairs(dna, report, undefined, LATER);
    expect(result.applied).toBe(true);
    expect(result.dna.effects).toEqual([]);
    expect(result.dna.styles).toEqual(dna.styles);
    expect(dna.effects).toHaveLength(1);
  });

  it("preserves exact then approximate locks before numeric priority", () => {
    const entries = [
      bank("style", "style-a", ["effect-b"]),
      bank("effect", "effect-b", ["style-a"]),
    ];
    for (const lock of ["exact", "approximate"] as const) {
      const dna = baseDna();
      dna.styles = [{ entryId: id("style-a"), strength: 0.8, priority: 5 }];
      dna.effects = [{ entryId: id("effect-b"), strength: 0.7, priority: 99 }];
      dna.directives = [
        {
          id: `lock-${lock}`,
          target: { scope: "document", path: "/styles" },
          lock,
          change: "preserve",
          randomization: "disabled",
          priority: 1,
          expectedValueHash: null,
          reason: "test",
        },
      ];

      const report = analyzeCompatibility(dna, { bankEntries: entries });
      expect(report.repairs).toHaveLength(1);
      const result = applyCompatibilityRepairs(dna, report, undefined, LATER);
      expect(result.dna.styles).toHaveLength(1);
      expect(result.dna.effects).toEqual([]);
    }
  });

  it("splits equally valuable conflicts into branches and asks only for central-goal changes", () => {
    const dna = baseDna();
    dna.styles = [{ entryId: id("style-a"), strength: 0.8, priority: 80 }];
    dna.effects = [{ entryId: id("effect-b"), strength: 0.7, priority: 80 }];
    let report = analyzeCompatibility(dna, {
      bankEntries: [
        bank("style", "style-a", ["effect-b"]),
        bank("effect", "effect-b", ["style-a"]),
      ],
    });
    expect(report.branches).toHaveLength(1);
    expect(report.requiresUserDecision).toBe(false);

    const centralDna = baseDna();
    centralDna.environment = {
      entryId: id("location-a"),
      description: "City",
      details: [],
    };
    const centralVehicle = vehicle();
    centralVehicle.baseVehicle.bankEntryId = id("vehicle-b");
    centralDna.vehicles.push(centralVehicle);
    report = analyzeCompatibility(centralDna, {
      bankEntries: [
        bank("location", "location-a", ["vehicle-b"]),
        bank("vehicle", "vehicle-b", ["location-a"]),
      ],
    });
    expect(report.requiresUserDecision).toBe(true);
    expect(report.repairs).toHaveLength(0);
  });

  it("blocks prohibited footwear and respects an exact lock", () => {
    const dna = withHuman();
    dna.directives = [
      {
        id: "lock-footwear",
        target: { scope: "human", id: dna.humans[0].id, path: "/footwear" },
        lock: "exact",
        change: "preserve",
        randomization: "disabled",
        priority: 100,
        expectedValueHash: null,
        reason: "user lock",
      },
    ];
    const prohibited = {
      ...bank("wardrobe", "footwear-low"),
      displayName: "Chunky platform sneaker",
      description: "Oversized foam sole",
    };

    const report = analyzeCompatibility(dna, { bankEntries: [prohibited] });
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "prohibited-footwear",
        resolution: "ask-user",
        autoRepairable: false,
      }),
    );
    expect(report.repairs).toHaveLength(0);
  });

  it("repairs adult-editorial wardrobe only when the subject is adult-confirmed", () => {
    const dna = withHuman();
    dna.humans[0].adultStatus = "unknown";
    dna.humans[0].wardrobe.garments = [
      {
        entryId: id("lingerie-editorial"),
        layer: "base",
        editorialAdultOnly: true,
        notes: [],
      },
      {
        entryId: id("jacket"),
        layer: "outerwear",
        editorialAdultOnly: false,
        notes: [],
      },
    ];

    const report = analyzeCompatibility(dna);
    const result = applyCompatibilityRepairs(dna, report, undefined, LATER);
    expect(result.applied).toBe(true);
    expect(result.dna.humans[0].wardrobe.garments).toEqual([
      expect.objectContaining({ entryId: "jacket" }),
    ]);
  });

  it("surfaces subject/reference separation and vehicle-layer inconsistencies", () => {
    const dna = withHuman();
    dna.humans[0].identity.profileId = id("creature-profile");
    dna.creatures.push({
      id: "creature-1" as CreatureId,
      kind: "creature",
      role: "secondary",
      identity: {
        profileId: id("character-profile"),
        name: "Kaiju",
        creatureType: "kaiju",
        description: null,
      },
      anatomy: { bodyPlan: "quadruped", traits: [] },
      scale: null,
      surface: null,
      pose: null,
      styleSelections: [],
    });
    dna.references.push({
      referenceId: "ref-1" as ReferenceId,
      roles: ["characterIdentity", "monsterDesign"],
      priority: 50,
      weight: 0.8,
      crop: null,
      focusRegions: [],
      state: "include",
      locked: false,
      notes: "",
      populatedTargets: [],
    });
    const car = vehicle();
    car.wrap = {
      entryId: id("wrong-wrap"),
      description: null,
      coverage: "full",
    };
    dna.vehicles.push(car);

    const report = analyzeCompatibility(dna, {
      bankEntries: [
        bank("creature", "creature-profile"),
        bank("character", "character-profile"),
        bank("style", "wrong-wrap"),
      ],
    });
    expect(report.diagnostics.map((item) => item.code)).toEqual(
      expect.arrayContaining([
        "human-creature-profile-mismatch",
        "human-creature-reference-conflict",
        "vehicle-layer-mismatch",
      ]),
    );
    const repaired = applyCompatibilityRepairs(dna, report, undefined, LATER);
    expect(repaired.dna.vehicles[0].wrap).toBeNull();
    expect(repaired.dna.vehicles[0].baseVehicle).toEqual(car.baseVehicle);
  });

  it("detects camera, style-load, environment, and vehicle identity conflicts", () => {
    const dna = baseDna();
    dna.camera = {
      entryId: null,
      description: "macro telephoto",
      details: [],
      lens: "macro telephoto",
      angle: null,
    };
    dna.environment = {
      entryId: null,
      description: "sealed indoor studio during heavy rain",
      details: [],
    };
    dna.styles = ["a", "b", "c", "d"].map((entryId, index) => ({
      entryId: id(entryId),
      strength: 0.8,
      priority: index,
    }));
    const car = vehicle();
    car.baseVehicle.bankEntryId = id("vehicle-rx7");
    car.baseVehicle.model = "Supra";
    dna.vehicles.push(car);
    const vehicleEntry = {
      ...bank("vehicle", "vehicle-rx7"),
      data: {
        kind: "base-vehicle",
        manufacturer: "Mazda",
        model: "RX-7",
      },
    };

    const report = analyzeCompatibility(dna, {
      bankEntries: [vehicleEntry],
    });
    expect(report.diagnostics.map((item) => item.code)).toEqual(
      expect.arrayContaining([
        "camera-conflict",
        "style-overload",
        "environment-conflict",
        "vehicle-identity-mismatch",
      ]),
    );
    expect(report.repairs).toContainEqual(
      expect.objectContaining({
        diagnosticId: expect.stringContaining("style-overload"),
      }),
    );
  });
});

describe("positive reframing", () => {
  it("turns exclusions and diagnostics into direct visual instructions", () => {
    const dna = withHuman();
    dna.exclusions = [
      {
        id: "rule-footwear",
        target: { scope: "human", id: dna.humans[0].id, path: "/footwear" },
        kind: "term",
        value: "no platform or chunky shoes",
        source: "policy",
        hard: true,
      },
      {
        id: "rule-gore",
        target: null,
        kind: "term",
        value: "no graphic gore",
        source: "policy",
        hard: true,
      },
    ];
    dna.styles = ["a", "b", "c", "d"].map((entryId) => ({
      entryId: id(entryId),
      strength: 0.7,
      priority: 50,
    }));
    const report = analyzeCompatibility(dna);

    const reframed = createPositiveReframing(dna, report);
    expect(reframed.instructions).toEqual(
      expect.arrayContaining([
        expect.stringContaining("thin, refined sole"),
        expect.stringContaining("intact, non-graphic surfaces"),
        expect.stringContaining("one primary visual style"),
      ]),
    );
    expect(reframed.instructions.join(" ")).not.toMatch(
      /\b(do not|don't|never|avoid|exclude|without|no)\b/i,
    );
    expect(reframed.records.every((record) => record.status === "proposed")).toBe(true);
  });
});

function baseDna(): PromptDNA {
  return createPromptDNA({
    id: "dna-compat" as PromptDNAId,
    originalPrompt: "A scene",
    now: NOW,
  });
}

function withHuman(): PromptDNA {
  const dna = baseDna();
  dna.humans.push({
    id: "human-1" as HumanId,
    kind: "human",
    role: "primary",
    identity: { profileId: null, name: "Ava", description: null },
    adultStatus: "adult-confirmed",
    appearance: { agePresentation: "adult", hair: null, features: [] },
    wardrobe: { outfitId: null, garments: [], stylingNotes: [] },
    footwear: {
      entryId: id("footwear-low"),
      silhouette: "low-profile-sneaker",
      soleProfile: "thin",
      color: null,
      materialId: null,
    },
    pose: null,
    styleSelections: [],
  });
  return dna;
}

function vehicle(): VehicleDNA {
  return {
    id: "vehicle-1" as VehicleId,
    role: "primary",
    baseVehicle: {
      bankEntryId: null,
      manufacturer: "Mazda",
      model: "RX-7",
      generation: "FD",
      yearRange: null,
      userCreated: false,
    },
    modification: {
      level: "drift-tuned",
      bodyKitId: null,
      aeroIds: [],
      stance: null,
      notes: [],
    },
    wheels: null,
    paint: null,
    wrap: null,
    livery: null,
    decals: [],
    styleSelections: [],
  };
}

function bank(
  bankType: BankEntry["bank"],
  entryId: string,
  conflictingItems: string[] = [],
): BankEntry {
  return {
    ...fixtureBase(bankType, "test", entryId, entryId),
    conflictingItems,
  };
}

function id(value: string): BankEntryId {
  return value as BankEntryId;
}
