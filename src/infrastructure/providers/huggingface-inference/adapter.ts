import { InferenceClient, type InferenceProviderOrPolicy } from "@huggingface/inference";
import { z } from "zod";
import type { HostedGenerationProvider } from "@/application/ports/hosted-generation-provider";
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
import type { IsoDateTime } from "@/domain/assets/types";
import {
  PRESET_DIMENSIONS,
  ProviderRequestError,
  normalizeProviderError,
  sha256Hex,
  throwIfAborted,
  validateImageBytes,
} from "../errors";

export const HUGGING_FACE_INFERENCE_PROVIDER_ID =
  "huggingface-inference" as ProviderId;

interface TextToImageRequest {
  [key: string]: unknown;
  model: string;
  provider: InferenceProviderOrPolicy;
  inputs: string;
  parameters: { width: number; height: number };
}

interface TextToImageClient {
  textToImage(request: TextToImageRequest, options?: { signal?: AbortSignal }): Promise<Blob>;
}

export interface HuggingFaceInferenceAdapterOptions {
  accessToken?: string;
  endpoint: ProviderEndpoint;
  hubFetch?: typeof fetch;
  inferenceClient?: TextToImageClient;
  now?: () => Date;
}

const hubListSchema = z.array(z.object({ id: z.string().min(3) }));
const providerMappingSchema = z.record(
  z.string(),
  z.object({
    providerId: z.string().min(1),
    status: z.enum(["live", "staging"]),
    task: z.string(),
  }),
);
const modelInfoSchema = z.object({
  id: z.string(),
  pipeline_tag: z.string().optional(),
  inferenceProviderMapping: providerMappingSchema.optional(),
});

export class HuggingFaceInferenceAdapter implements HostedGenerationProvider {
  readonly providerId = HUGGING_FACE_INFERENCE_PROVIDER_ID;
  private readonly endpoint: ProviderEndpoint;
  private readonly hubFetch: typeof fetch;
  private readonly inferenceClient?: TextToImageClient;
  private readonly now: () => Date;

  constructor(options: HuggingFaceInferenceAdapterOptions) {
    if (options.endpoint.providerId !== this.providerId) {
      throw new Error("Inference endpoint provider identity is invalid");
    }
    this.endpoint = Object.freeze({ ...options.endpoint });
    this.hubFetch = options.hubFetch ?? fetch;
    this.now = options.now ?? (() => new Date());
    this.inferenceClient = options.inferenceClient ??
      (options.accessToken
        ? new InferenceClient(options.accessToken, { retry_on_error: false })
        : undefined);
  }

  async discover(signal: AbortSignal): Promise<ProviderEndpoint[]> {
    throwIfAborted(signal);
    const listUrl = new URL("https://huggingface.co/api/models");
    listUrl.searchParams.set("inference_provider", "all");
    listUrl.searchParams.set("pipeline_tag", "text-to-image");
    listUrl.searchParams.set("limit", "50");
    const response = await this.hubFetch(listUrl, { signal });
    if (!response.ok) throw new Error(`Hugging Face Hub discovery failed (${response.status})`);
    const models = hubListSchema.parse(await response.json());
    const endpoints: ProviderEndpoint[] = [];

    for (const model of models) {
      throwIfAborted(signal);
      const infoUrl = `https://huggingface.co/api/models/${encodeURIComponent(model.id)}?expand=inferenceProviderMapping`;
      const infoResponse = await this.hubFetch(infoUrl, { signal });
      if (!infoResponse.ok) continue;
      const info = modelInfoSchema.safeParse(await infoResponse.json());
      if (!info.success || info.data.pipeline_tag !== "text-to-image") continue;
      for (const [providerName, mapping] of Object.entries(
        info.data.inferenceProviderMapping ?? {},
      )) {
        if (mapping.status !== "live" || mapping.task !== "text-to-image") continue;
        endpoints.push({
          id: `hf-inference:${providerName}:${info.data.id}` as ProviderEndpointId,
          providerId: this.providerId,
          providerName,
          modelId: info.data.id,
          label: `${info.data.id} via ${providerName}`,
          quotaClass: "monthly-credit",
          capability: "text-to-image",
          health: "live",
          sourceUrl: `https://huggingface.co/${info.data.id}`,
          enabled: true,
          disabledReason: null,
          verifiedAt: this.now().toISOString() as IsoDateTime,
        });
      }
    }
    return endpoints;
  }

  async inspect(endpoint: ProviderEndpoint, signal: AbortSignal): Promise<EndpointInspection> {
    throwIfAborted(signal);
    const infoUrl = `https://huggingface.co/api/models/${encodeURIComponent(endpoint.modelId)}?expand=inferenceProviderMapping`;
    const response = await this.hubFetch(infoUrl, { signal });
    if (!response.ok) {
      return {
        endpointId: endpoint.id,
        available: false,
        inspectedAt: this.now().toISOString() as IsoDateTime,
        message: `Model inspection failed (${response.status})`,
      };
    }
    const info = modelInfoSchema.safeParse(await response.json());
    const mapping = info.success
      ? info.data.inferenceProviderMapping?.[endpoint.providerName ?? ""]
      : undefined;
    const available =
      info.success &&
      info.data.pipeline_tag === "text-to-image" &&
      mapping?.status === "live" &&
      mapping.task === "text-to-image";
    return {
      endpointId: endpoint.id,
      available,
      inspectedAt: this.now().toISOString() as IsoDateTime,
      message: available ? null : "Selected model/provider mapping is unavailable or not live",
    };
  }

  async prepare(input: GenerationIntent): Promise<PreparedGeneration> {
    const dimensions = PRESET_DIMENSIONS[input.controls.presetSize];
    const payload = {
      model: this.endpoint.modelId,
      provider: this.endpoint.providerName ?? "auto",
      inputs: input.finalPrompt.providerBoundText,
      parameters: dimensions,
    };
    return {
      id: crypto.randomUUID() as PreparedGenerationId,
      endpoint: this.endpoint,
      exactDisplayedPrompt: input.finalPrompt.providerBoundText,
      exactDisplayedPromptSha256: input.finalPrompt.sha256,
      providerBoundPrompt: input.finalPrompt.providerBoundText,
      normalizedControls: structuredClone(input.controls),
      providerPayloadSha256: await sha256Hex(JSON.stringify(payload)),
      confirmation: { required: true, reasons: ["Uses Hugging Face account credit"] },
      expiresAt: new Date(this.now().getTime() + 10 * 60 * 1000).toISOString() as IsoDateTime,
    };
  }

  async submit(
    prepared: VerifiedPreparedSubmission,
    signal: AbortSignal,
  ): Promise<SubmittedGeneration> {
    throwIfAborted(signal);
    if (!this.inferenceClient) {
      throw new ProviderRequestError(
        "A server-side Hugging Face credential is required for submission",
        401,
      );
    }
    if (prepared.endpoint.providerId !== this.providerId || prepared.endpoint.id !== this.endpoint.id) {
      throw new Error("Prepared endpoint identity does not match this adapter");
    }
    const dimensions = PRESET_DIMENSIONS[prepared.normalizedControls.presetSize];
    const blob = await this.inferenceClient.textToImage(
      {
        model: prepared.endpoint.modelId,
        provider: (prepared.endpoint.providerName ?? "auto") as InferenceProviderOrPolicy,
        inputs: prepared.providerBoundPrompt,
        parameters: dimensions,
      },
      { signal },
    );
    throwIfAborted(signal);
    const bytes = await blobBytes(blob);
    const mimeType = blob.type.toLowerCase();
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
}

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read provider Blob"));
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
}
