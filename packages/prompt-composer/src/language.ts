import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import {
  addressKey,
  readAddress,
  type DnaAddress,
  type DnaDirective,
  type PromptDNA,
  type WeightedBankSelection,
} from "../../prompt-dna/src";
import type { JsonValue } from "../../shared-types/src";

export function sentence(value: string): string {
  const clean = value
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
  if (!clean) return "";
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

export function joinNatural(values: readonly string[]): string {
  const clean = values.map((value) => value.trim()).filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean.at(-1)}`;
}

export function entryPhrase(
  entries: ReadonlyMap<string, BankEntry>,
  entryId: string | null | undefined,
): string {
  if (!entryId) return "";
  const entry = entries.get(entryId);
  return entry?.promptFragment?.trim() || entry?.displayName || entryId;
}

export function weightedPhrases(
  entries: ReadonlyMap<string, BankEntry>,
  selections: readonly WeightedBankSelection[],
): Array<{ phrase: string; strength: number; priority: number; entryId: string }> {
  return [...selections]
    .sort(
      (left, right) =>
        right.priority - left.priority ||
        right.strength - left.strength ||
        left.entryId.localeCompare(right.entryId),
    )
    .map((selection) => ({
      phrase: entryPhrase(entries, selection.entryId),
      strength: selection.strength,
      priority: selection.priority,
      entryId: selection.entryId,
    }));
}

export function describeLocks(
  dna: PromptDNA,
  entries: ReadonlyMap<string, BankEntry>,
): { text: string; targets: DnaAddress[] } {
  const directives = dna.directives
    .filter((directive) => directive.lock !== "none")
    .sort(
      (left, right) =>
        lockOrder(left) - lockOrder(right) ||
        right.priority - left.priority ||
        addressKey(left.target).localeCompare(addressKey(right.target)),
    );
  const clauses: string[] = [];
  const targets: DnaAddress[] = [];
  for (const directive of directives) {
    const value = readAddress(dna, directive.target);
    if (!value.found || value.value === undefined) continue;
    const description = describeJson(value.value, entries);
    if (!description) continue;
    const label = describeAddress(directive.target);
    clauses.push(
      directive.lock === "exact"
        ? `Keep ${label} exactly as ${description}`
        : `Maintain ${label} closely as ${description}`,
    );
    targets.push(directive.target);
  }
  return { text: joinNatural(clauses), targets };
}

function describeJson(
  value: JsonValue,
  entries: ReadonlyMap<string, BankEntry>,
): string {
  if (value === null) return "unset";
  if (typeof value === "string") return entryPhrase(entries, value) || value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return joinNatural(
      value.map((item) => describeJson(item, entries)).filter(Boolean),
    );
  }
  return joinNatural(
    Object.entries(value)
      .filter(([key]) => key !== "id" && key !== "kind")
      .map(([key, item]) => {
        const described = describeJson(item, entries);
        return described ? `${humanize(key)} ${described}` : "";
      })
      .filter(Boolean),
  );
}

function describeAddress(address: DnaAddress): string {
  const field = address.path
    .split("/")
    .filter(Boolean)
    .map(humanize)
    .join(" ");
  return address.scope === "document"
    ? field || "document"
    : `${address.scope} ${address.id} ${field}`.trim();
}

function humanize(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .toLowerCase();
}

function lockOrder(directive: DnaDirective): number {
  return directive.lock === "exact" ? 0 : 1;
}
