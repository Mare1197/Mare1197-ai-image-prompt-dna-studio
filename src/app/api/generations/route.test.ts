import { POST } from "./route";

describe("generation route safety boundary", () => {
  it("rejects cross-origin generation requests", async () => {
    const response = await POST(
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
  });

  it("requires an explicit confirmation marker", async () => {
    const response = await POST(
      generationRequest({
        confirmed: false,
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringMatching(/invalid/i),
    });
  });

  it("rejects a prompt whose reviewed checksum changed", async () => {
    const response = await POST(
      generationRequest({
        confirmed: true,
        promptSha256: "0".repeat(64),
      }),
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringMatching(/checksum/i),
    });
  });
});

function generationRequest(overrides: Record<string, unknown>): Request {
  return new Request("https://studio.example/api/generations", {
    method: "POST",
    headers: {
      origin: "https://studio.example",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      endpointId: "hf-inference:test:model",
      sourcePrompt: "A calm graphite observatory",
      providerBoundPrompt: "A calm graphite observatory",
      promptSha256: "0".repeat(64),
      preset: "landscape",
      confirmed: true,
      ...overrides,
    }),
  });
}
