import type { ZodIssue } from "zod";
import type { ValidationResult } from "../../validation/src";
import { promptDNASchema } from "./schema";
import { readAddress } from "./address";
import type {
  DnaAddress,
  DnaValidationIssue,
  PromptDNA,
} from "./types";

export function validatePromptDNA(
  value: unknown,
): ValidationResult<PromptDNA, DnaAddress | string> {
  const parsed = promptDNASchema.safeParse(value);
  if (!parsed.success) {
    return {
      value: null,
      issues: parsed.error.issues.map(schemaIssue),
    };
  }

  const dna = parsed.data as PromptDNA;
  const issues: DnaValidationIssue[] = [];

  reportDuplicateIds(
    dna.humans.map((item) => item.id),
    "humans",
    issues,
  );
  reportDuplicateIds(
    dna.creatures.map((item) => item.id),
    "creatures",
    issues,
  );
  reportDuplicateIds(
    dna.vehicles.map((item) => item.id),
    "vehicles",
    issues,
  );
  reportDuplicateIds(
    dna.directives.map((item) => item.id),
    "directives",
    issues,
  );
  reportDuplicateIds(
    dna.requestedChanges.map((item) => item.id),
    "requestedChanges",
    issues,
  );
  reportDuplicateIds(
    dna.exclusions.map((item) => item.id),
    "exclusions",
    issues,
  );

  for (const human of dna.humans) {
    const adultOnly = human.wardrobe.garments.some(
      (garment) => garment.editorialAdultOnly,
    );
    if (adultOnly && human.adultStatus !== "adult-confirmed") {
      issues.push({
        code: "adult-wardrobe-requires-confirmed-adult",
        severity: "error",
        path: {
          scope: "human",
          id: human.id,
          path: "/wardrobe/garments",
        },
        message:
          "Adult editorial wardrobe requires a clearly adult human subject.",
        source: "policy",
        repairable: false,
      });
    }
  }

  for (const directive of dna.directives) {
    validateAddress(dna, directive.target, issues, "directive");
  }
  for (const request of dna.requestedChanges) {
    for (const address of request.scope) {
      validateAddress(dna, address, issues, "change request");
    }
  }
  for (const exclusion of dna.exclusions) {
    if (exclusion.target) {
      validateAddress(dna, exclusion.target, issues, "exclusion");
    }
  }
  for (const reference of dna.references) {
    for (const address of reference.populatedTargets) {
      validateAddress(dna, address, issues, "reference");
    }
  }

  return { value: dna, issues };
}

function validateAddress(
  dna: PromptDNA,
  address: DnaAddress,
  issues: DnaValidationIssue[],
  owner: string,
): void {
  if (
    address.scope === "document" &&
    /^\/(humans|creatures|vehicles)(?:\/|$)/.test(address.path)
  ) {
    issues.push({
      code: "unstable-entity-address",
      severity: "error",
      path: address,
      message: `${owner} must address humans, creatures, and vehicles by stable entity ID.`,
      source: "schema",
      repairable: true,
    });
    return;
  }

  const result = readAddress(dna, address);
  if (!result.found) {
    issues.push({
      code: "unresolved-dna-address",
      severity: "error",
      path: address,
      message: `${owner} targets a missing entity or field.`,
      source: "schema",
      repairable: true,
    });
  }
}

function reportDuplicateIds(
  ids: readonly string[],
  collection: string,
  issues: DnaValidationIssue[],
): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      issues.push({
        code: "duplicate-id",
        severity: "error",
        path: `/${collection}`,
        message: `Duplicate ID "${id}" found in ${collection}.`,
        source: "schema",
        repairable: true,
      });
    }
    seen.add(id);
  }
}

function schemaIssue(issue: ZodIssue): DnaValidationIssue {
  return {
    code: `schema-${issue.code}`,
    severity: "error",
    path: `/${issue.path.map(String).join("/")}`,
    message: issue.message,
    source: "schema",
    repairable: false,
  };
}
