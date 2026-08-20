import type { JsonValue } from "../../packages/shared-types/src";
import type { StudioStorage } from "../../database";
import type { BankEntry, BankType } from "../schemas";
import { validateBankEntry } from "../validation";

export interface BankUserEntryStore {
  list(bank?: BankType, category?: string): Promise<BankEntry[]>;
  listFavoriteIds(): Promise<Set<string>>;
  saveMany(
    entries: BankEntry[],
    mode: "reject" | "replace",
  ): Promise<void>;
  setFavorite(entryId: string, favorite: boolean, now?: string): Promise<void>;
}

export class StudioStorageBankUserStore implements BankUserEntryStore {
  constructor(private readonly storage: StudioStorage) {}

  async list(bank?: BankType, category?: string): Promise<BankEntry[]> {
    const records = await this.storage.banks.list();
    return records
      .filter(
        (record) =>
          record.source === "user" &&
          (!bank || record.bank === bank) &&
          (!category || record.category === category),
      )
      .map((record) => validateBankEntry(record.data))
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  async listFavoriteIds(): Promise<Set<string>> {
    const settings = await this.storage.settings.list();
    return new Set(
      settings
        .filter(
          (record) =>
            record.id.startsWith("bank-favorite:") &&
            record.data === true,
        )
        .map((record) => record.id.slice("bank-favorite:".length)),
    );
  }

  async saveMany(
    values: BankEntry[],
    mode: "reject" | "replace",
  ): Promise<void> {
    const entries = values.map(validateBankEntry);
    if (entries.some((entry) => !entry.isUserCreated)) {
      throw new Error("User bank storage accepts user-created entries only");
    }
    const ids = new Set<string>();
    for (const entry of entries) {
      if (ids.has(entry.id)) throw new Error(`Duplicate import ID ${entry.id}`);
      ids.add(entry.id);
    }
    await this.storage.transaction(async (transaction) => {
      for (const entry of entries) {
        const id = `user-bank:${entry.id}`;
        const existing = await transaction.banks.get(id);
        if (existing && mode === "reject") {
          throw new Error(`User bank entry already exists: ${entry.id}`);
        }
        await transaction.banks.save(
          {
            id,
            kind: "bank",
            revision: existing ? existing.revision + 1 : 1,
            createdAt: existing?.createdAt ?? entry.createdAt,
            updatedAt: entry.updatedAt,
            archivedAt: null,
            name: entry.displayName,
            data: entry as unknown as JsonValue,
            bank: entry.bank,
            category: entry.category,
            source: "user",
          },
          existing ? { expectedRevision: existing.revision } : undefined,
        );
      }
    });
  }

  async setFavorite(
    entryId: string,
    favorite: boolean,
    now = new Date().toISOString(),
  ): Promise<void> {
    const id = `bank-favorite:${entryId}`;
    const existing = await this.storage.settings.get(id);
    await this.storage.settings.save(
      {
        id,
        kind: "settings",
        revision: existing ? existing.revision + 1 : 1,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        archivedAt: null,
        name: id,
        data: favorite,
      },
      existing ? { expectedRevision: existing.revision } : undefined,
    );
  }
}
