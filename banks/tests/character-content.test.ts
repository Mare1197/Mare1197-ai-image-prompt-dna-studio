import type {
  BankEntryId,
  CreatureId,
  HumanId,
  PromptDNAId,
} from "../../packages/shared-types/src";
import {
  createPromptDNA,
  validatePromptDNA,
} from "../../packages/prompt-dna/src";
import {
  BankRegistry,
  BankSearchIndex,
  coreBankManifests,
  type BankEntry,
} from "../index";

const PHASE_BANKS = new Set([
  "character",
  "wardrobe",
  "creature",
  "pose",
  "reframing",
]);

const PROHIBITED = /\b(platform|thick|chunky|dad|wedge|lug|combat|hiking|oversized foam)\b/i;

describe("Phase 5 character, wardrobe, and creature content", () => {
  it("provides the required adult editorial and fashion options", async () => {
    const entries = await loadPhaseEntries();
    const names = new Set(entries.map((entry) => entry.displayName));

    for (const required of [
      "Adult Female Editorial Model",
      "Lace Editorial Set",
      "Mini Skirt",
      "Racing Mini-Skirt",
      "Crop Top",
      "Leather Jacket",
      "Cargo Trousers",
      "Denim Shorts",
      "Slim Stiletto",
      "Vans-Style Low-Top",
      "Old Skool-Style Sneaker",
    ]) {
      expect(names.has(required), required).toBe(true);
    }

    const lingerie = entries.filter(
      (entry) =>
        entry.bank === "wardrobe" &&
        entry.category === "lingerie-editorial",
    );
    expect(lingerie.length).toBeGreaterThan(10);
    expect(
      lingerie.every((entry) => {
        const data = entryData(entry);
        return data.adultOnly === true && data.editorialOnly === true;
      }),
    ).toBe(true);
  });

  it("contains only thin or standard-low footwear and no banned names", async () => {
    const entries = await loadPhaseEntries();
    const footwear = entries.filter(
      (entry) =>
        entry.bank === "wardrobe" && entry.category === "footwear",
    );

    expect(footwear.length).toBeGreaterThan(15);
    expect(
      footwear.every((entry) =>
        ["thin", "standard-low"].includes(
          String(entryData(entry).soleProfile),
        ),
      ),
    ).toBe(true);
    expect(
      footwear.some((entry) => PROHIBITED.test(entry.displayName)),
    ).toBe(false);

    const search = new BankSearchIndex(footwear);
    expect(search.search("platform")).toEqual([]);
    expect(search.search("vans").length).toBeGreaterThan(0);
  });

  it("populates adult human DNA without merging creature identity", async () => {
    const entries = await loadPhaseEntries();
    const profile = byName(entries, "Adult Female Editorial Model");
    const lingerie = byName(entries, "Lace Editorial Set");
    const footwear = byName(entries, "Vans-Style Low-Top");
    const creature = byName(entries, "Elegant Humanoid");
    const dna = createPromptDNA({
      id: "dna-character-content" as PromptDNAId,
      now: NOW,
    });
    dna.humans.push({
      id: "human-content" as HumanId,
      kind: "human",
      role: "primary",
      identity: {
        profileId: profile.id as BankEntryId,
        name: null,
        description: null,
      },
      adultStatus: "adult-confirmed",
      appearance: { agePresentation: "clearly adult", hair: null, features: [] },
      wardrobe: {
        outfitId: null,
        garments: [
          {
            entryId: lingerie.id as BankEntryId,
            layer: "base",
            editorialAdultOnly: true,
            notes: ["editorial", "non-explicit"],
          },
        ],
        stylingNotes: [],
      },
      footwear: {
        entryId: footwear.id as BankEntryId,
        silhouette: "low-profile-sneaker",
        soleProfile: "thin",
        color: null,
        materialId: null,
      },
      pose: null,
      styleSelections: [],
    });
    dna.creatures.push({
      id: "creature-content" as CreatureId,
      kind: "creature",
      role: "secondary",
      identity: {
        profileId: creature.id as BankEntryId,
        name: null,
        creatureType: creature.displayName,
        description: null,
      },
      anatomy: { bodyPlan: "separate readable body", traits: [] },
      scale: null,
      surface: null,
      pose: null,
      styleSelections: [],
    });

    expect(validatePromptDNA(dna).issues).toEqual([]);
    expect("wardrobe" in dna.creatures[0]).toBe(false);
    expect("anatomy" in dna.humans[0]).toBe(false);
  });

  it("provides direct positive reframing and non-graphic creature defaults", async () => {
    const entries = await loadPhaseEntries();
    const creatures = entries.filter((entry) => entry.bank === "creature");
    const reframing = entries.filter(
      (entry) =>
        entry.bank === "reframing" &&
        entry.category === "characters-wardrobe",
    );

    expect(creatures.length).toBeGreaterThan(45);
    expect(
      creatures.every((entry) => entryData(entry).graphicGore === false),
    ).toBe(true);
    expect(reframing).toHaveLength(3);
    expect(
      reframing.every((entry) => {
        const instruction = String(entryData(entry).positiveInstruction);
        return instruction.length > 20 && !/\b(do not|don't|no)\b/i.test(instruction);
      }),
    ).toBe(true);
  });
});

const NOW = "2026-07-30T00:00:00.000Z";

async function loadPhaseEntries(): Promise<BankEntry[]> {
  const manifests = coreBankManifests.filter((manifest) =>
    PHASE_BANKS.has(manifest.bank),
  );
  const registry = new BankRegistry(manifests);
  return (
    await Promise.all(
      manifests.map((manifest) =>
        registry.loadCategory(manifest.bank, manifest.category),
      ),
    )
  ).flatMap((category) => category.entries);
}

function entryData(entry: BankEntry): Record<string, unknown> {
  return (entry as BankEntry & { data: Record<string, unknown> }).data;
}

function byName(entries: BankEntry[], name: string): BankEntry {
  const entry = entries.find((candidate) => candidate.displayName === name);
  if (!entry) throw new Error(`Missing fixture ${name}`);
  return entry;
}
