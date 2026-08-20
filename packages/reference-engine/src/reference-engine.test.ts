import {
  REFERENCE_ROLES,
  type CreatureId,
  type HumanId,
  type PromptDNAId,
  type PromptVersionId,
  type ReferenceId,
  type VehicleId,
} from "../../shared-types/src";
import {
  createPromptDNA,
  type DnaAddress,
  type PromptDNA,
} from "../../prompt-dna/src";
import {
  MINIMUM_SUPPORTED_ACTIVE_REFERENCES,
  REFERENCE_ROLE_POLICIES,
  analyzeReferenceConfiguration,
  applyReferenceExtractions,
  createReferenceEngineState,
  linkReferencesToPromptVersion,
  listActiveReferences,
  proposeReferenceExtractions,
  referenceRoleAllowsTarget,
  registerReference,
  removeReference,
  replaceReferenceSourceVersion,
  setReferenceLock,
  unlockReference,
  updateReference,
  type ReferenceAssetVersionId,
  type ReferenceExtractionCandidate,
  type ReferenceRegistration,
} from "./index";

const NOW = "2026-07-30T00:00:00.000Z";
const LATER = "2026-07-30T01:00:00.000Z";
const V1 = "prompt-reference::V1" as PromptVersionId;
const V2 = "prompt-reference::V2" as PromptVersionId;

describe("reference engine", () => {
  it("covers every reference role with explicit target policy", () => {
    expect(Object.keys(REFERENCE_ROLE_POLICIES).sort()).toEqual(
      [...REFERENCE_ROLES].sort(),
    );
    for (const role of REFERENCE_ROLES) {
      expect(REFERENCE_ROLE_POLICIES[role].label.length).toBeGreaterThan(0);
      expect(
        REFERENCE_ROLE_POLICIES[role].targetRules.length,
      ).toBeGreaterThan(0);
    }
    expect(REFERENCE_ROLE_POLICIES.composition.label).toBe(
      "Whole composition",
    );
    expect(
      referenceRoleAllowsTarget(
        "cameraAngle",
        doc("/camera/angle"),
      ),
    ).toBe(true);
    expect(
      referenceRoleAllowsTarget(
        "cameraAngle",
        doc("/lighting/direction"),
      ),
    ).toBe(false);
    expect(
      referenceRoleAllowsTarget("face", human("/appearance/features")),
    ).toBe(true);
    expect(
      referenceRoleAllowsTarget(
        "monsterSurface",
        creature("/surface/description"),
      ),
    ).toBe(true);
    expect(
      referenceRoleAllowsTarget("wrap", vehicle("/wrap/description")),
    ).toBe(true);
  });

  it("manages more than four active versioned references without a fixed cap", () => {
    let state = createReferenceEngineState(dna());
    for (let index = 1; index <= 6; index += 1) {
      const result = registerReference(
        state,
        registration(index, {
          priority: index * 10,
          roles: index === 1 ? [...REFERENCE_ROLES] : ["style"],
          crop:
            index === 1
              ? { x: 0.1, y: 0.1, width: 0.8, height: 0.8 }
              : null,
          focusRegions:
            index === 1
              ? [{ x: 0.2, y: 0.2, width: 0.2, height: 0.2 }]
              : [],
          notes: `reference ${index}`,
        }),
        { now: LATER },
      );
      expect(result.applied).toBe(true);
      state = result.state;
    }

    const active = listActiveReferences(state);
    expect(MINIMUM_SUPPORTED_ACTIVE_REFERENCES).toBe(4);
    expect(active).toHaveLength(6);
    expect(active.map((item) => item.reference.priority)).toEqual([
      60, 50, 40, 30, 20, 10,
    ]);
    expect(active.at(-1)?.reference).toMatchObject({
      roles: [...REFERENCE_ROLES],
      priority: 10,
      weight: 0.5,
      state: "include",
      locked: false,
      notes: "reference 1",
    });
    expect(active.at(-1)?.reference.crop).toEqual({
      x: 0.1,
      y: 0.1,
      width: 0.8,
      height: 0.8,
    });
    expect(active.at(-1)?.versionLink).toMatchObject({
      assetId: "asset-1",
      assetVersionId: "asset-version-1",
      promptVersionId: V1,
    });
  });

  it("requires immutable source-version links for existing DNA references", () => {
    const value = dna();
    value.references.push(reference(1));
    expect(() => createReferenceEngineState(value)).toThrow(
      "Missing version link",
    );
    expect(() =>
      createReferenceEngineState(value, [
        {
          referenceId: refId(1),
          assetId: "asset-1",
          assetVersionId: versionId(1),
          promptVersionId: V1,
        },
      ]),
    ).not.toThrow();
  });

  it("updates every reference control while making lock changes explicit", () => {
    const created = registerReference(
      createReferenceEngineState(dna()),
      registration(1, { locked: true }),
      { now: LATER },
    );
    expect(created.applied).toBe(true);
    const locked = created.state;

    const blockedUpdate = updateReference(locked, refId(1), {
      notes: "changed silently",
    });
    expect(blockedUpdate.applied).toBe(false);
    expect(blockedUpdate.state).toBe(locked);
    expect(blockedUpdate.issues[0].code).toBe("locked-reference");
    expect(removeReference(locked, refId(1)).applied).toBe(false);
    expect(
      replaceReferenceSourceVersion(locked, refId(1), {
        assetId: "replacement",
        assetVersionId: "replacement-v2" as ReferenceAssetVersionId,
      }).applied,
    ).toBe(false);

    const unlocked = unlockReference(locked, refId(1), { now: LATER });
    expect(unlocked.applied).toBe(true);
    const updated = updateReference(
      unlocked.state,
      refId(1),
      {
        roles: ["lighting", "mood"],
        priority: 91,
        weight: 0.9,
        crop: { x: 0, y: 0, width: 0.75, height: 0.75 },
        focusRegions: [{ x: 0.1, y: 0.1, width: 0.2, height: 0.2 }],
        state: "ignore",
        notes: "reviewed controls",
      },
      { now: LATER },
    );
    expect(updated.applied).toBe(true);
    expect(updated.state.dna.references[0]).toMatchObject({
      roles: ["lighting", "mood"],
      priority: 91,
      weight: 0.9,
      state: "ignore",
      notes: "reviewed controls",
      locked: false,
    });

    const relocked = setReferenceLock(
      updated.state,
      refId(1),
      true,
      { now: LATER },
    );
    expect(relocked.applied).toBe(true);
    const linked = linkReferencesToPromptVersion(
      relocked.state,
      V2,
      [refId(1)],
    );
    expect(linked.applied).toBe(true);
    expect(linked.state.versionLinks[0].promptVersionId).toBe(V2);
    expect(linked.state.dna.references[0].locked).toBe(true);
  });

  it("rejects invalid roles, weights, priorities, crops, and focus regions atomically", () => {
    const state = createReferenceEngineState(dna());
    const emptyRoles = registerReference(
      state,
      registration(1, { roles: [] }),
    );
    expect(emptyRoles.applied).toBe(false);
    expect(emptyRoles.issues[0].code).toBe("reference-role-required");

    const duplicateRoles = registerReference(
      state,
      registration(1, { roles: ["style", "style"] }),
    );
    expect(duplicateRoles.applied).toBe(false);
    expect(duplicateRoles.issues[0].code).toBe("duplicate-reference-role");

    for (const invalid of [
      registration(1, { weight: 1.1 }),
      registration(1, { priority: -1 }),
      registration(1, {
        crop: { x: 0.8, y: 0, width: 0.4, height: 1 },
      }),
      registration(1, {
        focusRegions: [{ x: 0, y: 0.9, width: 1, height: 0.2 }],
      }),
    ]) {
      const result = registerReference(state, invalid);
      expect(result.applied).toBe(false);
      expect(result.state).toBe(state);
      expect(result.state.dna.references).toHaveLength(0);
    }
  });

  it("honors an exact lock on the reference list during management", () => {
    const value = dna();
    value.directives.push({
      id: "lock-references",
      target: doc("/references"),
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "keep reference set",
    });
    const state = createReferenceEngineState(value);
    const result = registerReference(state, registration(1));
    expect(result.applied).toBe(false);
    expect(result.issues.map((item) => item.code)).toContain(
      "exact-lock-blocked-mutation",
    );
    expect(state.dna.references).toHaveLength(0);
  });

  it("replaces source versions without retaining stale populated targets", () => {
    const created = registerReference(
      createReferenceEngineState(dna()),
      registration(1, {
        roles: ["cameraAngle"],
        populatedTargets: [doc("/camera/angle")],
      }),
    );
    const replaced = replaceReferenceSourceVersion(
      created.state,
      refId(1),
      {
        assetId: "asset-1",
        assetVersionId: "asset-version-2" as ReferenceAssetVersionId,
        promptVersionId: V2,
        now: LATER,
      },
    );
    expect(replaced.applied).toBe(true);
    expect(replaced.state.dna.references[0].populatedTargets).toEqual([]);
    expect(replaced.state.versionLinks[0]).toMatchObject({
      assetId: "asset-1",
      assetVersionId: "asset-version-2",
      promptVersionId: V2,
    });
    expect(created.state.dna.references[0].populatedTargets).toEqual([
      doc("/camera/angle"),
    ]);
  });

  it("surfaces reference-role, crop, and participation conflicts", () => {
    let state = createReferenceEngineState(dna());
    const first = registerReference(
      state,
      registration(1, {
        roles: ["face", "monsterDesign"],
        crop: { x: 0.2, y: 0.2, width: 0.4, height: 0.4 },
        focusRegions: [{ x: 0.8, y: 0.8, width: 0.1, height: 0.1 }],
      }),
    );
    state = first.state;
    const second = registerReference(
      state,
      registration(2, { locked: true, state: "ignore" }),
    );
    state = second.state;
    expect(
      analyzeReferenceConfiguration(state).map((item) => item.code),
    ).toEqual(
      expect.arrayContaining([
        "human-creature-role-conflict",
        "focus-outside-crop",
        "locked-ignored-reference",
      ]),
    );
  });

  it("proposes only in-scope role-compatible extractions from current included versions", () => {
    let state = createReferenceEngineState(dna());
    state = registerReference(
      state,
      registration(1, { roles: ["cameraAngle", "lighting"] }),
    ).state;
    state = registerReference(
      state,
      registration(2, { roles: ["mood"], state: "ignore" }),
    ).state;

    const report = proposeReferenceExtractions(
      state,
      [
        candidate("camera-ready", 1, "cameraAngle", doc("/camera/angle"), "overhead"),
        candidate(
          "outside-scope",
          1,
          "lighting",
          doc("/lighting/contrast"),
          "hard",
        ),
        candidate(
          "ignored",
          2,
          "mood",
          doc("/mood/description"),
          "tense",
        ),
        {
          ...candidate(
            "stale",
            1,
            "cameraAngle",
            doc("/camera/lens"),
            "85mm",
          ),
          assetVersionId: "old-version" as ReferenceAssetVersionId,
        },
        candidate(
          "role-mismatch",
          1,
          "cameraAngle",
          doc("/lighting/direction"),
          "rim",
        ),
      ],
      { allowedTargets: [doc("/camera")] },
    );

    expect(proposal(report, "camera-ready").status).toBe("ready");
    expect(proposal(report, "outside-scope")).toMatchObject({
      status: "blocked",
      issueCodes: expect.arrayContaining(["change-only-scope-violation"]),
    });
    expect(proposal(report, "ignored")).toMatchObject({
      status: "blocked",
      issueCodes: expect.arrayContaining(["ignored-reference"]),
    });
    expect(proposal(report, "stale")).toMatchObject({
      status: "blocked",
      issueCodes: expect.arrayContaining(["stale-reference-version"]),
    });
    expect(proposal(report, "role-mismatch")).toMatchObject({
      status: "blocked",
      issueCodes: expect.arrayContaining(["role-target-mismatch"]),
    });
  });

  it("blocks exact locks and warns about approximate locks before application", () => {
    const value = dna();
    value.directives.push(
      {
        id: "exact-camera",
        target: doc("/camera/angle"),
        lock: "exact",
        change: "preserve",
        randomization: "disabled",
        priority: 100,
        expectedValueHash: null,
        reason: "exact",
      },
      {
        id: "approx-light",
        target: doc("/lighting/contrast"),
        lock: "approximate",
        change: "preserve",
        randomization: "disabled",
        priority: 50,
        expectedValueHash: null,
        reason: "review",
      },
    );
    let state = createReferenceEngineState(value);
    state = registerReference(
      state,
      registration(1, { roles: ["cameraAngle", "lighting"] }),
    ).state;
    const report = proposeReferenceExtractions(
      state,
      [
        candidate("camera", 1, "cameraAngle", doc("/camera/angle"), "overhead"),
        candidate("light", 1, "lighting", doc("/lighting/contrast"), "hard"),
      ],
      { allowedTargets: [doc("/camera"), doc("/lighting")] },
    );
    expect(proposal(report, "camera")).toMatchObject({
      status: "blocked",
      issueCodes: expect.arrayContaining(["exact-lock-blocked-extraction"]),
    });
    expect(proposal(report, "light")).toMatchObject({
      status: "warning",
      issueCodes: expect.arrayContaining(["approximate-lock-warning"]),
    });
    expect(
      applyReferenceExtractions(state, report, ["camera"]).applied,
    ).toBe(false);
  });

  it("applies only selected targets and preserves every unrelated field", () => {
    const value = dna();
    value.directives.push({
      id: "unrelated-exact-paint",
      target: vehicle("/paint"),
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "preserve vehicle paint",
    });
    let state = createReferenceEngineState(value);
    state = registerReference(
      state,
      registration(1, { roles: ["cameraAngle", "lighting"] }),
    ).state;
    const before = structuredClone(state.dna);
    const report = proposeReferenceExtractions(
      state,
      [
        candidate("camera", 1, "cameraAngle", doc("/camera/angle"), "overhead"),
        candidate(
          "lighting",
          1,
          "lighting",
          doc("/lighting/contrast"),
          "hard",
        ),
      ],
      { allowedTargets: [doc("/camera"), doc("/lighting")] },
    );
    const applied = applyReferenceExtractions(
      state,
      report,
      ["camera"],
      { now: LATER },
    );

    expect(applied.applied).toBe(true);
    expect(applied.state.dna.camera?.angle).toBe("overhead");
    expect(applied.state.dna.lighting).toEqual(before.lighting);
    expect(applied.state.dna.humans).toEqual(before.humans);
    expect(applied.state.dna.creatures).toEqual(before.creatures);
    expect(applied.state.dna.vehicles).toEqual(before.vehicles);
    expect(applied.state.dna.directives).toEqual(before.directives);
    expect(applied.state.dna.goal).toEqual(before.goal);
    expect(applied.state.versionLinks).toEqual(state.versionLinks);
    expect(applied.state.dna.references[0].populatedTargets).toEqual([
      doc("/camera/angle"),
    ]);
    expect(state.dna.camera?.angle).toBe("low angle");
    expect(state.dna.references[0].populatedTargets).toEqual([]);
    expect(applied.changes.map((change) => change.target)).toEqual(
      expect.arrayContaining([doc("/camera/angle"), doc("/references")]),
    );
  });

  it("warns on competing references and refuses ambiguous multi-selection", () => {
    let state = createReferenceEngineState(dna());
    state = registerReference(
      state,
      registration(1, { roles: ["mood"], priority: 90, weight: 0.9 }),
    ).state;
    state = registerReference(
      state,
      registration(2, { roles: ["mood"], priority: 20, weight: 0.4 }),
    ).state;
    const report = proposeReferenceExtractions(
      state,
      [
        candidate(
          "mood-a",
          1,
          "mood",
          doc("/mood/description"),
          "calm luxury",
        ),
        candidate(
          "mood-b",
          2,
          "mood",
          doc("/mood/description"),
          "aggressive energy",
        ),
      ],
      { allowedTargets: [doc("/mood")] },
    );
    expect(
      report.warnings.map((warning) => warning.code),
    ).toContain("competing-extraction-proposals");
    expect(proposal(report, "mood-a").status).toBe("warning");
    expect(proposal(report, "mood-b").status).toBe("warning");

    const ambiguous = applyReferenceExtractions(
      state,
      report,
      ["mood-a", "mood-b"],
    );
    expect(ambiguous.applied).toBe(false);
    expect(ambiguous.issues[0].code).toBe(
      "conflicting-selected-extractions",
    );
    expect(ambiguous.state).toBe(state);
    expect(state.dna.mood?.description).toBe("calm");

    const chosen = applyReferenceExtractions(
      state,
      report,
      ["mood-a"],
      { now: LATER },
    );
    expect(chosen.applied).toBe(true);
    expect(chosen.state.dna.mood?.description).toBe("calm luxury");
  });

  it("rechecks exact locks when applying a previously ready report", () => {
    let state = createReferenceEngineState(dna());
    state = registerReference(
      state,
      registration(1, { roles: ["cameraAngle"] }),
    ).state;
    const report = proposeReferenceExtractions(
      state,
      [
        candidate("camera", 1, "cameraAngle", doc("/camera/angle"), "overhead"),
      ],
      { allowedTargets: [doc("/camera")] },
    );
    const changedState = structuredClone(state);
    changedState.dna.directives.push({
      id: "late-lock",
      target: doc("/camera/angle"),
      lock: "exact",
      change: "preserve",
      randomization: "disabled",
      priority: 100,
      expectedValueHash: null,
      reason: "locked after analysis",
    });
    const result = applyReferenceExtractions(
      changedState,
      report,
      ["camera"],
      { now: LATER },
    );
    expect(result.applied).toBe(false);
    expect(result.issues.map((item) => item.code)).toContain(
      "exact-lock-blocked-mutation",
    );
    expect(changedState.dna.camera?.angle).toBe("low angle");
  });

  it("rejects stale reports and schema-invalid extracted values atomically", () => {
    let state = createReferenceEngineState(dna());
    state = registerReference(
      state,
      registration(1, { roles: ["cameraAngle"] }),
    ).state;
    const staleReport = proposeReferenceExtractions(
      state,
      [
        candidate("camera", 1, "cameraAngle", doc("/camera/angle"), "overhead"),
      ],
      { allowedTargets: [doc("/camera")] },
    );
    const changed = updateReference(
      state,
      refId(1),
      { notes: "newer state" },
      { now: "2026-07-30T02:00:00.000Z" },
    );
    const stale = applyReferenceExtractions(
      changed.state,
      staleReport,
      ["camera"],
    );
    expect(stale.applied).toBe(false);
    expect(stale.issues[0].code).toBe("stale-extraction-report");

    const invalidReport = proposeReferenceExtractions(
      state,
      [
        candidate(
          "invalid-camera",
          1,
          "cameraAngle",
          doc("/camera"),
          "not a camera object",
        ),
      ],
      { allowedTargets: [doc("/camera")] },
    );
    const invalid = applyReferenceExtractions(
      state,
      invalidReport,
      ["invalid-camera"],
    );
    expect(invalid.applied).toBe(false);
    expect(invalid.state).toBe(state);
    expect(invalid.state.dna.camera?.angle).toBe("low angle");
  });
});

function dna(): PromptDNA {
  const value = createPromptDNA({
    id: "dna-reference" as PromptDNAId,
    goal: {
      title: "Reference-led campaign",
      intent: "Preserve subjects while refining art direction",
    },
    originalPrompt: "Reference-led campaign",
    now: NOW,
  });
  value.activeVersionId = V1;
  value.humans.push({
    id: "human-1" as HumanId,
    kind: "human",
    role: "primary",
    identity: {
      profileId: null,
      name: "Ava",
      description: "consistent adult identity",
    },
    adultStatus: "adult-confirmed",
    appearance: {
      agePresentation: "adult",
      hair: "dark bob",
      features: ["green eyes"],
    },
    wardrobe: {
      outfitId: null,
      garments: [],
      stylingNotes: ["tailored editorial"],
    },
    footwear: null,
    pose: {
      entryId: null,
      description: "standing",
      action: null,
    },
    styleSelections: [],
  });
  value.creatures.push({
    id: "creature-1" as CreatureId,
    kind: "creature",
    role: "secondary",
    identity: {
      profileId: null,
      name: "Sentinel",
      creatureType: "biomechanical guardian",
      description: "distinct creature silhouette",
    },
    anatomy: { bodyPlan: "quadruped", traits: ["segmented armor"] },
    scale: { label: "large", relativeTo: "human" },
    surface: { materialIds: [], description: "brushed alloy" },
    pose: null,
    styleSelections: [],
  });
  value.vehicles.push({
    id: "vehicle-1" as VehicleId,
    role: "secondary",
    baseVehicle: {
      bankEntryId: null,
      manufacturer: "Nissan",
      model: "GT-R",
      generation: "R35",
      yearRange: null,
      userCreated: false,
    },
    modification: {
      level: "widebody",
      bodyKitId: null,
      aeroIds: [],
      stance: "low",
      notes: [],
    },
    wheels: {
      entryId: null,
      description: "forged split-spoke",
      color: "bronze",
    },
    paint: {
      entryId: null,
      color: "midnight purple",
      finish: "gloss",
    },
    wrap: null,
    livery: null,
    decals: [],
    styleSelections: [],
  });
  value.environment = {
    entryId: null,
    description: "rainy city street",
    details: ["wet asphalt"],
  };
  value.camera = {
    entryId: null,
    description: "35mm environmental view",
    details: [],
    lens: "35mm",
    angle: "low angle",
  };
  value.composition = {
    entryId: null,
    description: "separate readable silhouettes",
    details: [],
    framing: "wide",
  };
  value.lighting = {
    entryId: null,
    description: "soft neon key",
    details: [],
    direction: "side",
    contrast: "soft",
  };
  value.palette = {
    entryId: null,
    description: "cool neon",
    details: [],
    colors: ["blue", "violet"],
  };
  value.mood = {
    entryId: null,
    description: "calm",
    details: [],
  };
  return value;
}

function registration(
  index: number,
  overrides: Partial<ReferenceRegistration> = {},
): ReferenceRegistration {
  return {
    referenceId: refId(index),
    assetId: `asset-${index}`,
    assetVersionId: versionId(index),
    promptVersionId: V1,
    roles: ["style"],
    priority: 50,
    weight: 0.5,
    crop: null,
    focusRegions: [],
    state: "include",
    locked: false,
    notes: "",
    ...overrides,
  };
}

function reference(index: number): PromptDNA["references"][number] {
  const input = registration(index);
  return {
    referenceId: input.referenceId,
    roles: input.roles,
    priority: input.priority,
    weight: input.weight,
    crop: input.crop,
    focusRegions: input.focusRegions,
    state: input.state,
    locked: input.locked,
    notes: input.notes,
    populatedTargets: [],
  };
}

function candidate(
  id: string,
  referenceIndex: number,
  role: ReferenceExtractionCandidate["role"],
  target: DnaAddress,
  value: ReferenceExtractionCandidate["value"],
): ReferenceExtractionCandidate {
  return {
    id,
    referenceId: refId(referenceIndex),
    assetVersionId: versionId(referenceIndex),
    role,
    target,
    value,
    confidence: 0.9,
    explanation: `Extract ${role}`,
  };
}

function proposal(
  report: ReturnType<typeof proposeReferenceExtractions>,
  id: string,
) {
  return report.proposals.find((item) => item.id === id)!;
}

function refId(index: number): ReferenceId {
  return `reference-${index}` as ReferenceId;
}

function versionId(index: number): ReferenceAssetVersionId {
  return `asset-version-${index}` as ReferenceAssetVersionId;
}

function doc(path: DnaAddress["path"]): DnaAddress {
  return { scope: "document", path };
}

function human(path: DnaAddress["path"]): DnaAddress {
  return { scope: "human", id: "human-1" as HumanId, path };
}

function creature(path: DnaAddress["path"]): DnaAddress {
  return {
    scope: "creature",
    id: "creature-1" as CreatureId,
    path,
  };
}

function vehicle(path: DnaAddress["path"]): DnaAddress {
  return {
    scope: "vehicle",
    id: "vehicle-1" as VehicleId,
    path,
  };
}
