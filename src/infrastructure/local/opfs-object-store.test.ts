import { OpfsObjectStore, OpfsUnsupportedError } from "./opfs-object-store";

function createMemoryRoot(): {
  root: FileSystemDirectoryHandle;
  files: Map<string, Uint8Array>;
} {
  const files = new Map<string, Uint8Array>();

  const directory = (segments: string[]): FileSystemDirectoryHandle =>
    ({
      getDirectoryHandle: async (name: string) => directory([...segments, name]),
      getFileHandle: async (name: string) => {
        const path = [...segments, name].join("/");

        return {
          createWritable: async () => ({
            write: async (data: BufferSource | Blob | string) => {
              if (!(data instanceof Uint8Array)) {
                throw new Error("Test store expected Uint8Array content");
              }
              files.set(path, new Uint8Array(data));
            },
            close: async () => undefined,
          }),
          getFile: async () =>
            ({
              arrayBuffer: async () =>
                new Uint8Array(files.get(path) ?? new Uint8Array()).buffer,
            }) as File,
        } as FileSystemFileHandle;
      },
    }) as FileSystemDirectoryHandle;

  return { root: directory([]), files };
}

describe("OpfsObjectStore", () => {
  it("writes bytes to a content-hash path and reads them back", async () => {
    const { root, files } = createMemoryRoot();
    const store = new OpfsObjectStore(async () => root);
    const bytes = new TextEncoder().encode("hello");

    const stored = await store.put({
      bytes,
      extension: "txt",
      mimeType: "text/plain",
    });

    expect(stored).toEqual({
      sha256: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
      objectKey:
        "/objects/2c/2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824.txt",
      mimeType: "text/plain",
      byteLength: 5,
    });
    expect(
      Array.from(
        files.get(
        "objects/2c/2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824.txt",
        ) ?? [],
      ),
    ).toEqual(Array.from(bytes));
    await expect(
      store.get(stored.objectKey).then((result) => Array.from(result ?? [])),
    ).resolves.toEqual(Array.from(bytes));
  });

  it("reports unsupported environments explicitly", async () => {
    const store = new OpfsObjectStore(async () => {
      throw new OpfsUnsupportedError();
    });

    await expect(
      store.put({
        bytes: new Uint8Array([1]),
        extension: "bin",
        mimeType: "application/octet-stream",
      }),
    ).rejects.toBeInstanceOf(OpfsUnsupportedError);
  });
});
