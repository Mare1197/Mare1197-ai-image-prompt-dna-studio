import { submitVerifiedGeneration } from "@/application/ports/hosted-generation-provider";
import type {
  AssetVersionId,
  IsoDateTime,
} from "@/domain/assets/types";
import type {
  GenerationIntent,
  ProviderEndpoint,
  ProviderEndpointId,
  ProviderId,
} from "@/domain/generations/types";
import { composeFinalPrompt } from "@/domain/prompts/final-prompt";
import { ProviderRequestError } from "./errors";
import { HuggingFaceInferenceAdapter } from "./huggingface-inference/adapter";
import { HuggingFaceSpaceAdapter } from "./huggingface-spaces/adapter";

const now = () => new Date("2026-07-22T10:00:00.000Z");

function png(width = 1024, height = 576): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  bytes.set([0, 0, 0, 13, 73, 72, 68, 82], 8);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

async function intent(
  presetSize: GenerationIntent["controls"]["presetSize"] = "landscape",
): Promise<GenerationIntent> {
  return {
    promptAssetVersionId: "prompt-version-1" as AssetVersionId,
    finalPrompt: await composeFinalPrompt({
      sourceText: "A calm studio",
      providerBoundText: "A calm studio",
    }),
    controls: {
      presetSize,
      outputCount: 1,
      references: [],
      variationStrength: null,
      safetyAcknowledged: true,
    },
  };
}

function inferenceEndpoint(): ProviderEndpoint {
  return {
    id: "hf-inference:nscale:model-one" as ProviderEndpointId,
    providerId: "huggingface-inference" as ProviderId,
    modelId: "org/model-one",
    providerName: "nscale",
    label: "org/model-one via nscale",
    quotaClass: "monthly-credit",
    capability: "text-to-image",
    health: "live",
    sourceUrl: "https://huggingface.co/org/model-one",
    enabled: true,
    disabledReason: null,
    verifiedAt: now().toISOString() as IsoDateTime,
  };
}

describe("HuggingFaceInferenceAdapter", () => {
  it("discovers live text-to-image provider mappings from the Hub at runtime", async () => {
    const seen: string[] = [];
    const hubFetch: typeof fetch = async (input) => {
      const url = String(input);
      seen.push(url);
      if (url.includes("/api/models?")) {
        return Response.json([{ id: "org/model-one" }, { id: "org/model-two" }]);
      }
      if (url.includes("org%2Fmodel-one")) {
        return Response.json({
          id: "org/model-one",
          pipeline_tag: "text-to-image",
          inferenceProviderMapping: {
            nscale: {
              providerId: "provider/model-one",
              status: "live",
              task: "text-to-image",
            },
          },
        });
      }
      return Response.json({
        id: "org/model-two",
        pipeline_tag: "text-to-image",
        inferenceProviderMapping: {
          paidish: {
            providerId: "provider/model-two",
            status: "staging",
            task: "text-to-image",
          },
        },
      });
    };

    const adapter = new HuggingFaceInferenceAdapter({
      accessToken: "server-only-token",
      endpoint: inferenceEndpoint(),
      hubFetch,
      inferenceClient: { textToImage: async () => new Blob([png()], { type: "image/png" }) },
      now,
    });

    const endpoints = await adapter.discover(new AbortController().signal);

    expect(seen[0]).toContain("inference_provider=all");
    expect(seen[0]).toContain("pipeline_tag=text-to-image");
    expect(endpoints).toHaveLength(1);
    expect(endpoints[0]).toMatchObject({
      modelId: "org/model-one",
      providerName: "nscale",
      health: "live",
      capability: "text-to-image",
      quotaClass: "monthly-credit",
    });
  });

  it.each([
    ["square", 1024, 1024],
    ["portrait", 896, 1120],
    ["story", 768, 1360],
    ["landscape", 1024, 576],
  ] as const)("maps the %s preset privately and reports actual dimensions", async (preset, width, height) => {
    let captured: unknown;
    const adapter = new HuggingFaceInferenceAdapter({
      accessToken: "server-only-token",
      endpoint: inferenceEndpoint(),
      hubFetch: async () => Response.json([]),
      inferenceClient: {
        textToImage: async (request) => {
          captured = request;
          return new Blob([png(width, height)], { type: "image/png" });
        },
      },
      now,
    });
    const prepared = await adapter.prepare(await intent(preset));

    const submitted = await submitVerifiedGeneration(
      adapter,
      prepared,
      {
        displayedText: prepared.exactDisplayedPrompt,
        providerBoundText: prepared.providerBoundPrompt,
      },
      new AbortController().signal,
    );

    expect(captured).toMatchObject({
      model: "org/model-one",
      provider: "nscale",
      inputs: "A calm studio",
      parameters: { width, height },
    });
    expect(submitted.outputs[0]).toMatchObject({
      mimeType: "image/png",
      width,
      height,
      source: { kind: "inline-bytes" },
    });
  });

  it("honors an already-aborted submission without calling the provider", async () => {
    let calls = 0;
    const adapter = new HuggingFaceInferenceAdapter({
      accessToken: "server-only-token",
      endpoint: inferenceEndpoint(),
      hubFetch: async () => Response.json([]),
      inferenceClient: {
        textToImage: async () => {
          calls += 1;
          return new Blob([png()], { type: "image/png" });
        },
      },
      now,
    });
    const prepared = await adapter.prepare(await intent());
    const controller = new AbortController();
    controller.abort();

    await expect(
      submitVerifiedGeneration(
        adapter,
        prepared,
        {
          displayedText: prepared.exactDisplayedPrompt,
          providerBoundText: prepared.providerBoundPrompt,
        },
        controller.signal,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(calls).toBe(0);
  });

  it("revalidates the selected model mapping during inspect", async () => {
    let live = true;
    const adapter = new HuggingFaceInferenceAdapter({
      accessToken: "server-only-token",
      endpoint: inferenceEndpoint(),
      hubFetch: async () =>
        Response.json({
          id: "org/model-one",
          pipeline_tag: "text-to-image",
          inferenceProviderMapping: {
            nscale: {
              providerId: "provider/model-one",
              status: live ? "live" : "staging",
              task: "text-to-image",
            },
          },
        }),
      inferenceClient: { textToImage: async () => new Blob([png()], { type: "image/png" }) },
      now,
    });
    live = false;

    await expect(
      adapter.inspect(inferenceEndpoint(), new AbortController().signal),
    ).resolves.toMatchObject({
      available: false,
      message: expect.stringMatching(/not live|unavailable/i),
    });
  });
});

describe("provider error normalization", () => {
  const adapter = new HuggingFaceInferenceAdapter({
    accessToken: "server-only-token",
    endpoint: inferenceEndpoint(),
    hubFetch: async () => Response.json([]),
    inferenceClient: { textToImage: async () => new Blob([png()], { type: "image/png" }) },
    now,
  });

  it.each([
    [401, "authentication", false],
    [402, "insufficient-credit", false],
    [429, "rate-limit", true],
    [500, "provider-unavailable", true],
  ] as const)("normalizes HTTP %s", (status, code, retryable) => {
    expect(adapter.normalizeError(new ProviderRequestError("failed", status))).toMatchObject({
      code,
      retryable,
    });
  });

  it.each([
    ["schema", "invalid-response"],
    ["unsafe-response", "unsafe-response"],
  ] as const)("normalizes %s failures", (kind, code) => {
    expect(
      adapter.normalizeError(new ProviderRequestError("failed", undefined, kind)),
    ).toMatchObject({ code });
  });
});

describe("HuggingFaceSpaceAdapter", () => {
  it("derives a trusted HF Space URL and disables absent configuration", async () => {
    const missing = new HuggingFaceSpaceAdapter({
      spaceId: undefined,
      apiName: undefined,
      fetch: async () => {
        throw new Error("must not fetch");
      },
      connect: async () => {
        throw new Error("must not connect");
      },
      now,
    });

    const endpoints = await missing.discover(new AbortController().signal);
    expect(endpoints[0]).toMatchObject({
      enabled: false,
      health: "incompatible",
      disabledReason: expect.stringMatching(/HF_PUBLIC_SPACE_ID/i),
    });
  });

  it("validates configured OpenAPI before enabling and copies safe output bytes", async () => {
    const bytes = png(896, 1120);
    const seen: string[] = [];
    const safeFetch: typeof fetch = async (input) => {
      const url = String(input);
      seen.push(url);
      if (url.endsWith("/gradio_api/openapi.json")) {
        return Response.json({
          openapi: "3.0.0",
          paths: {
            "/call/generate": {
              post: {
                requestBody: {
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        required: ["prompt", "width", "height"],
                        properties: {
                          prompt: { type: "string" },
                          width: { type: "integer" },
                          height: { type: "integer" },
                        },
                      },
                    },
                  },
                },
                responses: { "200": { description: "image output" } },
              },
            },
          },
        });
      }
      return new Response(bytes, {
        headers: { "content-type": "image/png", "content-length": String(bytes.length) },
      });
    };
    const adapter = new HuggingFaceSpaceAdapter({
      spaceId: "Owner/Image-Space",
      apiName: "generate",
      fetch: safeFetch,
      connect: async (spaceId) => {
        expect(spaceId).toBe("Owner/Image-Space");
        return {
          predict: async (_apiName, payload) => {
            expect(payload).toMatchObject({
              prompt: "A calm studio",
              width: 896,
              height: 1120,
            });
            return { data: [{ url: "https://owner-image-space.hf.space/file=output.png" }] };
          },
        };
      },
      now,
    });

    const [endpoint] = await adapter.discover(new AbortController().signal);
    expect(endpoint).toMatchObject({
      sourceUrl: "https://huggingface.co/spaces/Owner/Image-Space",
      enabled: true,
      quotaClass: "anonymous-daily-quota",
    });
    const prepared = await adapter.prepare(await intent("portrait"));
    const submitted = await submitVerifiedGeneration(
      adapter,
      prepared,
      {
        displayedText: prepared.exactDisplayedPrompt,
        providerBoundText: prepared.providerBoundPrompt,
      },
      new AbortController().signal,
    );

    expect(seen).toContain(
      "https://owner-image-space.hf.space/gradio_api/openapi.json",
    );
    expect(submitted.outputs[0]).toMatchObject({
      source: { kind: "inline-bytes" },
      byteLength: bytes.length,
      width: 896,
      height: 1120,
    });
  });

  it("disables an incompatible configured schema without connecting", async () => {
    let connections = 0;
    const adapter = new HuggingFaceSpaceAdapter({
      spaceId: "Owner/Image-Space",
      apiName: "generate",
      fetch: async () => Response.json({ openapi: "3.0.0", paths: {} }),
      connect: async () => {
        connections += 1;
        throw new Error("not expected");
      },
      now,
    });

    const [endpoint] = await adapter.discover(new AbortController().signal);
    expect(endpoint).toMatchObject({
      enabled: false,
      health: "incompatible",
      disabledReason: expect.stringMatching(/OpenAPI|generate/i),
    });
    expect(connections).toBe(0);
  });

  it("rejects field names outside the exact OpenAPI request schema", async () => {
    const adapter = new HuggingFaceSpaceAdapter({
      spaceId: "Owner/Image-Space",
      apiName: "generate",
      fetch: async () =>
        Response.json({
          openapi: "3.0.0",
          paths: {
            "/call/generate": {
              post: {
                description: "accepts prompt width height in some future version",
                requestBody: {
                  content: {
                    "application/json": {
                      schema: { type: "object", properties: { text: { type: "string" } } },
                    },
                  },
                },
                responses: { "200": { description: "ok" } },
              },
            },
          },
        }),
      connect: async () => {
        throw new Error("must not connect");
      },
      now,
    });

    const [endpoint] = await adapter.discover(new AbortController().signal);
    expect(endpoint).toMatchObject({
      enabled: false,
      health: "incompatible",
      disabledReason: expect.stringMatching(/schema|prompt/i),
    });
  });

  it("revalidates OpenAPI during inspect instead of echoing stale health", async () => {
    let live = true;
    const adapter = new HuggingFaceSpaceAdapter({
      spaceId: "Owner/Image-Space",
      apiName: "generate",
      fetch: async () =>
        Response.json(
          live
            ? {
                openapi: "3.0.0",
                paths: {
                  "/call/generate": {
                    post: {
                      requestBody: {
                        content: {
                          "application/json": {
                            schema: {
                              type: "object",
                              required: ["prompt", "width", "height"],
                              properties: {
                                prompt: { type: "string" },
                                width: { type: "integer" },
                                height: { type: "integer" },
                              },
                            },
                          },
                        },
                      },
                      responses: { "200": { description: "image" } },
                    },
                  },
                },
              }
            : { openapi: "3.0.0", paths: {} },
        ),
      connect: async () => {
        throw new Error("not used");
      },
      now,
    });
    const [endpoint] = await adapter.discover(new AbortController().signal);
    live = false;

    await expect(
      adapter.inspect(endpoint, new AbortController().signal),
    ).resolves.toMatchObject({ available: false, message: expect.stringMatching(/OpenAPI|generate/i) });
  });

  it("stops reading Space output once the 25 MB bound is exceeded", async () => {
    let pulls = 0;
    const megabyte = new Uint8Array(1024 * 1024);
    const output = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        if (pulls <= 40) controller.enqueue(megabyte);
        else controller.close();
      },
    });
    const adapter = new HuggingFaceSpaceAdapter({
      spaceId: "Owner/Image-Space",
      apiName: "generate",
      fetch: async (input) =>
        String(input).endsWith("openapi.json")
          ? Response.json({
              openapi: "3.0.0",
              paths: {
                "/call/generate": {
                  post: {
                    requestBody: {
                      content: {
                        "application/json": {
                          schema: {
                            type: "object",
                            required: ["prompt", "width", "height"],
                            properties: {
                              prompt: { type: "string" },
                              width: { type: "integer" },
                              height: { type: "integer" },
                            },
                          },
                        },
                      },
                    },
                    responses: { "200": { description: "image" } },
                  },
                },
              },
            })
          : new Response(output, { headers: { "content-type": "image/png" } }),
      connect: async () => ({
        predict: async () => ({
          data: [{ url: "https://owner-image-space.hf.space/file=huge.png" }],
        }),
      }),
      now,
    });
    await adapter.discover(new AbortController().signal);
    const prepared = await adapter.prepare(await intent());

    await expect(
      submitVerifiedGeneration(
        adapter,
        prepared,
        {
          displayedText: prepared.exactDisplayedPrompt,
          providerBoundText: prepared.providerBoundPrompt,
        },
        new AbortController().signal,
      ),
    ).rejects.toThrow(/25 MB/i);
    expect(pulls).toBeLessThan(40);
  });
});
