import {
  InvalidGenerationTransitionError,
  transitionGenerationStatus,
} from "./state-machine";
import type { GenerationStatus } from "./types";
import type { ObjectStore } from "@/application/ports/object-store";
import { OpfsObjectStore } from "@/infrastructure/local/opfs-object-store";

describe("transitionGenerationStatus", () => {
  it("follows the successful generation lifecycle in order", () => {
    const lifecycle: GenerationStatus[] = [
      "draft",
      "prepared",
      "confirming",
      "submitting",
      "storing",
    ];

    for (let index = 0; index < lifecycle.length - 1; index += 1) {
      expect(
        transitionGenerationStatus(lifecycle[index], lifecycle[index + 1]),
      ).toBe(lifecycle[index + 1]);
    }
  });

  it("uses a distinct failed terminal state for generation errors", () => {
    expect(transitionGenerationStatus("submitting", "failed")).toBe("failed");
    expect(() => transitionGenerationStatus("failed", "prepared")).toThrow(
      InvalidGenerationTransitionError,
    );
  });

  it("uses a distinct cancelled terminal state before local storage begins", () => {
    expect(transitionGenerationStatus("confirming", "cancelled")).toBe(
      "cancelled",
    );
    expect(() => transitionGenerationStatus("cancelled", "prepared")).toThrow(
      InvalidGenerationTransitionError,
    );
  });

  it("requires successful storage before completion", () => {
    expect(() => transitionGenerationStatus("submitting", "completed")).toThrow(
      InvalidGenerationTransitionError,
    );
    expect(() => transitionGenerationStatus("storing", "cancelled")).toThrow(
      InvalidGenerationTransitionError,
    );
    expect(() => transitionGenerationStatus("storing", "completed")).toThrow(
      /stored object/i,
    );
  });

  it("completes only with non-empty evidence returned by ObjectStore.put", async () => {
    const writable = { write: async () => undefined, close: async () => undefined };
    const file = {
      createWritable: async () => writable,
    } as unknown as FileSystemFileHandle;
    const directory = {
      getDirectoryHandle: async () => directory,
      getFileHandle: async () => file,
    } as unknown as FileSystemDirectoryHandle;
    const store: ObjectStore = new OpfsObjectStore(async () => directory);

    const storedObject = await store.put({
      bytes: new TextEncoder().encode("stored output"),
      extension: "png",
      mimeType: "image/png",
    });

    expect(
      transitionGenerationStatus("storing", "completed", [storedObject]),
    ).toBe("completed");
  });

  it("cannot complete when ObjectStore.put fails", async () => {
    const store: ObjectStore = {
      put: async () => {
        throw new Error("storage full");
      },
      get: async () => null,
    };

    await expect(
      store.put({
        bytes: new Uint8Array([1]),
        extension: "png",
        mimeType: "image/png",
      }),
    ).rejects.toThrow("storage full");
    expect(() => transitionGenerationStatus("storing", "completed")).toThrow(
      /stored object/i,
    );
  });
});
