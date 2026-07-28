import type {
  ObjectStore,
  ObjectStorePutRequest,
  StoredObject,
} from "@/application/ports/object-store";
import type { LocalDatabase } from "./database";

export class IndexedDbObjectStore implements ObjectStore {
  constructor(private readonly database: LocalDatabase) {}

  async put(request: ObjectStorePutRequest): Promise<StoredObject> {
    const extension = request.extension.replace(/^\./, "").toLowerCase();
    if (!/^[a-z0-9]+$/.test(extension)) {
      throw new Error("Object extension must contain only letters and numbers");
    }

    const bytes = new Uint8Array(request.bytes);
    const sha256 = await hashBytes(bytes);
    const objectKey = `/indexeddb/${sha256.slice(0, 2)}/${sha256}.${extension}`;

    await this.database.objectBlobs.put({
      objectKey,
      sha256,
      mimeType: request.mimeType,
      byteLength: bytes.byteLength,
      bytes,
      createdAt: new Date().toISOString(),
    });

    return {
      sha256,
      objectKey,
      mimeType: request.mimeType,
      byteLength: bytes.byteLength,
    } as StoredObject;
  }

  async get(objectKey: string): Promise<Uint8Array | null> {
    const record = await this.database.objectBlobs.get(objectKey);
    return record ? new Uint8Array(record.bytes) : null;
  }
}

async function hashBytes(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
