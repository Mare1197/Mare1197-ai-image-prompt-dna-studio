import type { z } from "zod";
import type { BankEntry, BankType } from "../schemas/bank-entry.schema";
import { specializedBankSchemas } from "../schemas/specialized.schema";

export interface BankValidationFailure {
  index: number;
  path: string;
  message: string;
}

export interface BankValidationResult {
  entries: BankEntry[];
  failures: BankValidationFailure[];
}

export function validateBankEntry(value: unknown): BankEntry {
  if (!value || typeof value !== "object" || !("bank" in value)) {
    throw new Error("Bank entry bank is missing");
  }
  const bank = (value as { bank: unknown }).bank;
  if (typeof bank !== "string" || !(bank in specializedBankSchemas)) {
    throw new Error(`Unknown bank type: ${String(bank)}`);
  }
  return specializedBankSchemas[bank as BankType].parse(value) as BankEntry;
}

export function validateBankEntries(values: unknown[]): BankValidationResult {
  const entries: BankEntry[] = [];
  const failures: BankValidationFailure[] = [];
  values.forEach((value, index) => {
    try {
      entries.push(validateBankEntry(value));
    } catch (error) {
      if (isZodError(error)) {
        for (const issue of error.issues) {
          failures.push({
            index,
            path: `/${issue.path.map(String).join("/")}`,
            message: issue.message,
          });
        }
      } else {
        failures.push({
          index,
          path: "/",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  });
  return { entries, failures };
}

function isZodError(
  value: unknown,
): value is z.ZodError {
  return (
    value instanceof Error &&
    "issues" in value &&
    Array.isArray((value as { issues: unknown }).issues)
  );
}
