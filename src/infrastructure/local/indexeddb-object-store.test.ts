import "fake-indexeddb/auto";
import { LocalDatabase } from "./database";
import { IndexedDbObjectStore } from "./indexeddb-object-store";

describe("IndexedDbObjectStore", () => {
  let database: LocalDatabase;
  let store: IndexedDbObjectStore;

  beforeEach(() => {
    database = new LocalDatabase(`object-fallback-${crypto.randomUUID()}`);
    store = new IndexedDbObjectStore(database);
  });

  afterEach(async () => {
    await database.delete();
  });

  it("stores content-addressed bytes when OPFS is unavailable", async () => {
    const bytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    const stored = await store.put({
      bytes,
      extension: "png",
      mimeType: "image/png",
    });

    expect(stored.objectKey).toMatch(/^\/indexeddb\/[0-9a-f]{2}\//);
    expect(stored.sha256).toMatch(/^[0-9a-f]{64}$/);
    await expect(store.get(stored.objectKey)).resolves.toEqual(bytes);
  });

  it("deduplicates identical content by object key", async () => {
    const request = {
      bytes: new Uint8Array([1, 2, 3, 4]),
      extension: "webp",
      mimeType: "image/webp",
    };

    const first = await store.put(request);
    const second = await store.put(request);

    expect(second.objectKey).toBe(first.objectKey);
    await expect(database.objectBlobs.count()).resolves.toBe(1);
  });
});
