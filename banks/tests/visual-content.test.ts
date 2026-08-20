import type {
  BankEntryId,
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

const VISUAL_BANKS = new Set([
  "style",
  "effect",
  "combination",
  "location",
  "camera",
  "lighting",
  "palette",
  "mood",
  "material",
]);

const EXCLUDED_STYLES = [
  "Oil Painting",
  "Ink Illustration",
  "Watercolor",
  "Painterly Realism",
  "Anime Cinematic",
  "Manga-Inspired",
  "European Comic Style",
  "Graphic Novel",
  "Clay Render",
  "Renaissance-Inspired",
  "Black-and-White Film",
  "Mallsoft",
  "Biopunk",
  "Solarpunk",
  "Food Advertising",
];

describe("Phase 4 visual bank content", () => {
  it("loads all visual categories with unique validated IDs", async () => {
    const entries = await loadVisualEntries();
    const ids = entries.map((entry) => entry.id);

    expect(entries.length).toBeGreaterThan(350);
    expect(new Set(ids).size).toBe(ids.length);
    expect(
      new Set(entries.map((entry) => entry.bank)),
    ).toEqual(VISUAL_BANKS);
  });

  it("never restores permanently excluded styles", async () => {
    const styles = (await loadVisualEntries()).filter(
      (entry) => entry.bank === "style",
    );
    const names = new Set(styles.map((entry) => entry.displayName));

    for (const excluded of EXCLUDED_STYLES) {
      expect(names.has(excluded)).toBe(false);
    }
  });

  it("resolves every declared compatibility and combination reference", async () => {
    const entries = await loadVisualEntries();
    const ids = new Set(entries.map((entry) => entry.id));

    for (const entry of entries) {
      for (const reference of [
        ...entry.compatibleItems,
        ...entry.conflictingItems,
      ]) {
        expect(ids.has(reference), `${entry.id} -> ${reference}`).toBe(true);
      }
      if (entry.bank === "combination") {
        const data = (entry as BankEntry & {
          data: { styleIds: string[]; effectIds: string[] };
        }).data;
        for (const reference of [...data.styleIds, ...data.effectIds]) {
          expect(ids.has(reference), `${entry.id} -> ${reference}`).toBe(true);
        }
      }
    }
  });

  it("searches a loaded category and populates Prompt DNA", async () => {
    const registry = new BankRegistry(coreBankManifests);
    const category = await registry.loadCategory("style", "automotive");
    const results = new BankSearchIndex(category.entries).search(
      "drift culture",
    );
    expect(results[0].displayName).toBe("Drift Culture Editorial");

    const dna = createPromptDNA({
      id: "dna-bank-content" as PromptDNAId,
      now: "2026-07-30T00:00:00.000Z",
    });
    dna.styles.push({
      entryId: results[0].id as BankEntryId,
      strength: results[0].defaultStrength ?? 0.7,
      priority: 1,
    });
    expect(validatePromptDNA(dna).issues).toEqual([]);
  });
});

async function loadVisualEntries(): Promise<BankEntry[]> {
  const manifests = coreBankManifests.filter((manifest) =>
    VISUAL_BANKS.has(manifest.bank),
  );
  const registry = new BankRegistry(manifests);
  const categories = await Promise.all(
    manifests.map((manifest) =>
      registry.loadCategory(manifest.bank, manifest.category),
    ),
  );
  return categories.flatMap((category) => category.entries);
}
