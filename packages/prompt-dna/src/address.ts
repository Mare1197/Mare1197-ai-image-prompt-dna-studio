import type { JsonValue } from "../../shared-types/src";
import type { DnaAddress, PromptDNA } from "./types";

export function addressKey(address: DnaAddress): string {
  if (address.scope === "document") {
    return `document${address.path}`;
  }
  return `${address.scope}:${address.id}${address.path}`;
}

export function addressesOverlap(
  left: DnaAddress,
  right: DnaAddress,
): boolean {
  if (left.scope !== right.scope) return false;
  if (
    left.scope !== "document" &&
    right.scope !== "document" &&
    left.id !== right.id
  ) {
    return false;
  }
  return pathContains(left.path, right.path) || pathContains(right.path, left.path);
}

export function addressContains(
  container: DnaAddress,
  candidate: DnaAddress,
): boolean {
  if (container.scope !== candidate.scope) return false;
  if (
    container.scope !== "document" &&
    candidate.scope !== "document" &&
    container.id !== candidate.id
  ) {
    return false;
  }
  return pathContains(container.path, candidate.path);
}

export function readAddress(
  dna: PromptDNA,
  address: DnaAddress,
): { found: boolean; value: JsonValue | undefined } {
  const root = resolveRoot(dna, address);
  if (!root) return { found: false, value: undefined };
  const segments = parsePath(address.path);
  let current: unknown = root;
  for (const segment of segments) {
    if (
      current === null ||
      typeof current !== "object" ||
      !(segment in current)
    ) {
      return { found: false, value: undefined };
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return {
    found: true,
    value: current as JsonValue | undefined,
  };
}

export function mutableAddressRoot(
  dna: PromptDNA,
  address: DnaAddress,
): Record<string, unknown> | null {
  return resolveRoot(dna, address);
}

export function parsePath(path: string): string[] {
  return path
    .slice(1)
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"));
}

export function escapePathSegment(value: string): string {
  return value.replace(/~/g, "~0").replace(/\//g, "~1");
}

function pathContains(container: string, candidate: string): boolean {
  return (
    candidate === container ||
    candidate.startsWith(container.endsWith("/") ? container : `${container}/`)
  );
}

function resolveRoot(
  dna: PromptDNA,
  address: DnaAddress,
): Record<string, unknown> | null {
  if (address.scope === "document") {
    return dna as unknown as Record<string, unknown>;
  }
  if (address.scope === "human") {
    return (
      (dna.humans.find((human) => human.id === address.id) as unknown as
        | Record<string, unknown>
        | undefined) ?? null
    );
  }
  if (address.scope === "creature") {
    return (
      (dna.creatures.find((creature) => creature.id === address.id) as unknown as
        | Record<string, unknown>
        | undefined) ?? null
    );
  }
  return (
    (dna.vehicles.find((vehicle) => vehicle.id === address.id) as unknown as
      | Record<string, unknown>
      | undefined) ?? null
  );
}
