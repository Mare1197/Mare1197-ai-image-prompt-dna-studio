import { BankSearchIndex, type BankSearchOptions } from "../indexes/search-index";
import { BankRegistry } from "../registry/bank-registry";
import type { BankEntry, BankType } from "../schemas";
import type { BankUserEntryStore } from "../user/user-entry-store";

export class BankCatalog {
  constructor(
    private readonly registry: BankRegistry,
    private readonly userStore?: BankUserEntryStore,
  ) {}

  async loadCategory(
    bank: BankType,
    category: string,
  ): Promise<BankEntry[]> {
    const builtIn = (await this.registry.loadCategory(bank, category)).entries;
    const user = this.userStore
      ? await this.userStore.list(bank, category)
      : [];
    const favoriteIds = this.userStore
      ? await this.userStore.listFavoriteIds()
      : new Set<string>();
    const builtInIds = new Set(builtIn.map((entry) => entry.id));
    const collision = user.find((entry) => builtInIds.has(entry.id));
    if (collision) {
      throw new Error(
        `User bank entry cannot overwrite built-in entry ${collision.id}`,
      );
    }
    return [...builtIn, ...user]
      .map((entry) => ({
        ...entry,
        isFavorite: favoriteIds.has(entry.id),
      }))
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  async searchCategory(
    bank: BankType,
    category: string,
    query: string,
    options: Omit<BankSearchOptions, "bank" | "category"> = {},
  ): Promise<BankEntry[]> {
    return new BankSearchIndex(
      await this.loadCategory(bank, category),
    ).search(query, { ...options, bank, category });
  }
}
