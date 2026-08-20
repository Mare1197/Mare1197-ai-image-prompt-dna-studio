import type {
  BankEntryId,
  CreatureId,
  HumanId,
  PromptDNAId,
  VehicleId,
} from "../../shared-types/src";
import {
  applyDnaTargetState,
  createPromptDNA,
  listPopulatedDnaStateTargets,
  mutatePromptDNA,
  readDnaTargetState,
  restorePromptDNA,
  serializePromptDNA,
  type DnaAddress,
  type PromptDNA,
} from ".";

const NOW = "2026-07-31T10:00:00.000Z";
const LATER = "2026-07-31T10:05:00.000Z";

describe("generic Prompt DNA target state", () => {
  it("applies document state and lets a structured root cover nested fields", () => {
    const dna = populatedDna();
    const camera: DnaAddress = {
      scope: "document",
      path: "/camera",
    };
    const locked = applyDnaTargetState(
      dna,
      camera,
      {
        lock: "exact",
        change: "preserve",
      },
      { now: LATER },
    );
    expect(locked.applied).toBe(true);
    const result = applyDnaTargetState(
      locked.dna,
      camera,
      {
        randomization: "required",
        excluded: true,
      },
      {
        now: LATER,
        exclusionValue: "camera treatment",
      },
    );

    expect(result.applied).toBe(true);
    const restored = restorePromptDNA(serializePromptDNA(result.dna));
    expect(readDnaTargetState(restored, camera)).toMatchObject({
      lock: "exact",
      change: "preserve",
      randomization: "required",
      excluded: true,
      inherited: false,
      targetExists: true,
    });
    expect(
      readDnaTargetState(restored, {
        scope: "document",
        path: "/camera/lens",
      }),
    ).toMatchObject({
      lock: "exact",
      change: "preserve",
      randomization: "required",
      excluded: true,
      inherited: true,
    });
    expect(
      mutatePromptDNA(restored, [
        {
          op: "set",
          target: { scope: "document", path: "/camera/lens" },
          value: "85mm",
        },
      ]).issues[0]?.code,
    ).toBe("exact-lock-blocked-mutation");
  });

  it("applies a human root lock that protects every nested human field", () => {
    const dna = populatedDna();
    const root: DnaAddress = {
      scope: "human",
      id: dna.humans[0].id,
      path: "/",
    };
    const locked = applyDnaTargetState(dna, root, {
      lock: "exact",
      change: "preserve",
    });

    expect(locked.applied).toBe(true);
    expect(
      readDnaTargetState(locked.dna, {
        ...root,
        path: "/identity/name",
      }),
    ).toMatchObject({ lock: "exact", inherited: true });
    const mutation = mutatePromptDNA(locked.dna, [
      {
        op: "set",
        target: { ...root, path: "/identity/name" },
        value: "Changed identity",
      },
    ]);
    expect(mutation.applied).toBe(false);
    expect(mutation.dna.humans[0].identity.name).toBe("Ava");
  });

  it("supports creature targets while keeping state changes schema-valid", () => {
    const dna = populatedDna();
    const surface: DnaAddress = {
      scope: "creature",
      id: dna.creatures[0].id,
      path: "/surface",
    };
    const result = applyDnaTargetState(dna, surface, {
      lock: "approximate",
      change: "flexible",
      randomization: "allowed",
      excluded: true,
    });

    expect(result.applied).toBe(true);
    expect(readDnaTargetState(result.dna, surface)).toMatchObject({
      lock: "approximate",
      change: "flexible",
      randomization: "allowed",
      excluded: true,
    });
    expect(
      result.dna.exclusions.find(
        (exclusion) =>
          exclusion.target?.scope === "creature" &&
          exclusion.target.path === "/surface",
      ),
    ).toMatchObject({ source: "user", hard: false });
  });

  it("supports vehicle roots and rejects unstable document entity paths", () => {
    const dna = populatedDna();
    const vehicleRoot: DnaAddress = {
      scope: "vehicle",
      id: dna.vehicles[0].id,
      path: "/",
    };
    const result = applyDnaTargetState(dna, vehicleRoot, {
      change: "regenerate",
      randomization: "required",
    });
    expect(result.applied).toBe(true);
    expect(
      readDnaTargetState(result.dna, {
        ...vehicleRoot,
        path: "/wrap/description",
      }),
    ).toMatchObject({
      change: "regenerate",
      randomization: "required",
      inherited: true,
    });

    const invalid = applyDnaTargetState(
      result.dna,
      { scope: "document", path: "/vehicles/0/wrap" },
      { lock: "exact" },
    );
    expect(invalid.applied).toBe(false);
    expect(invalid.issues[0]?.code).toBe("unstable-entity-address");
  });

  it("enumerates populated document and stable entity targets without array indexes", () => {
    const targets = listPopulatedDnaStateTargets(populatedDna());
    const keys = targets.map((target) => target.key);

    expect(keys).toContain("document/");
    expect(keys).toContain("document/camera/lens");
    expect(keys).toContain("human:human-1/");
    expect(keys).toContain("human:human-1/identity/name");
    expect(keys).toContain("creature:creature-1/surface/description");
    expect(keys).toContain("vehicle:vehicle-1/wrap/description");
    expect(keys.some((key) => /document\/(?:humans|creatures|vehicles)\//.test(key))).toBe(
      false,
    );
  });
});

function populatedDna(): PromptDNA {
  const dna = createPromptDNA({
    id: "dna-state" as PromptDNAId,
    originalPrompt: "Ava and a creature beside a wrapped coupe",
    goal: {
      title: "Campaign",
      intent: "Create a structured campaign image",
    },
    now: NOW,
  });
  dna.camera = {
    entryId: null,
    description: "Controlled observational camera",
    details: [],
    lens: "35mm",
    angle: "eye level",
  };
  dna.humans.push({
    id: "human-1" as HumanId,
    kind: "human",
    role: "primary",
    identity: {
      profileId: null,
      name: "Ava",
      description: "Adult campaign model",
    },
    adultStatus: "adult-confirmed",
    appearance: {
      agePresentation: "adult",
      hair: "black",
      features: ["freckles"],
    },
    wardrobe: {
      outfitId: null,
      garments: [],
      stylingNotes: ["editorial tailoring"],
    },
    footwear: {
      entryId: "footwear-low" as BankEntryId,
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
      profileId: null,
      name: "Sentinel",
      creatureType: "biomechanical guardian",
      description: "A distinct non-human guardian",
    },
    anatomy: {
      bodyPlan: "quadruped",
      traits: ["long limbs"],
    },
    scale: {
      label: "large",
      relativeTo: "the vehicle",
    },
    surface: {
      materialIds: [],
      description: "brushed graphite plates",
    },
    pose: null,
    styleSelections: [],
  });
  dna.vehicles.push({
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
      level: "street-tuned",
      bodyKitId: null,
      aeroIds: [],
      stance: "low balanced stance",
      notes: [],
    },
    wheels: null,
    paint: null,
    wrap: {
      entryId: null,
      description: "satin charcoal wrap",
      coverage: "full",
    },
    livery: null,
    decals: [],
    styleSelections: [],
  });
  return dna;
}
