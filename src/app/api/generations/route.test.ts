import type {
  PreparedProviderRequest,
  ProviderTransport,
} from "../../../../packages/provider-adapters/src";
import { sha256Hex } from "@/infrastructure/providers/approved/server-provider-runtime";
import { createGenerationPostHandler } from "./route";

describe("generation route safety boundary", () => {
  it("rejects cross-origin generation requests before parsing the body", async () => {
    const transport: ProviderTransport = { send: vi.fn() };
    const handler = createGenerationPostHandler({
      resolveTransport: () => transport,
    });
    const response = await handler(
      new Request("https://studio.example/api/generations", {
        method: "POST",
        headers: {
          origin: "https://attacker.example",
          "content-type": "application/json",
        },
        body: "{}",
      }),
    );

    expect(response.status).toBe(403);
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("requires explicit confirmation and a complete CLEAN_RENDER_PROMPT", async () => {
    const transport: ProviderTransport = { send: vi.fn() };
    const handler = createGenerationPostHandler({
      resolveTransport: () => transport,
    });

    const unconfirmed = await handler(
      generationRequest({ confirmed: false }),
    );
    const draftKind = await handler(
      generationRequest({
        activeComposition: composition({ kind: "DRAFT_PROMPT" }),
      }),
    );

    expect(unconfirmed.status).toBe(400);
    expect(draftKind.status).toBe(400);
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("rejects legacy providers and legacy prompt-only request shapes", async () => {
    const transport: ProviderTransport = { send: vi.fn() };
    const handler = createGenerationPostHandler({
      resolveTransport: () => transport,
    });
    const legacyProvider = await handler(
      generationRequest({ providerId: "huggingface-inference" }),
    );
    const legacyShape = await handler(
      new Request("https://studio.example/api/generations", {
        method: "POST",
        headers: {
          origin: "https://studio.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          endpointId: "hf-inference:model",
          providerBoundPrompt: "A legacy prompt",
          promptSha256: sha256Hex("A legacy prompt"),
          confirmed: true,
        }),
      }),
    );

    expect(legacyProvider.status).toBe(400);
    expect(legacyShape.status).toBe(400);
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("blocks reviewed-text and checksum mismatches before transport", async () => {
    const transport: ProviderTransport = { send: vi.fn() };
    const handler = createGenerationPostHandler({
      resolveTransport: () => transport,
    });
    const reviewedMismatch = await handler(
      generationRequest({ reviewedPrompt: "A different visible prompt" }),
    );
    const hashMismatch = await handler(
      generationRequest({ promptSha256: "0".repeat(64) }),
    );

    expect(reviewedMismatch.status).toBe(409);
    expect(hashMismatch.status).toBe(409);
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("keeps prompt-only mode usable when the selected provider has no credential", async () => {
    const handler = createGenerationPostHandler({
      resolveTransport: () => null,
    });
    const response = await handler(generationRequest());

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      code: "provider-not-connected",
      promptOnly: true,
      error: expect.stringMatching(/prompt-only/i),
    });
  });

  it("submits only the exact active clean prompt through an injected transport", async () => {
    let received: PreparedProviderRequest | null = null;
    const send = vi.fn(
      async (request: PreparedProviderRequest, signal: AbortSignal) => {
        void signal;
        received = request;
        return [
          {
            mimeType: "image/png",
            bytes: new Uint8Array([1, 2, 3]),
          },
        ];
      },
    );
    const handler = createGenerationPostHandler({
      resolveTransport: () => ({ send }),
      createRunId: () => "run-test-1",
    });
    const response = await handler(
      generationRequest({
        providerId: "nano-banana-pro",
        references: [
          {
            id: "reference-1",
            mimeType: "image/png",
            bytesBase64: Buffer.from([9, 8, 7]).toString("base64"),
          },
        ],
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      runId: "run-test-1",
      providerId: "nano-banana-pro",
      modelId: "gemini-3-pro-image",
      promptSha256: sha256Hex("ACTIVE CLEAN PROMPT"),
      outputs: [
        {
          mimeType: "image/png",
          bytesBase64: "AQID",
          providerSha256: sha256Hex(new Uint8Array([1, 2, 3])),
        },
      ],
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(received).toMatchObject({
      cleanRenderPrompt: "ACTIVE CLEAN PROMPT",
      referenceIds: ["reference-1"],
    });
    const providerPayload = JSON.stringify(
      (received as unknown as PreparedProviderRequest).payload,
    );
    expect(providerPayload).toContain("ACTIVE CLEAN PROMPT");
    expect(providerPayload).not.toContain("RAW SOURCE");
    expect(providerPayload).not.toContain("WORKING NOTES");
  });
});

function generationRequest(
  overrides: Record<string, unknown> = {},
): Request {
  const prompt = "ACTIVE CLEAN PROMPT";
  return new Request("https://studio.example/api/generations", {
    method: "POST",
    headers: {
      origin: "https://studio.example",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      providerId: "chatgpt-images",
      activeComposition: composition(),
      reviewedPrompt: prompt,
      promptSha256: sha256Hex(prompt),
      presetSize: "landscape",
      outputCount: 1,
      references: [],
      confirmed: true,
      ...overrides,
    }),
  });
}

function composition(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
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
    ...overrides,
  };
}
