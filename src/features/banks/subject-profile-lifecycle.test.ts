import { entries as adultCharacterEntries } from "../../../banks/core/characters/adult-profiles";
import { entries as humanoidCreatureEntries } from "../../../banks/core/creatures/humanoid.fixture";
import type { BankEntry } from "@studio/banks";
import {
  InMemoryStudioStorage,
  type CharacterRecord,
} from "@studio/database";
import {
  createPromptDNA,
  type HumanSubjectDNA,
  type PromptDNA,
} from "@studio/prompt-dna";
import type {
  BankEntryId,
  HumanId,
  JsonValue,
  PromptDNAId,
} from "@studio/shared-types";
import { StudioPromptDnaWorkspacePersistence } from "@/features/prompt-dna/prompt-dna-workspace-persistence";
import { SubjectProfileLifecycleService } from "./subject-profile-lifecycle";

const NOW = "2026-07-31T00:00:00.000Z";
const LATER = "2026-07-31T00:01:00.000Z";

describe("character and creature profile lifecycle", () => {
  it("saves, reloads, and additively applies a character through the character repository", async () => {
    const storage = new InMemoryStudioStorage();
    const activeDna = new StudioPromptDnaWorkspacePersistence(storage);
    await activeDna.save(existingHumanDna());
    const userCharacter = {
      ...structuredClone(adultCharacterEntries[0]),
      id: "user-character-night-shift-driver",
      name: "night-shift-driver",
      displayName: "Night Shift Editorial Driver",
      description: "A clearly adult editorial drift driver",
      isUserCreated: true,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const saver = new SubjectProfileLifecycleService(
      storage,
      activeDna,
      () => NOW,
    );

    const saved = await saver.saveBankEntryProfile(
      userCharacter as BankEntry,
      { exactIdentityLock: true },
    );

    expect(saved.kind).toBe("character");
    await expect(storage.characters.get(saved.id)).resolves.toMatchObject({
      kind: "character",
      name: "Night Shift Editorial Driver",
    });
    await expect(storage.creatures.list()).resolves.toEqual([]);

    const reloadedService = new SubjectProfileLifecycleService(
      storage,
      activeDna,
      () => LATER,
      (prefix) => `${prefix}-applied`,
    );
    await expect(
      reloadedService.listSavedProfiles("character"),
    ).resolves.toEqual([
      expect.objectContaining({
        id: saved.id,
        exactIdentityLock: true,
        revision: 1,
      }),
    ]);

    const applied = await reloadedService.applySavedProfile(
      "character",
      saved.id,
    );
    const persisted = await activeDna.load();

    expect(applied.addedEntityId).toBe("human-applied");
    expect(persisted?.humans.map((human) => human.id)).toEqual([
      "human-existing",
      "human-applied",
    ]);
    expect(persisted?.creatures).toEqual([]);
    expect(persisted?.humans[1]).toMatchObject({
      kind: "human",
      adultStatus: "adult-confirmed",
      identity: {
        profileId: userCharacter.id,
        name: "Night Shift Editorial Driver",
      },
    });
    expect(
      persisted?.directives.find((directive) => directive.id === "keep-name"),
    ).toMatchObject({ lock: "exact", target: { id: "human-existing" } });
    expect(
      persisted?.directives.find((directive) =>
        directive.id.includes("human-applied"),
      ),
    ).toMatchObject({
      lock: "exact",
      change: "preserve",
      target: {
        scope: "human",
        id: "human-applied",
        path: "/identity",
      },
    });
  });

  it("saves, reloads, and additively applies a creature through the creature repository", async () => {
    const storage = new InMemoryStudioStorage();
    const activeDna = new StudioPromptDnaWorkspacePersistence(storage);
    await activeDna.save(existingHumanDna());
    const userCreature = {
      ...structuredClone(humanoidCreatureEntries[0]),
      id: "user-creature-glass-horn-guardian",
      name: "glass-horn-guardian",
      displayName: "Glass Horn Guardian",
      description: "A distinct non-gory crystalline guardian creature",
      isUserCreated: true,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const saver = new SubjectProfileLifecycleService(
      storage,
      activeDna,
      () => NOW,
    );
    const saved = await saver.saveBankEntryProfile(
      userCreature as BankEntry,
    );

    expect(saved.kind).toBe("creature");
    await expect(storage.creatures.get(saved.id)).resolves.toMatchObject({
      kind: "creature",
      name: "Glass Horn Guardian",
    });
    await expect(storage.characters.list()).resolves.toEqual([]);

    const reloadedService = new SubjectProfileLifecycleService(
      storage,
      activeDna,
      () => LATER,
      (prefix) => `${prefix}-applied`,
    );
    await expect(
      reloadedService.listSavedProfiles("creature"),
    ).resolves.toEqual([
      expect.objectContaining({
        id: saved.id,
        exactIdentityLock: false,
        revision: 1,
      }),
    ]);

    await reloadedService.applySavedProfile("creature", saved.id);
    const persisted = await activeDna.load();

    expect(persisted?.humans).toHaveLength(1);
    expect(persisted?.creatures).toEqual([
      expect.objectContaining({
        id: "creature-applied",
        kind: "creature",
        identity: expect.objectContaining({
          profileId: userCreature.id,
          creatureType: "Humanoid Demon",
        }),
        anatomy: expect.objectContaining({
          bodyPlan: "humanoid distinct creature anatomy",
        }),
      }),
    ]);
    expect(
      persisted?.directives.find((directive) => directive.id === "keep-name"),
    ).toBeDefined();
  });

  it("rejects invalid creature bank data before repository persistence", async () => {
    const storage = new InMemoryStudioStorage();
    const service = new SubjectProfileLifecycleService(
      storage,
      new StudioPromptDnaWorkspacePersistence(storage),
    );
    const invalid = structuredClone(
      humanoidCreatureEntries[0],
    ) as unknown as {
      data: { graphicGore: boolean };
    };
    invalid.data.graphicGore = true;

    await expect(
      service.saveBankEntryProfile(invalid as unknown as BankEntry),
    ).rejects.toThrow();
    await expect(storage.creatures.list()).resolves.toEqual([]);
  });

  it("rejects a corrupted adult/editorial character profile without changing active DNA", async () => {
    const storage = new InMemoryStudioStorage();
    const activeDna = new StudioPromptDnaWorkspacePersistence(storage);
    await activeDna.save(createPromptDNA({ now: NOW }));
    const service = new SubjectProfileLifecycleService(
      storage,
      activeDna,
      () => NOW,
    );
    const saved = await service.saveBankEntryProfile(
      adultCharacterEntries[0] as BankEntry,
    );
    const stored = (await storage.characters.get(saved.id))!;
    const corrupted = structuredClone(stored.data) as unknown as {
      adultOnly: boolean;
      subject: HumanSubjectDNA;
    };
    corrupted.subject.adultStatus = "unknown";
    corrupted.subject.wardrobe.garments.push({
      entryId: "wardrobe-lingerie-editorial" as BankEntryId,
      layer: "base",
      editorialAdultOnly: true,
      notes: ["editorial only"],
    });

    await storage.characters.save(
      {
        ...stored,
        revision: 2,
        updatedAt: LATER,
        data: corrupted as unknown as JsonValue,
      } satisfies CharacterRecord,
      { expectedRevision: 1 },
    );

    await expect(
      service.applySavedProfile("character", saved.id),
    ).rejects.toThrow(/adult|editorial/i);
    expect((await activeDna.load())?.humans).toEqual([]);
  });
});

function existingHumanDna(): PromptDNA {
  const dna = createPromptDNA({
    id: "dna-subject-profile-test" as PromptDNAId,
    now: NOW,
  });
  dna.humans.push({
    id: "human-existing" as HumanId,
    kind: "human",
    role: "primary",
    identity: {
      profileId: null,
      name: "Existing subject",
      description: null,
    },
    adultStatus: "adult-confirmed",
    appearance: {
      agePresentation: "clearly adult",
      hair: null,
      features: [],
    },
    wardrobe: {
      outfitId: null,
      garments: [],
      stylingNotes: [],
    },
    footwear: null,
    pose: null,
    styleSelections: [],
  });
  dna.directives.push({
    id: "keep-name",
    target: {
      scope: "human",
      id: "human-existing" as HumanId,
      path: "/identity/name",
    },
    lock: "exact",
    change: "preserve",
    randomization: "disabled",
    priority: 100,
    expectedValueHash: null,
    reason: "Existing exact lock",
  });
  return dna;
}
