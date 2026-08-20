import type { NamedPresetSize } from "../../shared-types/src";
import type {
  ImageProviderAdapter,
  PreparedProviderRequest,
  ProviderCatalog,
  ProviderPrepareInput,
  ProviderTransport,
} from "./types";

const OPENAI_SIZE: Record<NamedPresetSize, string> = {
  square: "1024x1024",
  portrait: "1024x1536",
  story: "1024x1536",
  landscape: "1536x1024",
};

const GEMINI_RATIO: Record<NamedPresetSize, string> = {
  square: "1:1",
  portrait: "4:5",
  story: "9:16",
  landscape: "16:9",
};

export class ChatGptImagesAdapter implements ImageProviderAdapter {
  readonly id = "chatgpt-images" as const;
  readonly modelId = "gpt-image-2";

  prepare(input: ProviderPrepareInput): PreparedProviderRequest {
    assertClean(input);
    return {
      providerId: this.id,
      modelId: this.modelId,
      cleanRenderPrompt: input.composition.cleanRenderPrompt,
      presetSize: input.presetSize,
      outputCount: input.outputCount,
      referenceIds: input.references.map((reference) => reference.id),
      payload: {
        endpoint: "/v1/images/generations",
        model: this.modelId,
        prompt: input.composition.cleanRenderPrompt,
        size: OPENAI_SIZE[input.presetSize],
        n: input.outputCount,
        references: input.references.map((reference) => ({
          id: reference.id,
          mimeType: reference.mimeType,
          bytes: reference.bytes,
        })),
      },
    };
  }

  submit(
    prepared: PreparedProviderRequest,
    transport: ProviderTransport,
    signal: AbortSignal,
  ) {
    assertPrepared(prepared, this.id, this.modelId);
    return transport.send(prepared, signal);
  }
}

export class NanoBananaProAdapter implements ImageProviderAdapter {
  readonly id = "nano-banana-pro" as const;
  readonly modelId = "gemini-3-pro-image";

  prepare(input: ProviderPrepareInput): PreparedProviderRequest {
    assertClean(input);
    return {
      providerId: this.id,
      modelId: this.modelId,
      cleanRenderPrompt: input.composition.cleanRenderPrompt,
      presetSize: input.presetSize,
      outputCount: input.outputCount,
      referenceIds: input.references.map((reference) => reference.id),
      payload: {
        endpoint: `/v1beta/models/${this.modelId}:generateContent`,
        model: this.modelId,
        contents: [
          {
            role: "user",
            parts: [
              { text: input.composition.cleanRenderPrompt },
              ...input.references.map((reference) => ({
                inlineData: {
                  mimeType: reference.mimeType,
                  data: reference.bytes,
                },
              })),
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: { aspectRatio: GEMINI_RATIO[input.presetSize] },
          candidateCount: input.outputCount,
        },
      },
    };
  }

  submit(
    prepared: PreparedProviderRequest,
    transport: ProviderTransport,
    signal: AbortSignal,
  ) {
    assertPrepared(prepared, this.id, this.modelId);
    return transport.send(prepared, signal);
  }
}

export function createProviderCatalog(
  connections: Partial<Record<"chatgpt-images" | "nano-banana-pro", boolean>>,
): ProviderCatalog {
  const providers = [
    {
      providerId: "chatgpt-images" as const,
      connected: connections["chatgpt-images"] ?? false,
      label: "ChatGPT Images",
    },
    {
      providerId: "nano-banana-pro" as const,
      connected: connections["nano-banana-pro"] ?? false,
      label: "Nano Banana Pro",
    },
  ].map((provider) => ({
    ...provider,
    disabledReason: provider.connected
      ? null
      : "Connect provider credentials to generate; prompt-only mode remains available.",
  }));
  return {
    promptOnly: providers.every((provider) => !provider.connected),
    providers,
  };
}

function assertClean(input: ProviderPrepareInput): void {
  if (input.composition.kind !== "CLEAN_RENDER_PROMPT") {
    throw new Error("Only CLEAN_RENDER_PROMPT can be prepared");
  }
  if (!input.composition.cleanRenderPrompt.trim()) {
    throw new Error("Clean render prompt is empty");
  }
  if (!Number.isInteger(input.outputCount) || input.outputCount < 1 || input.outputCount > 16) {
    throw new Error("Output count must be between 1 and 16");
  }
}

function assertPrepared(
  request: PreparedProviderRequest,
  providerId: PreparedProviderRequest["providerId"],
  modelId: string,
): void {
  if (request.providerId !== providerId || request.modelId !== modelId) {
    throw new Error("Prepared provider identity mismatch");
  }
  const payloadPrompt = findPayloadPrompt(request);
  if (payloadPrompt !== request.cleanRenderPrompt) {
    throw new Error("Provider payload prompt differs from active CLEAN_RENDER_PROMPT");
  }
}

function findPayloadPrompt(request: PreparedProviderRequest): unknown {
  if (request.providerId === "chatgpt-images") return request.payload.prompt;
  const contents = request.payload.contents;
  if (!Array.isArray(contents)) return undefined;
  const first = contents[0] as { parts?: unknown } | undefined;
  if (!Array.isArray(first?.parts)) return undefined;
  const part = first.parts.find(
    (candidate) =>
      candidate &&
      typeof candidate === "object" &&
      "text" in candidate,
  ) as { text?: unknown } | undefined;
  return part?.text;
}

