import type { StudioStorage } from "../contracts/studio-storage";
import { migrateStudioSnapshot } from "../migrations";
import type { StudioDatabaseSnapshot } from "../schema/records";

const BACKUP_FORMAT = "ai-image-prompt-dna-studio-backup";
const BACKUP_VERSION = 1 as const;

export interface StudioBackup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: string;
  payloadHash: string;
  snapshot: StudioDatabaseSnapshot;
}

export async function createStudioBackup(
  storage: StudioStorage,
  now = new Date().toISOString(),
): Promise<StudioBackup> {
  const snapshot = await storage.snapshot();
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: now,
    payloadHash: await sha256(canonicalJson(snapshot)),
    snapshot,
  };
}

export async function parseStudioBackup(value: string): Promise<StudioBackup> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Studio backup contains invalid JSON");
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    (parsed as { format?: unknown }).format !== BACKUP_FORMAT ||
    (parsed as { version?: unknown }).version !== BACKUP_VERSION ||
    typeof (parsed as { createdAt?: unknown }).createdAt !== "string" ||
    typeof (parsed as { payloadHash?: unknown }).payloadHash !== "string" ||
    !("snapshot" in parsed)
  ) {
    throw new Error("Studio backup format is unsupported");
  }
  const candidate = parsed as StudioBackup;
  const snapshot = migrateStudioSnapshot(candidate.snapshot);
  const actualHash = await sha256(canonicalJson(snapshot));
  if (actualHash !== candidate.payloadHash) {
    throw new Error("Studio backup payload hash does not match");
  }
  return { ...candidate, snapshot };
}

export async function restoreStudioBackup(
  storage: StudioStorage,
  backup: StudioBackup,
  mode: "merge" | "replace",
): Promise<void> {
  const verified = await parseStudioBackup(JSON.stringify(backup));
  await storage.restore(verified.snapshot, mode);
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(
      ([left], [right]) => left.localeCompare(right),
    );
    return `{${entries
      .map(
        ([key, child]) =>
          `${JSON.stringify(key)}:${canonicalJson(child)}`,
      )
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
