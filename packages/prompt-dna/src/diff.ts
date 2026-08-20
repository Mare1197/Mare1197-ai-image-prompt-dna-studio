import type { JsonValue } from "../../shared-types/src";
import { escapePathSegment } from "./address";
import type { PromptDNA, PromptDNADiffEntry } from "./types";

const IGNORED_METADATA_PATHS = new Set(["/createdAt", "/updatedAt"]);

export function diffPromptDNA(
  before: PromptDNA,
  after: PromptDNA,
): PromptDNADiffEntry[] {
  const beforeMap = flatten(before);
  const afterMap = flatten(after);
  const paths = Array.from(
    new Set([...beforeMap.keys(), ...afterMap.keys()]),
  ).sort();
  const entries: PromptDNADiffEntry[] = [];

  for (const path of paths) {
    if (IGNORED_METADATA_PATHS.has(path)) continue;
    const left = beforeMap.get(path);
    const right = afterMap.get(path);
    if (canonical(left) === canonical(right)) continue;
    entries.push({
      path,
      before: left,
      after: right,
      kind:
        left === undefined
          ? "added"
          : right === undefined
            ? "removed"
            : "changed",
    });
  }
  return entries;
}

function flatten(value: unknown): Map<string, JsonValue> {
  const output = new Map<string, JsonValue>();
  visit(value, "", output);
  return output;
}

function visit(
  value: unknown,
  path: string,
  output: Map<string, JsonValue>,
): void {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    output.set(path || "/", value);
    return;
  }
  if (Array.isArray(value)) {
    const stable = value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        ("id" in item || "entryId" in item || "referenceId" in item),
    );
    value.forEach((item, index) => {
      const identifier =
        stable && item && typeof item === "object"
          ? String(
              "id" in item
                ? item.id
                : "entryId" in item
                  ? item.entryId
                  : item.referenceId,
            )
          : String(index);
      visit(item, `${path}/${escapePathSegment(identifier)}`, output);
    });
    if (value.length === 0) output.set(path || "/", []);
    return;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(
      ([left], [right]) => left.localeCompare(right),
    );
    for (const [key, child] of entries) {
      visit(child, `${path}/${escapePathSegment(key)}`, output);
    }
    if (entries.length === 0) output.set(path || "/", {});
  }
}

function canonical(value: JsonValue | undefined): string {
  return value === undefined ? "__undefined__" : JSON.stringify(value);
}
