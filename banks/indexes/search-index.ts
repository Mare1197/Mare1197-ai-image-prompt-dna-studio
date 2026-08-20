import type { BankEntry, BankType } from "../schemas";

export interface BankSearchOptions {
  bank?: BankType;
  category?: string;
  tags?: string[];
  favoritesOnly?: boolean;
  compatibleWith?: string[];
  conflictingWith?: string[];
  offset?: number;
  limit?: number;
}

interface IndexedEntry {
  entry: BankEntry;
  name: string;
  aliases: string[];
  tags: string[];
  searchable: string;
}

export class BankSearchIndex {
  private readonly entries: IndexedEntry[];
  private readonly aliases = new Map<string, Set<string>>();

  constructor(entries: BankEntry[]) {
    const ids = new Set<string>();
    this.entries = entries.map((entry) => {
      if (ids.has(entry.id)) throw new Error(`Duplicate search entry ${entry.id}`);
      ids.add(entry.id);
      const indexed: IndexedEntry = {
        entry: structuredClone(entry),
        name: normalize(`${entry.name} ${entry.displayName}`),
        aliases: entry.aliases.map(normalize),
        tags: entry.shortTags.map(normalize),
        searchable: normalize(
          [
            entry.name,
            entry.displayName,
            entry.description,
            entry.promptFragment ?? "",
            ...entry.aliases,
            ...entry.shortTags,
          ].join(" "),
        ),
      };
      for (const alias of indexed.aliases) {
        const values = this.aliases.get(alias) ?? new Set<string>();
        values.add(entry.id);
        this.aliases.set(alias, values);
      }
      return indexed;
    });
  }

  search(query = "", options: BankSearchOptions = {}): BankEntry[] {
    const normalizedQuery = normalize(query);
    const requiredTags = (options.tags ?? []).map(normalize);
    const compatible = new Set(options.compatibleWith ?? []);
    const conflicting = new Set(options.conflictingWith ?? []);
    const offset = Math.max(0, options.offset ?? 0);
    const limit = Math.max(0, options.limit ?? 50);

    return this.entries
      .filter(({ entry, tags, searchable }) => {
        if (options.bank && entry.bank !== options.bank) return false;
        if (options.category && entry.category !== options.category) return false;
        if (options.favoritesOnly && !entry.isFavorite) return false;
        if (normalizedQuery && !searchable.includes(normalizedQuery)) return false;
        if (requiredTags.some((tag) => !tags.includes(tag))) return false;
        if (
          compatible.size > 0 &&
          !entry.compatibleItems.some((id) => compatible.has(id))
        ) {
          return false;
        }
        if (
          conflicting.size > 0 &&
          entry.conflictingItems.some((id) => conflicting.has(id))
        ) {
          return false;
        }
        return true;
      })
      .map((indexed) => ({
        indexed,
        score: score(indexed, normalizedQuery),
      }))
      .sort(
        (left, right) =>
          right.score - left.score ||
          left.indexed.entry.displayName.localeCompare(
            right.indexed.entry.displayName,
          ) ||
          left.indexed.entry.id.localeCompare(right.indexed.entry.id),
      )
      .slice(offset, offset + limit)
      .map(({ indexed }) => structuredClone(indexed.entry));
  }

  resolveAlias(alias: string): string[] {
    return Array.from(this.aliases.get(normalize(alias)) ?? []).sort();
  }
}

function score(entry: IndexedEntry, query: string): number {
  if (!query) return 0;
  if (entry.name === query) return 100;
  if (entry.aliases.includes(query)) return 90;
  if (entry.name.startsWith(query)) return 70;
  if (entry.tags.includes(query)) return 60;
  return entry.searchable.includes(query) ? 10 : 0;
}

export function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
