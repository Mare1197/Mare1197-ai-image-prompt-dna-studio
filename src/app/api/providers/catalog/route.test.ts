import {
  createCatalogForRequest,
  createCatalogGetHandler,
} from "./route";
import { createRefreshPostHandler } from "../refresh/route";

describe("approved provider catalog routes", () => {
  it("offers only ChatGPT Images and Nano Banana Pro", async () => {
    const request = new Request(
      "https://studio.example.test/api/providers/catalog",
    );
    const catalog = createCatalogForRequest(request, {
      OPENAI_API_KEY: "openai_server_secret",
      GEMINI_API_KEY: "gemini_server_secret",
    });
    const response = await createCatalogGetHandler(catalog)(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toMatch(/private/);
    expect(body).toEqual({
      promptOnly: false,
      providers: [
        {
          providerId: "chatgpt-images",
          connected: true,
          label: "ChatGPT Images",
          disabledReason: null,
        },
        {
          providerId: "nano-banana-pro",
          connected: true,
          label: "Nano Banana Pro",
          disabledReason: null,
        },
      ],
    });
    expect(JSON.stringify(body)).not.toContain("openai_server_secret");
    expect(JSON.stringify(body)).not.toContain("gemini_server_secret");
    expect(JSON.stringify(body)).not.toMatch(/hugging|sora|imagen/i);
  });

  it("reports prompt-only mode without requiring credentials", async () => {
    const request = new Request(
      "https://studio.example.test/api/providers/catalog",
    );
    const catalog = createCatalogForRequest(request, {
      OPENAI_API_KEY: undefined,
      GEMINI_API_KEY: "  ",
    });
    const response = await createCatalogGetHandler(catalog)(request);
    const body = await response.json();

    expect(body.promptOnly).toBe(true);
    expect(
      body.providers.every(
        (provider: { connected: boolean }) => !provider.connected,
      ),
    ).toBe(true);
    expect(
      body.providers.every(
        (provider: { disabledReason: string | null }) =>
          provider.disabledReason?.includes("prompt-only"),
      ),
    ).toBe(true);
  });

  it("refreshes only the local credential-state catalog and rate-limits repeats", async () => {
    const catalog = createCatalogForRequest(
      new Request("https://studio.example.test/api/providers/catalog"),
      {
        OPENAI_API_KEY: "server-only",
        GEMINI_API_KEY: undefined,
      },
    );
    let calls = 0;
    const handler = createRefreshPostHandler(
      () => catalog,
      { allow: () => ++calls === 1 },
    );
    const request = () =>
      new Request("https://studio.example.test/api/providers/refresh", {
        method: "POST",
        headers: { origin: "https://studio.example.test" },
      });

    const first = await handler(request());
    const second = await handler(request());

    expect(first.status).toBe(200);
    await expect(first.json()).resolves.toMatchObject({
      providers: expect.arrayContaining([
        expect.objectContaining({
          providerId: "chatgpt-images",
          connected: true,
        }),
      ]),
    });
    expect(second.status).toBe(429);
  });

  it("rejects cross-origin refreshes before consulting the limiter", async () => {
    const allow = vi.fn(() => true);
    const handler = createRefreshPostHandler(
      () =>
        createCatalogForRequest(
          new Request("https://studio.example.test/api/providers/catalog"),
          { OPENAI_API_KEY: undefined, GEMINI_API_KEY: undefined },
        ),
      { allow },
    );
    const response = await handler(
      new Request("https://studio.example.test/api/providers/refresh", {
        method: "POST",
        headers: { origin: "https://attacker.example" },
      }),
    );

    expect(response.status).toBe(403);
    expect(allow).not.toHaveBeenCalled();
  });
});
