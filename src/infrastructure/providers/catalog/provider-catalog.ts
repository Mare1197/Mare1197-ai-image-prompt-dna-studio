import type { HostedGenerationProvider } from "@/application/ports/hosted-generation-provider";
import type { ProviderEndpoint } from "@/domain/generations/types";

export const PROVIDER_CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
export const PROVIDER_CATALOG_TTL_SECONDS = PROVIDER_CATALOG_TTL_MS / 1000;

const DEFAULT_ACCESS_CLASSES = new Set<ProviderEndpoint["quotaClass"]>([
  "monthly-credit",
  "anonymous-daily-quota",
  "account-daily-quota",
]);

export interface ProviderCatalogSnapshot {
  generatedAt: string;
  expiresAt: string;
  cacheTtlSeconds: number;
  endpoints: ProviderEndpoint[];
}

export interface CatalogClock {
  now(): Date;
}

export interface ProviderCatalogOptions {
  providers: HostedGenerationProvider[];
  clock?: CatalogClock;
}

export class ProviderCatalog {
  private readonly providers: HostedGenerationProvider[];
  private readonly clock: CatalogClock;
  private cached: ProviderCatalogSnapshot | null = null;

  constructor(options: ProviderCatalogOptions) {
    this.providers = [...options.providers];
    this.clock = options.clock ?? { now: () => new Date() };
  }

  async snapshot(signal: AbortSignal): Promise<ProviderCatalogSnapshot> {
    const now = this.clock.now();
    if (this.cached && Date.parse(this.cached.expiresAt) > now.getTime()) {
      return cloneSnapshot(this.cached);
    }
    return this.refresh(signal);
  }

  async refresh(signal: AbortSignal): Promise<ProviderCatalogSnapshot> {
    if (signal.aborted) throw new DOMException("The operation was aborted", "AbortError");
    const now = this.clock.now();
    const discovered = await Promise.all(
      this.providers.map(async (provider) => {
        try {
          return await provider.discover(signal);
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") throw error;
          return [];
        }
      }),
    );
    const endpoints = discovered.flat().map(applyDefaultPolicy);
    this.cached = {
      generatedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + PROVIDER_CATALOG_TTL_MS).toISOString(),
      cacheTtlSeconds: PROVIDER_CATALOG_TTL_SECONDS,
      endpoints,
    };
    return cloneSnapshot(this.cached);
  }

  async list(signal: AbortSignal, includeDisabled = false): Promise<ProviderEndpoint[]> {
    const snapshot = await this.snapshot(signal);
    return includeDisabled
      ? snapshot.endpoints
      : snapshot.endpoints.filter((endpoint) => endpoint.enabled === true);
  }

  async get(endpointId: string, signal: AbortSignal): Promise<ProviderEndpoint | null> {
    const snapshot = await this.snapshot(signal);
    return snapshot.endpoints.find((endpoint) => endpoint.id === endpointId) ?? null;
  }
}

function applyDefaultPolicy(endpoint: ProviderEndpoint): ProviderEndpoint {
  const accessAllowed = DEFAULT_ACCESS_CLASSES.has(endpoint.quotaClass);
  if (!accessAllowed) {
    return {
      ...endpoint,
      enabled: false,
      disabledReason: `The ${endpoint.quotaClass} access class is disabled by the Phase 1 default policy`,
    };
  }
  if (endpoint.enabled === false || endpoint.health !== "live") {
    return {
      ...endpoint,
      enabled: false,
      disabledReason:
        endpoint.disabledReason ?? `Endpoint health is ${endpoint.health ?? "unknown"}`,
    };
  }
  return { ...endpoint, enabled: true, disabledReason: null };
}

function cloneSnapshot(snapshot: ProviderCatalogSnapshot): ProviderCatalogSnapshot {
  return {
    ...snapshot,
    endpoints: snapshot.endpoints.map((endpoint) => ({ ...endpoint })),
  };
}
