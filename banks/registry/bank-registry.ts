import type { BankEntry, BankType } from "../schemas";
import { validateBankEntries } from "../validation";

export interface BankCategoryModule {
  entries: unknown[];
}

export interface BankCategoryManifest {
  bank: BankType;
  category: string;
  version: number;
  load: () => Promise<BankCategoryModule>;
}

export interface LoadedBankCategory {
  bank: BankType;
  category: string;
  version: number;
  entries: BankEntry[];
}

export class BankRegistry {
  private readonly manifests = new Map<string, BankCategoryManifest>();
  private readonly cache = new Map<string, Promise<LoadedBankCategory>>();

  constructor(manifests: BankCategoryManifest[]) {
    for (const manifest of manifests) {
      if (!manifest.category || manifest.version < 1) {
        throw new Error("Bank manifests require a category and positive version");
      }
      const key = categoryKey(manifest.bank, manifest.category);
      if (this.manifests.has(key)) {
        throw new Error(`Duplicate bank category manifest: ${key}`);
      }
      this.manifests.set(key, manifest);
    }
  }

  listManifests(): Omit<BankCategoryManifest, "load">[] {
    return Array.from(this.manifests.values())
      .map(({ bank, category, version }) => ({ bank, category, version }))
      .sort((left, right) =>
        categoryKey(left.bank, left.category).localeCompare(
          categoryKey(right.bank, right.category),
        ),
      );
  }

  async loadCategory(
    bank: BankType,
    category: string,
  ): Promise<LoadedBankCategory> {
    const key = categoryKey(bank, category);
    const manifest = this.manifests.get(key);
    if (!manifest) throw new Error(`Unknown bank category: ${key}`);
    let pending = this.cache.get(key);
    if (!pending) {
      pending = this.loadManifest(manifest);
      this.cache.set(key, pending);
    }
    try {
      return structuredClone(await pending);
    } catch (error) {
      this.cache.delete(key);
      throw error;
    }
  }

  clearCache(bank?: BankType, category?: string): void {
    if (bank && category) {
      this.cache.delete(categoryKey(bank, category));
      return;
    }
    this.cache.clear();
  }

  private async loadManifest(
    manifest: BankCategoryManifest,
  ): Promise<LoadedBankCategory> {
    const categoryModule = await manifest.load();
    if (!categoryModule || !Array.isArray(categoryModule.entries)) {
      throw new Error(
        `Bank category ${categoryKey(manifest.bank, manifest.category)} did not export entries`,
      );
    }
    const result = validateBankEntries(categoryModule.entries);
    if (result.failures.length > 0) {
      const message = result.failures
        .map(
          (failure) =>
            `entry ${failure.index}${failure.path}: ${failure.message}`,
        )
        .join("; ");
      throw new Error(
        `Bank category ${categoryKey(manifest.bank, manifest.category)} failed validation: ${message}`,
      );
    }
    const ids = new Set<string>();
    for (const entry of result.entries) {
      if (entry.bank !== manifest.bank || entry.category !== manifest.category) {
        throw new Error(
          `Entry ${entry.id} does not match manifest ${manifest.bank}/${manifest.category}`,
        );
      }
      if (entry.isUserCreated) {
        throw new Error(`Built-in module cannot contain user entry ${entry.id}`);
      }
      if (ids.has(entry.id)) {
        throw new Error(`Duplicate bank entry ID ${entry.id}`);
      }
      ids.add(entry.id);
    }
    return {
      bank: manifest.bank,
      category: manifest.category,
      version: manifest.version,
      entries: result.entries,
    };
  }
}

export function categoryKey(bank: BankType, category: string): string {
  return `${bank}:${category}`;
}
