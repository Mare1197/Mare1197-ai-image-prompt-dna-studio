import { migrateStudioSnapshot } from "../migrations";
import type { StudioDatabaseSnapshot } from "../schema/records";
import { InMemoryStudioStorage } from "./memory";

const BROWSER_STORAGE_FORMAT = "prompt-dna-studio-browser-storage";
const DEFAULT_MAX_BYTES = 4 * 1024 * 1024;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface BrowserEnvelope {
  format: typeof BROWSER_STORAGE_FORMAT;
  snapshot: StudioDatabaseSnapshot;
}

export class BrowserStudioStorage extends InMemoryStudioStorage {
  constructor(
    storage: StorageLike,
    key = "prompt-dna-studio",
    maxBytes = DEFAULT_MAX_BYTES,
  ) {
    const raw = storage.getItem(key);
    const initialSnapshot = raw ? parseBrowserEnvelope(raw) : undefined;
    super({
      initialSnapshot,
      capabilities: {
        durable: true,
        transactional: true,
        structuredQueries: false,
        maxMetadataBytes: maxBytes,
      },
      beforeCommit: (snapshot) => {
        const encoded = JSON.stringify({
          format: BROWSER_STORAGE_FORMAT,
          snapshot,
        } satisfies BrowserEnvelope);
        const byteLength = new TextEncoder().encode(encoded).byteLength;
        if (byteLength > maxBytes) {
          throw new Error(
            `Browser metadata quota exceeded (${byteLength}/${maxBytes} bytes)`,
          );
        }
        storage.setItem(key, encoded);
      },
    });
  }
}

export function parseBrowserEnvelope(value: string): StudioDatabaseSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Browser Studio storage contains invalid JSON");
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !("format" in parsed) ||
    (parsed as { format: unknown }).format !== BROWSER_STORAGE_FORMAT ||
    !("snapshot" in parsed)
  ) {
    throw new Error("Browser Studio storage envelope is unsupported");
  }
  return migrateStudioSnapshot(
    (parsed as { snapshot: unknown }).snapshot,
  );
}
