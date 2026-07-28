import type { HostedGenerationProvider } from "@/application/ports/hosted-generation-provider";
import type {
  ProviderEndpoint,
  ProviderEndpointId,
  ProviderId,
} from "@/domain/generations/types";
import {
  ProviderCatalog,
  type CatalogClock,
} from "@/infrastructure/providers/catalog/provider-catalog";
import { createCatalogGetHandler } from "./route";
import { createCatalogForRequest } from "./route";
import { createRefreshPostHandler } from "../refresh/route";
import {
  createProviderCookie,
  sealProviderSession,
} from "@/infrastructure/auth/encrypted-session";

function endpoint(
  id: string,
  quotaClass: ProviderEndpoint["quotaClass"],
): ProviderEndpoint {
  return {
    id: id as ProviderEndpointId,
    providerId: "provider" as ProviderId,
    providerName: "provider",
    modelId: `model/${id}`,
    label: id,
    quotaClass,
    capability: "text-to-image",
    health: "live",
    sourceUrl: `https://huggingface.co/model/${id}`,
    enabled: true,
    disabledReason: null,
    verifiedAt: "2026-07-22T10:00:00.000Z",
  };
}

function provider(discover: () => Promise<ProviderEndpoint[]>): HostedGenerationProvider {
  return {
    providerId: "provider" as ProviderId,
    discover: async () => discover(),
    inspect: async (value) => ({
      endpointId: value.id,
      available: value.health === "live",
      inspectedAt: value.verifiedAt,
      message: value.disabledReason ?? null,
    }),
    prepare: async () => {
      throw new Error("not used by catalog");
    },
    submit: async () => {
      throw new Error("not used by catalog");
    },
    normalizeError: () => ({ code: "unknown", message: "unused", retryable: false }),
  };
}

describe("provider catalog route", () => {
  it("reuses the anonymous catalog across requests so the six-hour cache survives", async () => {
    vi.stubEnv("HF_PUBLIC_SPACE_ID", "");
    vi.stubEnv("HF_PUBLIC_SPACE_API_NAME", "");
    const request = new Request("https://studio.example.test/api/providers/catalog");

    const first = await createCatalogForRequest(request);
    const second = await createCatalogForRequest(request);

    expect(second).toBe(first);
    vi.unstubAllEnvs();
  });

  it("never pools token-bearing provider instances by OAuth identity", async () => {
    const key = Uint8Array.from({ length: 32 }, (_, index) => index + 1);
    vi.stubEnv("HF_SESSION_ENCRYPTION_KEY", Buffer.from(key).toString("base64url"));
    const cookieFor = async (accessToken: string) =>
      createProviderCookie(
        await sealProviderSession(
          {
            accessToken,
            tokenType: "Bearer",
            scope: "openid profile inference-api",
          },
          key,
        ),
      ).split(";")[0];
    const first = await createCatalogForRequest(
      new Request("https://studio.example.test/api/providers/catalog", {
        headers: { cookie: await cookieFor("hf_pool_secret_one") },
      }),
    );
    const second = await createCatalogForRequest(
      new Request("https://studio.example.test/api/providers/catalog", {
        headers: { cookie: await cookieFor("hf_pool_secret_two") },
      }),
    );

    expect(second).toBe(first);
    expect(JSON.stringify(first)).not.toContain("hf_pool_secret");
    vi.unstubAllEnvs();
  });

  it("rate-limits repeated explicit refreshes", async () => {
    const catalog = new ProviderCatalog({
      providers: [provider(async () => [endpoint("monthly", "monthly-credit")])],
      clock: { now: () => new Date("2026-07-22T10:00:00.000Z") },
    });
    const handler = createRefreshPostHandler(catalog, {
      allow: (() => {
        let calls = 0;
        return () => ++calls === 1;
      })(),
    });
    const request = () =>
      new Request("https://studio.example.test/api/providers/refresh", {
        method: "POST",
        headers: { origin: "https://studio.example.test" },
      });

    expect((await handler(request())).status).toBe(200);
    expect((await handler(request())).status).toBe(429);
  });

  it("returns a timestamped six-hour snapshot with runtime labels", async () => {
    const clock: CatalogClock = {
      now: () => new Date("2026-07-22T10:00:00.000Z"),
    };
    const catalog = new ProviderCatalog({
      providers: [provider(async () => [endpoint("monthly", "monthly-credit")])],
      clock,
    });
    const response = await createCatalogGetHandler(catalog)(
      new Request("https://studio.example.test/api/providers/catalog"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      generatedAt: "2026-07-22T10:00:00.000Z",
      expiresAt: "2026-07-22T16:00:00.000Z",
      cacheTtlSeconds: 21600,
      endpoints: [
        expect.objectContaining({
          quotaClass: "monthly-credit",
          capability: "text-to-image",
          health: "live",
          sourceUrl: expect.stringContaining("huggingface.co"),
          enabled: true,
          verifiedAt: "2026-07-22T10:00:00.000Z",
        }),
      ],
    });
  });

  it("caches discovery for six hours", async () => {
    let discoveries = 0;
    let current = new Date("2026-07-22T10:00:00.000Z");
    const catalog = new ProviderCatalog({
      providers: [
        provider(async () => {
          discoveries += 1;
          return [endpoint("monthly", "monthly-credit")];
        }),
      ],
      clock: { now: () => current },
    });

    await catalog.snapshot(new AbortController().signal);
    current = new Date("2026-07-22T15:59:59.000Z");
    await catalog.snapshot(new AbortController().signal);
    expect(discoveries).toBe(1);

    current = new Date("2026-07-22T16:00:01.000Z");
    await catalog.snapshot(new AbortController().signal);
    expect(discoveries).toBe(2);
  });

  it.each([
    "limited-free-without-billing",
    "promotional-credit",
    "paid",
    "unknown",
  ] as const)("disables %s access by default", async (quotaClass) => {
    const catalog = new ProviderCatalog({
      providers: [provider(async () => [endpoint(quotaClass, quotaClass)])],
      clock: { now: () => new Date("2026-07-22T10:00:00.000Z") },
    });

    const snapshot = await catalog.snapshot(new AbortController().signal);
    expect(snapshot.endpoints[0]).toMatchObject({
      quotaClass,
      enabled: false,
      disabledReason: expect.stringMatching(/access class/i),
    });
  });

  it.each([
    "monthly-credit",
    "anonymous-daily-quota",
    "account-daily-quota",
  ] as const)("keeps %s eligible by default", async (quotaClass) => {
    const catalog = new ProviderCatalog({
      providers: [provider(async () => [endpoint(quotaClass, quotaClass)])],
      clock: { now: () => new Date("2026-07-22T10:00:00.000Z") },
    });

    const snapshot = await catalog.snapshot(new AbortController().signal);
    expect(snapshot.endpoints[0]).toMatchObject({ quotaClass, enabled: true });
  });
});
