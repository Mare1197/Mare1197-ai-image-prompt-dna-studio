import { fixtureBase } from "../../../banks/core/fixture-base";
import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import type {
  BankEntryId,
  HumanId,
  PromptDNAId,
} from "../../shared-types/src";
import { createPromptDNA, type PromptDNA } from "../../prompt-dna/src";
import { lintAndScorePrompt, repairPromptQuality } from "./index";

const NOW = "2026-07-30T00:00:00.000Z";

describe("prompt quality", () => {
  it("scores missing intent, subjects, scene, and camera with actionable repairs", () => {
    const report = lintAndScorePrompt(
      createPromptDNA({ id: "dna-empty" as PromptDNAId, now: NOW }),
    );
    expect(report.score).toBeLessThan(70);
    expect(report.ready).toBe(false);
    expect(report.issues.map((issue) => issue.category)).toEqual(
      expect.arrayContaining(["goal", "subjects", "scene", "camera-light"]),
    );
    expect(report.issues.every((issue) => issue.repair.length > 10)).toBe(true);
  });

  it("returns a clean composition for a coherent DNA document", () => {
    const report = lintAndScorePrompt(coherent());
    expect(report.score).toBeGreaterThanOrEqual(80);
    expect(report.ready).toBe(true);
    expect(report.composition?.kind).toBe("CLEAN_RENDER_PROMPT");
  });

  it("incorporates compatibility diagnostics and blocks readiness", () => {
    const dna = coherent();
    dna.styles = [{ entryId: id("style-a"), strength: 0.8, priority: 80 }];
    dna.effects = [{ entryId: id("effect-b"), strength: 0.8, priority: 20 }];
    const entries = [
      conflict("style", "style-a", "effect-b"),
      conflict("effect", "effect-b", "style-a"),
    ];
    const report = lintAndScorePrompt(dna, entries);
    expect(report.ready).toBe(false);
    expect(report.compatibility.repairs).toHaveLength(1);
    expect(report.issues).toContainEqual(
      expect.objectContaining({ id: expect.stringContaining("bank-conflict") }),
    );
  });

  it("applies only explained compatibility repairs and preserves the source", () => {
    const dna = coherent();
    dna.styles = [{ entryId: id("style-a"), strength: 0.8, priority: 80 }];
    dna.effects = [{ entryId: id("effect-b"), strength: 0.8, priority: 20 }];
    const report = lintAndScorePrompt(dna, [
      conflict("style", "style-a", "effect-b"),
      conflict("effect", "effect-b", "style-a"),
    ]);
    const repaired = repairPromptQuality(
      dna,
      report,
      undefined,
      "2026-07-30T01:00:00.000Z",
    );
    expect(repaired.applied).toBe(true);
    expect(repaired.dna.effects).toEqual([]);
    expect(dna.effects).toHaveLength(1);
  });
});

function coherent(): PromptDNA {
  const dna = createPromptDNA({
    id: "dna-quality" as PromptDNAId,
    goal: { title: "Editorial portrait", intent: "Create campaign key art" },
    now: NOW,
  });
  dna.humans.push({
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
  dna.environment = {
    entryId: null,
    description: "controlled city street",
    details: [],
  };
  dna.camera = {
    entryId: null,
    description: "35mm portrait",
    details: [],
    lens: "35mm",
    angle: "eye level",
  };
  dna.lighting = {
    entryId: null,
    description: "soft side key",
    details: [],
    direction: "side",
    contrast: "medium",
  };
  return dna;
}

function conflict(
  bank: BankEntry["bank"],
  entryId: string,
  other: string,
): BankEntry {
  return {
    ...fixtureBase(bank, "quality", entryId, entryId),
    conflictingItems: [other],
  };
}

function id(value: string): BankEntryId {
  return value as BankEntryId;
}
