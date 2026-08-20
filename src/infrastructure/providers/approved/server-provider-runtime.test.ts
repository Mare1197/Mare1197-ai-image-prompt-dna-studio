import type { PromptComposition } from "../../../../packages/prompt-composer/src";
import {
  ChatGptImagesAdapter,
  NanoBananaProAdapter,
} from "../../../../packages/provider-adapters/src";
import {
  createServerProviderCatalog,
  createServerProviderTransport,
  ProviderRequestError,
} from "./server-provider-runtime";

describe("server provider runtime", () => {
  it("derives connection state without exposing credentials", () => {
    const catalog = createServerProviderCatalog({
      OPENAI_API_KEY: "openai_server_secret",
      GEMINI_API_KEY: undefined,
    });

    expect(catalog).toMatchObject({
      promptOnly: false,
      providers: [
        { providerId: "chatgpt-images", connected: true },
        { providerId: "nano-banana-pro", connected: false },
      ],
    });
    expect(JSON.stringify(catalog)).not.toContain("openai_server_secret");
    expect(
      createServerProviderTransport("nano-banana-pro", {
        environment: {
          OPENAI_API_KEY: undefined,
          GEMINI_API_KEY: undefined,
        },
      }),
    ).toBeNull();
  });

  it("maps a verified ChatGPT Images request to the server-only API call", async () => {
    const fetchImplementation = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        void input;
        void init;
        return new Response(
          JSON.stringify({
            data: [{ b64_json: Buffer.from([1, 2, 3]).toString("base64") }],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      },
    );
    const transport = createServerProviderTransport("chatgpt-images", {
      environment: {
        OPENAI_API_KEY: "openai_server_secret",
        GEMINI_API_KEY: undefined,
      },
      fetchImplementation,
    });
    const adapter = new ChatGptImagesAdapter();
    const prepared = adapter.prepare({
      composition: composition(),
      presetSize: "landscape",
      outputCount: 1,
      references: [],
    });

    await expect(
      adapter.submit(
        prepared,
        transport!,
        new AbortController().signal,
      ),
    ).resolves.toEqual([
      { mimeType: "image/png", bytes: new Uint8Array([1, 2, 3]) },
    ]);
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImplementation.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/images/generations");
    expect(init?.headers).toMatchObject({
      authorization: "Bearer openai_server_secret",
      "content-type": "application/json",
    });
    const body = JSON.parse(String(init?.body));
    expect(body).toEqual({
      model: "gpt-image-2",
      prompt: "ACTIVE CLEAN PROMPT",
      size: "1536x1024",
      n: 1,
      output_format: "png",
    });
    expect(JSON.stringify(body)).not.toContain("openai_server_secret");
  });

  it("uses the OpenAI edit endpoint when relevant image references are present", async () => {
    const fetchImplementation = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        void input;
        void init;
        return new Response(
          JSON.stringify({
            data: [{ b64_json: Buffer.from([4]).toString("base64") }],
          }),
          { status: 200 },
        );
      },
    );
    const transport = createServerProviderTransport("chatgpt-images", {
      environment: {
        OPENAI_API_KEY: "server-key",
        GEMINI_API_KEY: undefined,
      },
      fetchImplementation,
    });
    const adapter = new ChatGptImagesAdapter();
    const prepared = adapter.prepare({
      composition: composition(),
      presetSize: "square",
      outputCount: 1,
      references: [
        {
          id: "vehicle-angle",
          mimeType: "image/png",
          bytes: new Uint8Array([9, 8, 7]),
        },
      ],
    });

    await adapter.submit(
      prepared,
      transport!,
      new AbortController().signal,
    );

    const [url, init] = fetchImplementation.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/images/edits");
    expect(init?.body).toBeInstanceOf(FormData);
    const form = init?.body as FormData;
    expect(form.get("prompt")).toBe("ACTIVE CLEAN PROMPT");
    expect(form.getAll("image[]")).toHaveLength(1);
  });

  it("encodes Gemini references and returns only non-thought final images", async () => {
    const finalBytes = Buffer.from([5, 6, 7]);
    const fetchImplementation = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        void input;
        void init;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      thought: true,
                      inlineData: {
                        mimeType: "image/png",
                        data: Buffer.from([0]).toString("base64"),
                      },
                    },
                    {
                      inlineData: {
                        mimeType: "image/png",
                        data: finalBytes.toString("base64"),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    );
    const transport = createServerProviderTransport("nano-banana-pro", {
      environment: {
        OPENAI_API_KEY: undefined,
        GEMINI_API_KEY: "gemini_server_secret",
      },
      fetchImplementation,
    });
    const adapter = new NanoBananaProAdapter();
    const prepared = adapter.prepare({
      composition: composition(),
      presetSize: "story",
      outputCount: 1,
      references: [
        {
          id: "wardrobe-reference",
          mimeType: "image/webp",
          bytes: new Uint8Array([9, 8]),
        },
      ],
    });

    await expect(
      adapter.submit(
        prepared,
        transport!,
        new AbortController().signal,
      ),
    ).resolves.toEqual([
      { mimeType: "image/png", bytes: new Uint8Array(finalBytes) },
    ]);
    const [url, init] = fetchImplementation.mock.calls[0]!;
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent",
    );
    expect(init?.headers).toMatchObject({
      "content-type": "application/json",
      "x-goog-api-key": "gemini_server_secret",
    });
    const body = JSON.parse(String(init?.body));
    expect(body.contents[0].parts).toEqual([
      { text: "ACTIVE CLEAN PROMPT" },
      {
        inlineData: {
          mimeType: "image/webp",
          data: Buffer.from([9, 8]).toString("base64"),
        },
      },
    ]);
    expect(body.generationConfig.imageConfig.aspectRatio).toBe("9:16");
    expect(JSON.stringify(body)).not.toContain("WORKING NOTES");
    expect(JSON.stringify(body)).not.toContain("gemini_server_secret");
  });

  it("normalizes provider failures without returning remote response bodies", async () => {
    const transport = createServerProviderTransport("chatgpt-images", {
      environment: {
        OPENAI_API_KEY: "rejected-secret",
        GEMINI_API_KEY: undefined,
      },
      fetchImplementation: async () =>
        new Response(
          JSON.stringify({
            error: {
              message: "remote body with rejected-secret should stay private",
            },
          }),
          { status: 401 },
        ),
    });
    const adapter = new ChatGptImagesAdapter();
    const prepared = adapter.prepare({
      composition: composition(),
      presetSize: "square",
      outputCount: 1,
      references: [],
    });

    const promise = adapter.submit(
      prepared,
      transport!,
      new AbortController().signal,
    );

    await expect(promise).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(promise).rejects.not.toThrow(/rejected-secret|remote body/);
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
    sections: [],
    preservedLocks: [],
    acceptedReframingIds: [],
  };
}
