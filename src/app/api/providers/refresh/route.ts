import { NextResponse } from "next/server";
import type { ProviderCatalog } from "../../../../../packages/provider-adapters/src";
import { createCatalogForRequest } from "../catalog/route";

export interface RefreshLimiter {
  allow(request: Request): boolean;
}

export function createRefreshPostHandler(
  resolveCatalog: (request: Request) => ProviderCatalog,
  limiter: RefreshLimiter,
) {
  return async function refreshPost(request: Request): Promise<Response> {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      return NextResponse.json(
        { error: "Cross-origin refresh rejected" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!limiter.allow(request)) {
      return NextResponse.json(
        { error: "Provider catalog refresh is rate-limited" },
        {
          status: 429,
          headers: { "Retry-After": "60", "Cache-Control": "no-store" },
        },
      );
    }
    return NextResponse.json(resolveCatalog(request), {
      headers: { "Cache-Control": "no-store" },
    });
  };
}

const lastRefreshByClient = new Map<string, number>();
const defaultLimiter: RefreshLimiter = {
  allow(request) {
    const key =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const now = Date.now();
    const previous = lastRefreshByClient.get(key) ?? 0;
    if (now - previous < 60_000) return false;
    lastRefreshByClient.set(key, now);
    if (lastRefreshByClient.size > 1_024) lastRefreshByClient.clear();
    return true;
  },
};

export const POST = createRefreshPostHandler(
  (request) => createCatalogForRequest(request),
  defaultLimiter,
);
