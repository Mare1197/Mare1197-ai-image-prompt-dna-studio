import type { BankEntry } from "../schemas";
import type { BankUserEntryStore } from "../user/user-entry-store";
import { validateBankEntries } from "../validation";

const BANK_TRANSFER_FORMAT = "prompt-dna-studio-user-banks";
const BANK_TRANSFER_VERSION = 1 as const;

export interface BankTransfer {
  format: typeof BANK_TRANSFER_FORMAT;
  version: typeof BANK_TRANSFER_VERSION;
  createdAt: string;
  entries: BankEntry[];
}

export async function exportUserBankEntries(
  store: BankUserEntryStore,
  now = new Date().toISOString(),
): Promise<BankTransfer> {
  return {
    format: BANK_TRANSFER_FORMAT,
    version: BANK_TRANSFER_VERSION,
    createdAt: now,
    entries: await store.list(),
  };
}

export function parseBankTransfer(value: string): BankTransfer {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Bank import contains invalid JSON");
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    (parsed as { format?: unknown }).format !== BANK_TRANSFER_FORMAT ||
    (parsed as { version?: unknown }).version !== BANK_TRANSFER_VERSION ||
    typeof (parsed as { createdAt?: unknown }).createdAt !== "string" ||
    !Array.isArray((parsed as { entries?: unknown }).entries)
  ) {
    throw new Error("Bank import format is unsupported");
  }
  const result = validateBankEntries(
    (parsed as { entries: unknown[] }).entries,
  );
  if (result.failures.length > 0) {
    throw new Error(
      `Bank import failed validation: ${result.failures
        .map((failure) => `${failure.index}${failure.path} ${failure.message}`)
        .join("; ")}`,
    );
  }
  if (result.entries.some((entry) => !entry.isUserCreated)) {
    throw new Error("Bank import cannot contain built-in entries");
  }
  return {
    ...(parsed as Omit<BankTransfer, "entries">),
    entries: result.entries,
  };
}

export async function importUserBankEntries(
  store: BankUserEntryStore,
  transfer: BankTransfer,
  mode: "reject" | "replace",
): Promise<void> {
  const verified = parseBankTransfer(JSON.stringify(transfer));
  await store.saveMany(verified.entries, mode);
}
