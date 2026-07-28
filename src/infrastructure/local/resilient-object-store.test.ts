import type { ObjectStore } from "@/application/ports/object-store";
import { OpfsUnsupportedError } from "./opfs-object-store";
import { ResilientObjectStore } from "./resilient-object-store";

const evidence = {
  sha256: "a".repeat(64),
  objectKey: `/indexeddb/aa/${"a".repeat(64)}.png`,
  mimeType: "image/png",
  byteLength: 3,
} as const;

describe("ResilientObjectStore", () => {
  it("falls back to IndexedDB only for unavailable browser storage", async () => {
    const primary: ObjectStore = {
      put: vi.fn().mockRejectedValue(new OpfsUnsupportedError()),
      get: vi.fn().mockRejectedValue(new OpfsUnsupportedError()),
    };
    const fallback: ObjectStore = {
      put: vi.fn().mockResolvedValue(evidence),
      get: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
    };
    const store = new ResilientObjectStore(primary, fallback);

    await expect(
      store.put({
        bytes: new Uint8Array([1, 2, 3]),
        extension: "png",
        mimeType: "image/png",
      }),
    ).resolves.toEqual(evidence);
    await expect(store.get(evidence.objectKey)).resolves.toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });

  it("does not hide primary storage corruption", async () => {
    const corruption = new Error("OPFS write was truncated");
    const primary: ObjectStore = {
      put: vi.fn().mockRejectedValue(corruption),
      get: vi.fn(),
    };
    const fallback: ObjectStore = {
      put: vi.fn(),
      get: vi.fn(),
    };
    const store = new ResilientObjectStore(primary, fallback);

    await expect(
      store.put({
        bytes: new Uint8Array([1]),
        extension: "png",
        mimeType: "image/png",
      }),
    ).rejects.toBe(corruption);
    expect(fallback.put).not.toHaveBeenCalled();
  });
});
