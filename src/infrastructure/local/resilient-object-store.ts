import type {
  ObjectStore,
  ObjectStorePutRequest,
  StoredObject,
} from "@/application/ports/object-store";
import { OpfsUnsupportedError } from "./opfs-object-store";

export class ResilientObjectStore implements ObjectStore {
  constructor(
    private readonly primary: ObjectStore,
    private readonly fallback: ObjectStore,
  ) {}

  async put(request: ObjectStorePutRequest): Promise<StoredObject> {
    try {
      return await this.primary.put(request);
    } catch (error) {
      if (!isUnavailableStorageError(error)) throw error;
      return this.fallback.put(request);
    }
  }

  async get(objectKey: string): Promise<Uint8Array | null> {
    if (objectKey.startsWith("/indexeddb/")) {
      return this.fallback.get(objectKey);
    }

    try {
      return await this.primary.get(objectKey);
    } catch (error) {
      if (!isUnavailableStorageError(error)) throw error;
      return this.fallback.get(objectKey);
    }
  }
}

function isUnavailableStorageError(error: unknown): boolean {
  return (
    error instanceof OpfsUnsupportedError ||
    (error instanceof DOMException &&
      ["NotAllowedError", "InvalidStateError", "SecurityError"].includes(
        error.name,
      ))
  );
}
