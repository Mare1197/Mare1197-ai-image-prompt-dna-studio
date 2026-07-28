import { NextResponse } from "next/server";
import type { ProviderEndpoint, ProviderEndpointId } from "@/domain/generations/types";
import { ProviderCatalog } from "@/infrastructure/providers/catalog/provider-catalog";
import { HuggingFaceInferenceAdapter } from "@/infrastructure/providers/huggingface-inference/adapter";
import { HuggingFaceSpaceAdapter } from "@/infrastructure/providers/huggingface-spaces/adapter";
import type { HostedGenerationProvider } from "@/application/ports/hosted-generation-provider";

const catalogPool = new Map<
  string,
  { catalog: ProviderCatalog; lastUsedAt: number }
>();
const MAX_CATALOGS = 64;

export function createCatalogGetHandler(catalog: ProviderCatalog) {
  return async function catalogGet(request: Request): Promise<Response> {
    const snapshot = await catalog.snapshot(request.signal);
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "private, max-age=0, must-revalidate" },
    });
  };
}

export async function GET(request: Request): Promise<Response> {
  const catalog = await createCatalogForRequest(request);
  return createCatalogGetHandler(catalog)(request);
}

export async function createCatalogForRequest(request: Request): Promise<ProviderCatalog> {
  void request;
  const configurationKey = JSON.stringify([
    process.env.HF_PUBLIC_SPACE_ID ?? "",
    process.env.HF_PUBLIC_SPACE_API_NAME ?? "",
  ]);
  const cacheKey = configurationKey;
  const cached = catalogPool.get(cacheKey);
  if (cached) {
    cached.lastUsedAt = Date.now();
    return cached.catalog;
  }

  const providers: HostedGenerationProvider[] = [
    new HuggingFaceSpaceAdapter({
      spaceId: process.env.HF_PUBLIC_SPACE_ID,
      apiName: process.env.HF_PUBLIC_SPACE_API_NAME,
    }),
  ];
  const placeholder: ProviderEndpoint = {
    id: "hf-inference:catalog" as ProviderEndpointId,
    providerId: "huggingface-inference" as ProviderEndpoint["providerId"],
    providerName: "auto",
    modelId: "catalog-discovery",
    label: "Hugging Face Inference Providers",
    quotaClass: "monthly-credit",
    capability: "text-to-image",
    health: "unknown",
    sourceUrl: "https://huggingface.co/models?pipeline_tag=text-to-image",
    enabled: false,
    disabledReason: "Catalog discovery placeholder",
    verifiedAt: new Date().toISOString(),
  };
  providers.unshift(new HuggingFaceInferenceAdapter({ endpoint: placeholder }));
  const catalog = new ProviderCatalog({ providers });
  catalogPool.set(cacheKey, { catalog, lastUsedAt: Date.now() });
  evictCatalogs();
  return catalog;
}

function evictCatalogs(): void {
  if (catalogPool.size <= MAX_CATALOGS) return;
  const oldest = [...catalogPool.entries()].sort(
    ([, left], [, right]) => left.lastUsedAt - right.lastUsedAt,
  );
  for (const [key] of oldest.slice(0, catalogPool.size - MAX_CATALOGS)) {
    catalogPool.delete(key);
  }
}
