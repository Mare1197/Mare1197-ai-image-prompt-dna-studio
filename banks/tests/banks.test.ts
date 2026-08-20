import { InMemoryStudioStorage } from "../../database";
import {
  BankCatalog,
  BankRegistry,
  BankSearchIndex,
  coreBankManifests,
  exportUserBankEntries,
  importUserBankEntries,
  parseBankTransfer,
  StudioStorageBankUserStore,
  validateBankEntries,
  validateBankEntry,
  type BankType,
} from "../index";
import { fixtureBase } from "../core/fixture-base";

describe("bank schemas and validation", () => {
  it("validates specialized entries and strength semantics", () => {
    const valid = styleEntry("style-valid", "Cinematic");
    expect(validateBankEntry(valid)).toMatchObject({
      id: "style-valid",
      bank: "style",
    });

    const invalid = {
      ...valid,
      defaultStrength: 0.9,
      allowedStrengthRange: [0.1, 0.5],
    };
    const result = validateBankEntries([invalid]);
    expect(result.entries).toEqual([]);
    expect(result.failures).toContainEqual(
      expect.objectContaining({ path: "/defaultStrength" }),
    );
  });

  it("flags prohibited footwear imports and non-editorial lingerie", () => {
    const platform = {
      ...fixtureBase(
        "wardrobe",
        "footwear",
        "footwear-platform",
        "Platform Sneaker",
      ),
      isUserCreated: true,
      data: {
        kind: "footwear",
        adultOnly: false,
        silhouette: "low-profile-sneaker",
        soleProfile: "platform",
      },
    };
    const unsafeLingerie = {
      ...fixtureBase(
        "wardrobe",
        "lingerie",
        "wardrobe-lingerie-unsafe",
        "Unsafe Lingerie",
      ),
      isUserCreated: true,
      data: {
        kind: "lingerie",
        garmentType: "editorial set",
        adultOnly: false,
        editorialOnly: false,
        layer: "base",
      },
    };

    const result = validateBankEntries([platform, unsafeLingerie]);

    expect(result.entries).toEqual([]);
    expect(
      result.failures.some((failure) =>
        failure.path.includes("soleProfile"),
      ),
    ).toBe(true);
    expect(
      result.failures.some((failure) => failure.path.includes("adultOnly")),
    ).toBe(true);
  });
});

describe("lazy registry and category-scoped indexes", () => {
  it("does not evaluate payload loaders while listing manifests", async () => {
    const styleLoader = vi.fn(async () => ({
      entries: [styleEntry("style-one", "Style One")],
    }));
    const effectLoader = vi.fn(async () => ({
      entries: [simpleEntry("effect", "optical", "effect-one", "Effect One")],
    }));
    const registry = new BankRegistry([
      {
        bank: "style",
        category: "cinematic",
        version: 1,
        load: styleLoader,
      },
      {
        bank: "effect",
        category: "optical",
        version: 1,
        load: effectLoader,
      },
    ]);

    expect(registry.listManifests()).toHaveLength(2);
    expect(styleLoader).not.toHaveBeenCalled();
    expect(effectLoader).not.toHaveBeenCalled();

    await registry.loadCategory("style", "cinematic");
    await registry.loadCategory("style", "cinematic");
    expect(styleLoader).toHaveBeenCalledTimes(1);
    expect(effectLoader).not.toHaveBeenCalled();
  });

  it("rejects category mismatches and reports invalid entry paths", async () => {
    const registry = new BankRegistry([
      {
        bank: "style",
        category: "cinematic",
        version: 1,
        load: async () => ({
          entries: [styleEntry("style-wrong", "Wrong", "editorial")],
        }),
      },
    ]);

    await expect(
      registry.loadCategory("style", "cinematic"),
    ).rejects.toThrow(/does not match manifest/i);
  });

  it("searches deterministically and exposes alias collisions", () => {
    const first = {
      ...styleEntry("style-cinema", "Cinema"),
      aliases: ["film"],
      shortTags: ["cinematic"],
    };
    const second = {
      ...styleEntry("style-film", "Film Editorial"),
      aliases: ["film"],
      shortTags: ["editorial"],
    };
    const index = new BankSearchIndex([first, second]);

    expect(index.resolveAlias("FÍLM")).toEqual([
      "style-cinema",
      "style-film",
    ]);
    expect(index.search("film").map((entry) => entry.id)).toEqual([
      "style-cinema",
      "style-film",
    ]);
    expect(index.search("", { tags: ["editorial"] })).toHaveLength(1);
  });

  it("loads every representative fixture through its independent manifest", async () => {
    const registry = new BankRegistry(coreBankManifests);
    for (const manifest of registry.listManifests()) {
      const loaded = await registry.loadCategory(
        manifest.bank,
        manifest.category,
      );
      expect(loaded.entries.length).toBeGreaterThan(0);
      expect(
        loaded.entries.every(
          (entry) =>
            entry.bank === manifest.bank &&
            entry.category === manifest.category,
        ),
      ).toBe(true);
    }
  });
});

describe("user entries, favorites, and transfer", () => {
  it("keeps user entries separate and overlays favorites at query time", async () => {
    const storage = new InMemoryStudioStorage();
    const users = new StudioStorageBankUserStore(storage);
    const builtIn = styleEntry("style-built-in", "Built In");
    const user = {
      ...styleEntry("style-user", "User Style"),
      isUserCreated: true,
    };
    await users.saveMany([user], "reject");
    await users.setFavorite(builtIn.id, true, NOW);
    const catalog = new BankCatalog(
      new BankRegistry([
        {
          bank: "style",
          category: "cinematic",
          version: 1,
          load: async () => ({ entries: [builtIn] }),
        },
      ]),
      users,
    );

    const entries = await catalog.loadCategory("style", "cinematic");

    expect(entries).toHaveLength(2);
    expect(entries.find((entry) => entry.id === builtIn.id)?.isFavorite).toBe(
      true,
    );
    expect(entries.find((entry) => entry.id === user.id)?.isUserCreated).toBe(
      true,
    );
  });

  it("does not let a user entry overwrite a built-in ID", async () => {
    const storage = new InMemoryStudioStorage();
    const users = new StudioStorageBankUserStore(storage);
    const builtIn = styleEntry("style-shared", "Built In");
    await users.saveMany(
      [{ ...builtIn, isUserCreated: true }],
      "reject",
    );
    const catalog = new BankCatalog(
      new BankRegistry([
        {
          bank: "style",
          category: "cinematic",
          version: 1,
          load: async () => ({ entries: [builtIn] }),
        },
      ]),
      users,
    );

    await expect(
      catalog.loadCategory("style", "cinematic"),
    ).rejects.toThrow(/cannot overwrite built-in/i);
  });

  it("exports and imports validated user entries atomically", async () => {
    const source = new StudioStorageBankUserStore(
      new InMemoryStudioStorage(),
    );
    const entry = {
      ...styleEntry("style-transfer", "Transferred"),
      isUserCreated: true,
    };
    await source.saveMany([entry], "reject");
    const transfer = await exportUserBankEntries(source, NOW);
    const parsed = parseBankTransfer(JSON.stringify(transfer));
    const targetStorage = new InMemoryStudioStorage();
    const target = new StudioStorageBankUserStore(targetStorage);

    await importUserBankEntries(target, parsed, "reject");

    await expect(target.list()).resolves.toEqual([entry]);
    const invalid = structuredClone(transfer);
    (invalid.entries[0] as unknown as { bank: string }).bank = "unknown";
    expect(() => parseBankTransfer(JSON.stringify(invalid))).toThrow(
      /validation/i,
    );
    await expect(target.list()).resolves.toEqual([entry]);
  });
});

const NOW = "2026-07-30T00:00:00.000Z";

function styleEntry(
  id: string,
  displayName: string,
  category = "cinematic",
) {
  return simpleEntry("style", category, id, displayName);
}

function simpleEntry(
  bank: BankType,
  category: string,
  id: string,
  displayName: string,
) {
  const data =
    bank === "style"
      ? { family: category, hierarchy: "primary" }
      : bank === "effect"
        ? { effectCategory: category, intensity: "subtle" }
        : {};
  return {
    ...fixtureBase(bank, category, id, displayName),
    data,
  };
}
