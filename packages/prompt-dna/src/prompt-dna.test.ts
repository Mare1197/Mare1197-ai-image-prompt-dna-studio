import type {
  BankEntryId,
  HumanId,
  PromptDNAId,
  VehicleId,
} from "../../shared-types/src";
import { BoundaryValidationError } from "../../validation/src";
import {
  addDnaEntity,
  createPromptDNA,
  createPromptDNAFromRoughInput,
  diffPromptDNA,
  inheritPromptDNA,
  migratePromptDNA,
  mutatePromptDNA,
  removeDnaEntity,
  restorePromptDNA,
  serializePromptDNA,
  summarizePromptDNA,
  validatePromptDNA,
  type DnaAddress,
  type HumanSubjectDNA,
  type PromptDNA,
  type VehicleDNA,
} from ".";

const NOW = "2026-07-30T12:00:00.000Z";
const LATER = "2026-07-30T12:05:00.000Z";

describe("Prompt DNA schema and validation", () => {
  it("creates a partial framework-independent document", () => {
    const dna = createPromptDNA({
      id: "dna-1" as PromptDNAId,
      originalPrompt: "A silver coupe at night",
      now: NOW,
    });

    expect(dna.schemaVersion).toBe(1);
    expect(dna.humans).toEqual([]);
    expect(dna.creatures).toEqual([]);
    expect(dna.vehicles).toEqual([]);
    expect(dna.outputSettings.presetSize).toBe("landscape");
    expect(validatePromptDNA(dna).issues).toEqual([]);
  });

  it("converts rough fragments into valid partial DNA without replacing the source", () => {
    const dna = createPromptDNAFromRoughInput(
      "  red coupe,   rain soaked city  ",
      {
        id: "dna-rough" as PromptDNAId,
        projectIntent: "Automotive campaign",
        now: NOW,
      },
    );

    expect(dna.originalPrompt).toBe("red coupe,   rain soaked city");
    expect(dna.goal).toMatchObject({
      title: "Red coupe, rain soaked city",
      intent:
        "Automotive campaign. Visual brief: red coupe, rain soaked city",
    });
    expect(validatePromptDNA(dna).issues).toEqual([]);
  });

  it("keeps humans and creatures structurally separate", () => {
    const dna = withHuman();
    const invalid = structuredClone(dna) as PromptDNA & {
      humans: Array<HumanSubjectDNA & { anatomy: { traits: string[] } }>;
    };
    invalid.humans[0].anatomy = { traits: ["horns"] };

    const result = validatePromptDNA(invalid);

    expect(result.value).toBeNull();
    expect(result.issues.some((issue) => /unrecognized/i.test(issue.message))).toBe(
      true,
    );
  });

  it("rejects thick or platform footwear at the schema boundary", () => {
    const invalid = structuredClone(withHuman()) as unknown as {
      humans: Array<{ footwear: { soleProfile: string } }>;
    };
    invalid.humans[0].footwear.soleProfile = "platform";

    const result = validatePromptDNA(invalid);

    expect(result.value).toBeNull();
    expect(
      result.issues.some((issue) => issue.path === "/humans/0/footwear/soleProfile"),
    ).toBe(true);
  });

  it("requires confirmed adulthood for editorial adult-only garments", () => {
    const dna = withHuman();
    dna.humans[0].adultStatus = "unknown";
    dna.humans[0].wardrobe.garments.push({
      entryId: "garment-editorial" as BankEntryId,
      layer: "base",
      editorialAdultOnly: true,
      notes: [],
    });

    const result = validatePromptDNA(dna);

    expect(
      result.issues.some(
        (issue) => issue.code === "adult-wardrobe-requires-confirmed-adult",
      ),
    ).toBe(true);
  });

  it("reports duplicate entity IDs and unresolved stable addresses", () => {
    const dna = withHuman();
    dna.humans.push(structuredClone(dna.humans[0]));
    dna.directives.push({
      id: "directive-missing",
      target: {
        scope: "vehicle",
        id: "missing-vehicle" as VehicleId,
        path: "/paint/color",
      },
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 10,
      expectedValueHash: null,
      reason: null,
    });

    const result = validatePromptDNA(dna);

    expect(result.issues.some((issue) => issue.code === "duplicate-id")).toBe(
      true,
    );
    expect(
      result.issues.some((issue) => issue.code === "unresolved-dna-address"),
    ).toBe(true);
  });

  it("rejects array-index entity addressing", () => {
    const dna = withHuman();
    dna.directives.push({
      id: "directive-indexed",
      target: {
        scope: "document",
        path: "/humans/0/identity/name",
      },
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 1,
      expectedValueHash: null,
      reason: null,
    });

    expect(
      validatePromptDNA(dna).issues.some(
        (issue) => issue.code === "unstable-entity-address",
      ),
    ).toBe(true);
  });

  it("rejects unsupported provider adapter IDs", () => {
    const invalid = structuredClone(withHuman()) as unknown as {
      modelAdapter: { adapterId: string; modelId: null };
    };
    invalid.modelAdapter = {
      adapterId: "hugging-face",
      modelId: null,
    };

    const result = validatePromptDNA(invalid);

    expect(result.value).toBeNull();
    expect(
      result.issues.some(
        (issue) => issue.path === "/modelAdapter/adapterId",
      ),
    ).toBe(true);
  });
});

describe("Prompt DNA mutations and directives", () => {
  it("adds and removes multiple subjects without array-index addressing", () => {
    const dna = createPromptDNA({
      id: "dna-entities" as PromptDNAId,
      now: NOW,
    });
    const human = withHuman().humans[0];

    const added = addDnaEntity(dna, "human", human, LATER);
    const removed = removeDnaEntity(
      added.dna,
      "human",
      human.id,
      "2026-07-30T12:06:00.000Z",
    );

    expect(added.applied).toBe(true);
    expect(added.dna.humans).toHaveLength(1);
    expect(added.changes[0].target).toEqual({
      scope: "human",
      id: human.id,
      path: "/",
    });
    expect(removed.applied).toBe(true);
    expect(removed.dna.humans).toEqual([]);
  });

  it("does not silently remove an entity with dependent directives", () => {
    const dna = withHuman();
    dna.directives.push({
      id: "lock-name",
      target: humanNameAddress(),
      lock: "approximate",
      change: "preserve",
      randomization: "disabled",
      priority: 10,
      expectedValueHash: null,
      reason: null,
    });

    const result = removeDnaEntity(dna, "human", dna.humans[0].id, LATER);

    expect(result.applied).toBe(false);
    expect(result.issues[0].code).toBe("entity-has-dependent-directives");
    expect(result.dna.humans).toHaveLength(1);
  });

  it("preserves exact locks across serialization and blocks mutation", () => {
    const dna = withHuman();
    const target = humanNameAddress();
    dna.directives.push({
      id: "lock-name",
      target,
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "Identity must stay exact",
    });
    const restored = restorePromptDNA(serializePromptDNA(dna));

    const result = mutatePromptDNA(
      restored,
      [{ op: "set", target, value: "Changed name" }],
      { now: LATER },
    );

    expect(restored.directives[0].lock).toBe("exact");
    expect(result.applied).toBe(false);
    expect(result.issues[0].code).toBe("exact-lock-blocked-mutation");
    expect(result.dna.humans[0].identity.name).toBe("Ava");
  });

  it("round-trips exclusions and randomization directives", () => {
    const dna = withHuman();
    dna.directives.push({
      id: "randomize-pose",
      target: {
        scope: "human",
        id: dna.humans[0].id,
        path: "/pose",
      },
      lock: "none",
      change: "regenerate",
      randomization: "required",
      priority: 2,
      expectedValueHash: null,
      reason: "Explore pose",
    });
    dna.exclusions.push({
      id: "exclude-platform",
      target: {
        scope: "human",
        id: dna.humans[0].id,
        path: "/footwear",
      },
      kind: "property",
      value: "platform sole",
      source: "policy",
      hard: true,
    });

    const restored = restorePromptDNA(serializePromptDNA(dna));

    expect(restored.directives[0].randomization).toBe("required");
    expect(restored.exclusions[0]).toMatchObject({
      value: "platform sole",
      hard: true,
    });
  });

  it("allows approximate locks while retaining their directive", () => {
    const dna = withHuman();
    const target = humanNameAddress();
    dna.directives.push({
      id: "approx-name",
      target,
      lock: "approximate",
      change: "flexible",
      randomization: "allowed",
      priority: 10,
      expectedValueHash: null,
      reason: null,
    });

    const result = mutatePromptDNA(
      dna,
      [{ op: "set", target, value: "Ava Stone" }],
      { now: LATER },
    );

    expect(result.applied).toBe(true);
    expect(result.dna.humans[0].identity.name).toBe("Ava Stone");
    expect(result.dna.directives[0].lock).toBe("approximate");
  });

  it("enforces change-only scopes", () => {
    const dna = withHuman();
    const allowed: DnaAddress = {
      scope: "human",
      id: dna.humans[0].id,
      path: "/identity",
    };
    const result = mutatePromptDNA(
      dna,
      [
        {
          op: "set",
          target: {
            scope: "human",
            id: dna.humans[0].id,
            path: "/appearance/hair",
          },
          value: "silver",
        },
      ],
      { allowedTargets: [allowed], now: LATER },
    );

    expect(result.applied).toBe(false);
    expect(result.issues[0].code).toBe("change-only-scope-violation");
  });

  it("rejects mutations that would make a valid document invalid", () => {
    const dna = withHuman();
    const result = mutatePromptDNA(
      dna,
      [
        {
          op: "remove",
          target: humanNameAddress(),
        },
      ],
      { now: LATER },
    );

    expect(result.applied).toBe(false);
    expect(result.dna).toBe(dna);
    expect(dna.humans[0].identity).toHaveProperty("name");
  });
});

describe("Prompt DNA inheritance, diff, migration, and summaries", () => {
  it("creates an inherited branch without changing its parent", () => {
    const parent = withHuman();
    parent.directives.push({
      id: "lock-hair",
      target: {
        scope: "human",
        id: parent.humans[0].id,
        path: "/appearance/hair",
      },
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: null,
    });

    const result = inheritPromptDNA(parent, {
      id: "dna-child" as PromptDNAId,
      branchName: "Cinematic",
      variationNumber: 1,
      operations: [
        {
          op: "set",
          target: { scope: "document", path: "/originalPrompt" },
          value: "A cinematic silver coupe at night",
        },
      ],
      now: LATER,
    });

    expect(result.applied).toBe(true);
    expect(parent.originalPrompt).toBe("Portrait");
    expect(result.dna.originalPrompt).toContain("cinematic");
    expect(result.dna.variation?.parentDnaId).toBe(parent.id);
    expect(result.dna.variation?.locked).toEqual([
      parent.directives[0].target,
    ]);
  });

  it("reports stable entity-addressed DNA diffs", () => {
    const before = withHuman();
    const after = structuredClone(before);
    after.humans[0].appearance.hair = "silver";

    const diff = diffPromptDNA(before, after);

    expect(diff).toContainEqual({
      path: "/humans/human-1/appearance/hair",
      before: "black",
      after: "silver",
      kind: "changed",
    });
    expect(diff.some((entry) => entry.path === "/updatedAt")).toBe(false);
  });

  it("migrates a deterministic legacy v0 document to v1", () => {
    const legacy = {
      schemaVersion: 0,
      id: "legacy-dna",
      projectId: null,
      originalPrompt: "Legacy prompt",
      goal: { title: "Launch", intent: "Product image" },
      createdAt: NOW,
      updatedAt: LATER,
    };

    const first = migratePromptDNA(legacy);
    const second = migratePromptDNA(legacy);

    expect(first).toEqual(second);
    expect(first.schemaVersion).toBe(1);
    expect(first.createdAt).toBe(NOW);
    expect(first.updatedAt).toBe(LATER);
  });

  it("rejects unsupported schema versions clearly", () => {
    expect(() =>
      migratePromptDNA({ schemaVersion: 99 }),
    ).toThrow(BoundaryValidationError);
  });

  it("produces a stable human-readable provider-neutral summary", () => {
    const dna = withHuman();
    dna.vehicles.push(vehicle());
    dna.goal.title = "Night campaign";

    const summary = summarizePromptDNA(dna);

    expect(summary).toContain("Goal: Night campaign");
    expect(summary).toContain("1 human");
    expect(summary).toContain("1 vehicle");
    expect(summary).not.toMatch(/Hugging Face|Gradio|provider/i);
  });
});

function withHuman(): PromptDNA {
  const dna = createPromptDNA({
    id: "dna-human" as PromptDNAId,
    originalPrompt: "Portrait",
    now: NOW,
  });
  dna.humans.push({
    id: "human-1" as HumanId,
    kind: "human",
    role: "primary",
    identity: {
      profileId: null,
      name: "Ava",
      description: null,
    },
    adultStatus: "adult-confirmed",
    appearance: {
      agePresentation: "adult",
      hair: "black",
      features: [],
    },
    wardrobe: {
      outfitId: null,
      garments: [],
      stylingNotes: [],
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

function humanNameAddress(): DnaAddress {
  return {
    scope: "human",
    id: "human-1" as HumanId,
    path: "/identity/name",
  };
}
