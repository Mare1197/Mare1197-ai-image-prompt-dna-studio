import { Client } from "@gradio/client";
import { z } from "zod";
import type { HostedGenerationProvider } from "@/application/ports/hosted-generation-provider";
import type { IsoDateTime } from "@/domain/assets/types";
import type {
  EndpointInspection,
  GenerationError,
  GenerationIntent,
  GenerationRunId,
  PreparedGeneration,
  PreparedGenerationId,
  ProviderEndpoint,
  ProviderEndpointId,
  ProviderId,
  SubmittedGeneration,
  VerifiedPreparedSubmission,
} from "@/domain/generations/types";
import {
  PRESET_DIMENSIONS,
  ProviderRequestError,
  normalizeProviderError,
  sha256Hex,
  throwIfAborted,
  validateImageBytes,
} from "../errors";

export const HUGGING_FACE_SPACE_PROVIDER_ID = "huggingface-space" as ProviderId;

interface SpaceClient {
  predict(
    apiName: string,
    payload: Record<string, unknown>,
  ): Promise<{ data: unknown }>;
}

export interface HuggingFaceSpaceAdapterOptions {
  spaceId?: string;
  apiName?: string;
  fetch?: typeof fetch;
  connect?: (spaceId: string) => Promise<SpaceClient>;
  now?: () => Date;
}

const spaceIdSchema = z.string().regex(/^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.-]*$/);
const apiNameSchema = z.string().regex(/^[A-Za-z0-9_-]+$/);

export class HuggingFaceSpaceAdapter implements HostedGenerationProvider {
  readonly providerId = HUGGING_FACE_SPACE_PROVIDER_ID;
  private readonly spaceId?: string;
  private readonly apiName?: string;
  private readonly safeFetch: typeof fetch;
  private readonly connect: (spaceId: string) => Promise<SpaceClient>;
  private readonly now: () => Date;
  private activeEndpoint: ProviderEndpoint | null = null;
  private spaceOrigin: string | null = null;

  constructor(options: HuggingFaceSpaceAdapterOptions) {
    this.spaceId = options.spaceId;
    this.apiName = options.apiName;
    this.safeFetch = options.fetch ?? fetch;
    this.connect =
      options.connect ??
      (async (spaceId) => {
        const client = await Client.connect(spaceId);
        return {
          predict: async (apiName, payload) => {
            const result = await client.predict(apiName, payload);
            return { data: result.data };
          },
        };
      });
    this.now = options.now ?? (() => new Date());
  }

  async discover(signal: AbortSignal): Promise<ProviderEndpoint[]> {
    throwIfAborted(signal);
    const configuration = this.configuration();
    if (!configuration.ok) {
      const disabled = this.endpoint(false, configuration.reason, "incompatible");
      this.activeEndpoint = null;
      return [disabled];
    }

    this.spaceOrigin = configuration.origin;
    const openApiUrl = `${configuration.origin}/gradio_api/openapi.json`;
    try {
      const response = await this.safeFetch(openApiUrl, {
        signal,
        headers: { accept: "application/json" },
      });
      if (!response.ok) {
        const disabled = this.endpoint(
          false,
          `Space OpenAPI check failed (${response.status})`,
          response.status >= 500 ? "degraded" : "incompatible",
        );
        this.activeEndpoint = null;
        return [disabled];
      }
      const document = await response.json();
      validateOpenApi(document, configuration.apiName);
      const enabled = this.endpoint(true, null, "live");
      this.activeEndpoint = enabled;
      return [enabled];
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      const reason = error instanceof Error ? error.message : "Space OpenAPI is incompatible";
      const disabled = this.endpoint(false, reason, "incompatible");
      this.activeEndpoint = null;
      return [disabled];
    }
  }

  async inspect(endpoint: ProviderEndpoint, signal: AbortSignal): Promise<EndpointInspection> {
    const current = (await this.discover(signal)).find(
      (candidate) => candidate.id === endpoint.id,
    );
    return {
      endpointId: endpoint.id,
      available: current?.enabled === true && current.health === "live",
      inspectedAt: this.now().toISOString() as IsoDateTime,
      message: current?.disabledReason ?? "Space is no longer discoverable",
    };
  }

  async prepare(input: GenerationIntent): Promise<PreparedGeneration> {
    if (!this.activeEndpoint) {
      throw new ProviderRequestError(
        "Configured Space must pass its live OpenAPI check before preparation",
        undefined,
        "schema",
      );
    }
    const dimensions = PRESET_DIMENSIONS[input.controls.presetSize];
    const payload = {
      prompt: input.finalPrompt.providerBoundText,
      width: dimensions.width,
      height: dimensions.height,
    };
    return {
      id: crypto.randomUUID() as PreparedGenerationId,
      endpoint: this.activeEndpoint,
      exactDisplayedPrompt: input.finalPrompt.providerBoundText,
      exactDisplayedPromptSha256: input.finalPrompt.sha256,
      providerBoundPrompt: input.finalPrompt.providerBoundText,
      normalizedControls: structuredClone(input.controls),
      providerPayloadSha256: await sha256Hex(JSON.stringify(payload)),
      confirmation: { required: true, reasons: ["Uses a public hosted Space quota"] },
      expiresAt: new Date(this.now().getTime() + 10 * 60 * 1000).toISOString() as IsoDateTime,
    };
  }

  async submit(
    prepared: VerifiedPreparedSubmission,
    signal: AbortSignal,
  ): Promise<SubmittedGeneration> {
    throwIfAborted(signal);
    const configuration = this.configuration();
    if (!configuration.ok || !this.activeEndpoint || !this.spaceOrigin) {
      throw new ProviderRequestError("Hosted Space is not runtime-verified", undefined, "schema");
    }
    if (
      prepared.endpoint.providerId !== this.providerId ||
      prepared.endpoint.id !== this.activeEndpoint.id
    ) {
      throw new Error("Prepared Space endpoint identity does not match this adapter");
    }
    const dimensions = PRESET_DIMENSIONS[prepared.normalizedControls.presetSize];
    const client = await this.connect(configuration.spaceId);
    throwIfAborted(signal);
    const prediction = await client.predict(`/${configuration.apiName}`, {
      prompt: prepared.providerBoundPrompt,
      width: dimensions.width,
      height: dimensions.height,
    });
    const outputUrl = extractSpaceOutputUrl(prediction.data, this.spaceOrigin);
    const response = await this.safeFetch(outputUrl, {
      signal,
      headers: { accept: "image/png,image/jpeg,image/webp" },
    });
    if (!response.ok) throw new ProviderRequestError("Space output download failed", response.status);
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > 25 * 1024 * 1024) {
      throw new ProviderRequestError("Space output exceeds the 25 MB limit", undefined, "unsafe-response");
    }
    const mimeType = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const bytes = await readBoundedResponse(response, 25 * 1024 * 1024);
    const actual = validateImageBytes(bytes, mimeType);
    return {
      runId: crypto.randomUUID() as GenerationRunId,
      remoteJobId: null,
      status: "storing",
      outputs: [
        {
          kind: "remote-output",
          source: { kind: "inline-bytes", bytes },
          mimeType,
          byteLength: bytes.byteLength,
          width: actual.width,
          height: actual.height,
          providerSha256: await sha256Hex(bytes),
        },
      ],
    };
  }

  normalizeError(error: unknown): GenerationError {
    return normalizeProviderError(error);
  }

  private configuration():
    | { ok: true; spaceId: string; apiName: string; origin: string }
    | { ok: false; reason: string } {
    const spaceId = spaceIdSchema.safeParse(this.spaceId);
    if (!spaceId.success) {
      return { ok: false, reason: "HF_PUBLIC_SPACE_ID is absent or invalid" };
    }
    const apiName = apiNameSchema.safeParse(this.apiName);
    if (!apiName.success) {
      return { ok: false, reason: "HF_PUBLIC_SPACE_API_NAME is absent or invalid" };
    }
    const [owner, name] = spaceId.data.toLowerCase().split("/");
    return {
      ok: true,
      spaceId: spaceId.data,
      apiName: apiName.data,
      origin: `https://${owner}-${name}.hf.space`,
    };
  }

  private endpoint(
    enabled: boolean,
    disabledReason: string | null,
    health: NonNullable<ProviderEndpoint["health"]>,
  ): ProviderEndpoint {
    const spaceId = this.spaceId ?? "unconfigured";
    return {
      id: `hf-space:${spaceId}:${this.apiName ?? "unconfigured"}` as ProviderEndpointId,
      providerId: this.providerId,
      providerName: "gradio-space",
      modelId: spaceId,
      label: this.spaceId ? `${this.spaceId} hosted Space` : "Hosted Gradio Space",
      quotaClass: "anonymous-daily-quota",
      capability: "text-to-image",
      health,
      sourceUrl: this.spaceId
        ? `https://huggingface.co/spaces/${this.spaceId}`
        : "https://huggingface.co/spaces",
      enabled,
      disabledReason,
      verifiedAt: this.now().toISOString() as IsoDateTime,
    };
  }
}

function validateOpenApi(document: unknown, apiName: string): void {
  if (!document || typeof document !== "object" || !("paths" in document)) {
    throw new ProviderRequestError("Space OpenAPI document is invalid", undefined, "schema");
  }
  const paths = document.paths;
  if (!paths || typeof paths !== "object") {
    throw new ProviderRequestError("Space OpenAPI paths are missing", undefined, "schema");
  }
  const operation = (paths as Record<string, unknown>)[`/call/${apiName}`];
  if (!operation || typeof operation !== "object" || !("post" in operation)) {
    throw new ProviderRequestError(
      `Space OpenAPI does not expose /call/${apiName}`,
      undefined,
      "schema",
    );
  }
  const schema = z
    .object({
      post: z.object({
        requestBody: z.object({
          content: z.object({
            "application/json": z.object({
              schema: z.object({
                type: z.literal("object"),
                required: z.array(z.string()),
                properties: z.record(
                  z.string(),
                  z.object({ type: z.string() }).passthrough(),
                ),
              }),
            }),
          }),
        }),
      }),
    })
    .safeParse(operation);
  if (!schema.success) {
    throw new ProviderRequestError(
      `Space OpenAPI endpoint ${apiName} has an incompatible request schema`,
      undefined,
      "schema",
    );
  }
  const request = schema.data.post.requestBody.content["application/json"].schema;
  const expectedTypes: Record<string, Set<string>> = {
    prompt: new Set(["string"]),
    width: new Set(["integer", "number"]),
    height: new Set(["integer", "number"]),
  };
  for (const [field, types] of Object.entries(expectedTypes)) {
    if (!request.required.includes(field) || !types.has(request.properties[field]?.type)) {
      throw new ProviderRequestError(
        `Space OpenAPI endpoint ${apiName} lacks required ${field} with a compatible type`,
        undefined,
        "schema",
      );
    }
  }
}

async function readBoundedResponse(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array> {
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw oversizedOutput();
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("provider output exceeded safety limit");
        throw oversizedOutput();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function oversizedOutput(): ProviderRequestError {
  return new ProviderRequestError(
    "Space output exceeds the 25 MB safety limit",
    undefined,
    "unsafe-response",
  );
}

function extractSpaceOutputUrl(data: unknown, expectedOrigin: string): string {
  const candidate = findUrl(data);
  if (!candidate) {
    throw new ProviderRequestError("Space response schema has no output URL", undefined, "schema");
  }
  const url = new URL(candidate);
  if (url.protocol !== "https:" || url.origin !== expectedOrigin) {
    throw new ProviderRequestError("Space returned an untrusted output URL", undefined, "unsafe-response");
  }
  return url.toString();
}

function findUrl(value: unknown): string | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findUrl(item);
      if (found) return found;
    }
  } else if (value && typeof value === "object") {
    if ("url" in value && typeof value.url === "string") return value.url;
    if ("path" in value && typeof value.path === "string" && value.path.startsWith("https://")) {
      return value.path;
    }
    for (const item of Object.values(value)) {
      const found = findUrl(item);
      if (found) return found;
    }
  }
  return null;
}
