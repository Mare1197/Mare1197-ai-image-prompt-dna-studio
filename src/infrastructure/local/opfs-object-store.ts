import type {
  ObjectStore,
  ObjectStorePutRequest,
  StoredObject,
} from "@/application/ports/object-store";

type RootProvider = () => Promise<FileSystemDirectoryHandle>;

export class OpfsUnsupportedError extends Error {
  constructor() {
    super("Origin Private File System is not supported in this environment");
    this.name = "OpfsUnsupportedError";
  }
}

export class OpfsObjectStore implements ObjectStore {
  constructor(private readonly getRoot?: RootProvider) {}

  async put(request: ObjectStorePutRequest): Promise<StoredObject> {
    const extension = request.extension.replace(/^\./, "").toLowerCase();

    if (!/^[a-z0-9]+$/.test(extension)) {
      throw new Error("Object extension must contain only letters and numbers");
    }

    const bytes = new Uint8Array(request.bytes);
    const sha256 = await hashBytes(bytes);
    const prefix = sha256.slice(0, 2);
    const fileName = `${sha256}.${extension}`;
    const root = await this.resolveRoot();
    const objects = await root.getDirectoryHandle("objects", { create: true });
    const prefixDirectory = await objects.getDirectoryHandle(prefix, {
      create: true,
    });
    const file = await prefixDirectory.getFileHandle(fileName, { create: true });
    const writable = await file.createWritable();

    await writable.write(bytes);
    await writable.close();

    return {
      sha256,
      objectKey: `/objects/${prefix}/${fileName}`,
      mimeType: request.mimeType,
      byteLength: bytes.byteLength,
    } as StoredObject;
  }

  async get(objectKey: string): Promise<Uint8Array | null> {
    const match = /^\/objects\/([0-9a-f]{2})\/([0-9a-f]{64}\.[a-z0-9]+)$/.exec(
      objectKey,
    );

    if (!match) {
      return null;
    }

    try {
      const root = await this.resolveRoot();
      const objects = await root.getDirectoryHandle("objects");
      const prefixDirectory = await objects.getDirectoryHandle(match[1]);
      const handle = await prefixDirectory.getFileHandle(match[2]);
      const file = await handle.getFile();

      return new Uint8Array(await file.arrayBuffer());
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotFoundError") {
        return null;
      }

      throw error;
    }
  }

  private async resolveRoot(): Promise<FileSystemDirectoryHandle> {
    if (this.getRoot) {
      return this.getRoot();
    }

    if (typeof navigator === "undefined") {
      throw new OpfsUnsupportedError();
    }

    const storage = navigator.storage as StorageManager & {
      getDirectory?: () => Promise<FileSystemDirectoryHandle>;
    };

    if (typeof storage?.getDirectory !== "function") {
      throw new OpfsUnsupportedError();
    }

    return storage.getDirectory();
  }
}

async function hashBytes(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
