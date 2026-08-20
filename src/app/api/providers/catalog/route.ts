import { NextResponse } from "next/server";
import type { ProviderCatalog } from "../../../../../packages/provider-adapters/src";
import {
  createServerProviderCatalog,
  type ServerProviderEnvironment,
} from "@/infrastructure/providers/approved/server-provider-runtime";

export function createCatalogGetHandler(catalog: ProviderCatalog) {
  return async function catalogGet(request: Request): Promise<Response> {
    void request;
    return NextResponse.json(catalog, {
      headers: {
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    });
  };
}

export function createCatalogForRequest(
  _request: Request,
  environment?: ServerProviderEnvironment,
): ProviderCatalog {
  return createServerProviderCatalog(environment);
}

export async function GET(request: Request): Promise<Response> {
  return createCatalogGetHandler(createCatalogForRequest(request))(request);
}
