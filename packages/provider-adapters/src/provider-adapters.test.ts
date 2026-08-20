import type { PromptComposition } from "../../prompt-composer/src";
import {
  ChatGptImagesAdapter,
  createProviderCatalog,
  NanoBananaProAdapter,
} from "./adapters";
import type { ProviderTransport } from "./types";

describe("provider adapters", () => {
  it("exposes only ChatGPT Images and Nano Banana Pro with prompt-only fallback", () => {
    const catalog = createProviderCatalog({});
    expect(catalog.promptOnly).toBe(true);
    expect(catalog.providers.map((provider) => provider.providerId)).toEqual([
      "chatgpt-images",
      "nano-banana-pro",
    ]);
    expect(catalog.providers.every((provider) => provider.disabledReason)).toBe(
      true,
    );
    expect(
      createProviderCatalog({ "chatgpt-images": true }).promptOnly,
    ).toBe(false);
  });

  it.each([
    ["square", "1024x1024"],
    ["portrait", "1024x1536"],
    ["story", "1024x1536"],
    ["landscape", "1536x1024"],
  ] as const)("maps named %s privately for ChatGPT Images", (preset, size) => {
    const prepared = new ChatGptImagesAdapter().prepare({
      composition: composition(),
      presetSize: preset,
      outputCount: 2,
      references: [],
    });
    expect(prepared).toMatchObject({
      providerId: "chatgpt-images",
      modelId: "gpt-image-2",
      payload: {
        prompt: "ACTIVE CLEAN PROMPT",
        size,
        n: 2,
      },
    });
  });

  it.each([
    ["square", "1:1"],
    ["portrait", "4:5"],
    ["story", "9:16"],
    ["landscape", "16:9"],
  ] as const)("maps named %s privately for Nano Banana Pro", (preset, ratio) => {
    const prepared = new NanoBananaProAdapter().prepare({
      composition: composition(),
      presetSize: preset,
      outputCount: 1,
      references: [],
    });
    expect(prepared.modelId).toBe("gemini-3-pro-image");
    expect(prepared.payload).toMatchObject({
      generationConfig: {
        imageConfig: { aspectRatio: ratio },
      },
    });
  });

  it("sends only the active clean prompt and relevant references", () => {
    const prepared = new NanoBananaProAdapter().prepare({
      composition: composition(),
      presetSize: "landscape",
      outputCount: 1,
      references: [
        {
          id: "ref-1",
          mimeType: "image/png",
          bytes: new Uint8Array([1, 2, 3]),
        },
      ],
    });
    const encoded = JSON.stringify(prepared.payload);
    expect(encoded).toContain("ACTIVE CLEAN PROMPT");
    expect(encoded).not.toContain("RAW SOURCE");
    expect(encoded).not.toContain("WORKING NOTES");
    expect(prepared.referenceIds).toEqual(["ref-1"]);
  });

  it("rejects tampered provider prompt payloads before transport", async () => {
    const adapter = new ChatGptImagesAdapter();
    const prepared = adapter.prepare({
      composition: composition(),
      presetSize: "square",
      outputCount: 1,
      references: [],
    });
    prepared.payload.prompt = "TAMPERED";
    const transport: ProviderTransport = {
      send: vi.fn(),
    };
    expect(() =>
      adapter.submit(prepared, transport, new AbortController().signal),
    ).toThrow("differs");
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("delegates verified requests to an injected server transport", async () => {
    const adapter = new ChatGptImagesAdapter();
    const prepared = adapter.prepare({
      composition: composition(),
      presetSize: "square",
      outputCount: 1,
      references: [],
    });
    const output = {
      mimeType: "image/png",
      bytes: new Uint8Array([9]),
    };
    const transport: ProviderTransport = {
      send: vi.fn().mockResolvedValue([output]),
    };
    await expect(
      adapter.submit(prepared, transport, new AbortController().signal),
    ).resolves.toEqual([output]);
    expect(transport.send).toHaveBeenCalledWith(
      prepared,
      expect.any(AbortSignal),
    );
  });
});

function composition(): PromptComposition {
  return {
    kind: "CLEAN_RENDER_PROMPT",
    dnaId: "dna-1",
    mode: "detailed",
    cleanRenderPrompt: "ACTIVE CLEAN PROMPT",
    concisePrompt: "ACTIVE CLEAN PROMPT",
    detailedPrompt: "ACTIVE CLEAN PROMPT",
    structuredText: "WORKING NOTES",
    sections: [
      {
        id: "goal",
        title: "Goal",
        text: "RAW SOURCE",
      },
    ],
    preservedLocks: [],
    acceptedReframingIds: [],
  };
}
