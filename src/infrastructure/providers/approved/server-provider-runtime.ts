import { createHash } from "node:crypto";
import { z } from "zod";
import {
  createProviderCatalog,
  type ImageProviderId,
  type PreparedProviderRequest,
  type ProviderCatalog,
  type ProviderOutput,
  type ProviderTransport,
} from "../../../../packages/provider-adapters/src";

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_IMAGE_BYTES = 50 * 1024 * 1024;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export interface ServerProviderEnvironment {
  readonly OPENAI_API_KEY?: string;
  readonly GEMINI_API_KEY?: string;
}

type FetchImplementation = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface ServerProviderRuntimeOptions {
  environment?: ServerProviderEnvironment;
  fetchImplementation?: FetchImplementation;
  timeoutMs?: number;
}

export class ProviderCredentialMissingError extends Error {
  readonly providerId: ImageProviderId;

  constructor(providerId: ImageProviderId) {
    super(
      `${providerLabel(providerId)} is not connected. Prompt-only mode remains available.`,
    );
    this.name = "ProviderCredentialMissingError";
    this.providerId = providerId;
  }
}

export class ProviderRequestError extends Error {
  readonly providerId: ImageProviderId;
  readonly status: number;

  constructor(providerId: ImageProviderId, status: number, message: string) {
    super(message);
    this.name = "ProviderRequestError";
    this.providerId = providerId;
    this.status = status;
  }
}

export function createServerProviderCatalog(
  environment?: ServerProviderEnvironment,
): ProviderCatalog {
  const source = environment ?? {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  };
  return createProviderCatalog({
    "chatgpt-images": hasCredential(source.OPENAI_API_KEY),
    "nano-banana-pro": hasCredential(source.GEMINI_API_KEY),
  });
}

export function createServerProviderTransport(
  providerId: ImageProviderId,
  options: ServerProviderRuntimeOptions = {},
): ProviderTransport | null {
  const environment = options.environment ?? {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  };
  const fetchImplementation = options.fetchImplementation ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (providerId === "chatgpt-images") {
    const apiKey = environment.OPENAI_API_KEY?.trim();
    return apiKey
      ? new OpenAiImagesTransport(apiKey, fetchImplementation, timeoutMs)
      : null;
  }

  const apiKey = environment.GEMINI_API_KEY?.trim();
  return apiKey
    ? new GeminiImageTransport(apiKey, fetchImplementation, timeoutMs)
    : null;
}

class OpenAiImagesTransport implements ProviderTransport {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImplementation: FetchImplementation,
    private readonly timeoutMs: number,
  ) {}

  async send(
    request: PreparedProviderRequest,
    signal: AbortSignal,
  ): Promise<ProviderOutput[]> {
    if (request.providerId !== "chatgpt-images") {
      throw new Error("OpenAI transport received a different provider request");
    }
    const payload = openAiPreparedPayloadSchema.parse(request.payload);
    assertExactPreparedPrompt(request, payload.prompt);

    const response =
      payload.references.length === 0
        ? await fetchWithTimeout(
            this.fetchImplementation,
            "https://api.openai.com/v1/images/generations",
            {
              method: "POST",
              headers: {
                authorization: `Bearer ${this.apiKey}`,
                "content-type": "application/json",
              },
              body: JSON.stringify({
                model: payload.model,
                prompt: payload.prompt,
                size: payload.size,
                n: payload.n,
                output_format: "png",
              }),
            },
            signal,
            this.timeoutMs,
          )
        : await fetchWithTimeout(
            this.fetchImplementation,
            "https://api.openai.com/v1/images/edits",
            {
              method: "POST",
              headers: { authorization: `Bearer ${this.apiKey}` },
              body: openAiEditForm(payload),
            },
            signal,
            this.timeoutMs,
          );

    await assertProviderResponse(response, "chatgpt-images");
    const parsed = openAiResponseSchema.parse(await response.json());
    const outputs = parsed.data.map((item) => ({
      mimeType: "image/png",
      bytes: decodeProviderImage(item.b64_json),
    }));
    if (outputs.length === 0) {
      throw new ProviderRequestError(
        "chatgpt-images",
        502,
        "ChatGPT Images returned no final image.",
      );
    }
    return outputs;
  }
}

class GeminiImageTransport implements ProviderTransport {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImplementation: FetchImplementation,
    private readonly timeoutMs: number,
  ) {}

  async send(
    request: PreparedProviderRequest,
    signal: AbortSignal,
  ): Promise<ProviderOutput[]> {
    if (request.providerId !== "nano-banana-pro") {
      throw new Error("Gemini transport received a different provider request");
    }
    const payload = geminiPreparedPayloadSchema.parse(request.payload);
    const prompt = payload.contents[0]?.parts.find(
      (part): part is { text: string } => "text" in part,
    )?.text;
    assertExactPreparedPrompt(request, prompt);

    const response = await fetchWithTimeout(
      this.fetchImplementation,
      `https://generativelanguage.googleapis.com${payload.endpoint}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify({
          contents: payload.contents.map((content) => ({
            role: content.role,
            parts: content.parts.map((part) =>
              "text" in part
                ? { text: part.text }
                : {
                    inlineData: {
                      mimeType: part.inlineData.mimeType,
                      data: encodeProviderImage(part.inlineData.data),
                    },
                  },
            ),
          })),
          generationConfig: payload.generationConfig,
        }),
      },
      signal,
      this.timeoutMs,
    );

    await assertProviderResponse(response, "nano-banana-pro");
    const parsed = geminiResponseSchema.parse(await response.json());
    const outputs = parsed.candidates.flatMap((candidate) =>
      candidate.content.parts.flatMap((part) => {
        if (part.thought === true || !part.inlineData) return [];
        return [
          {
            mimeType: allowedImageMimeSchema.parse(part.inlineData.mimeType),
            bytes: decodeProviderImage(part.inlineData.data),
          },
        ];
      }),
    );
    if (outputs.length === 0) {
      throw new ProviderRequestError(
        "nano-banana-pro",
        502,
        "Nano Banana Pro returned no final image.",
      );
    }
    return outputs;
  }
}

const providerReferenceSchema = z
  .object({
    id: z.string().min(1).max(256),
    mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
    bytes: z.instanceof(Uint8Array),
  })
  .strict();

const openAiPreparedPayloadSchema = z
  .object({
    endpoint: z.literal("/v1/images/generations"),
    model: z.literal("gpt-image-2"),
    prompt: z.string().min(1).max(24_000),
    size: z.enum(["1024x1024", "1024x1536", "1536x1024"]),
    n: z.number().int().min(1).max(4),
    references: z.array(providerReferenceSchema).max(14),
  })
  .strict();

const openAiResponseSchema = z
  .object({
    data: z.array(
      z
        .object({
          b64_json: z.string().min(4),
        })
        .passthrough(),
    ),
  })
  .passthrough();

const geminiPartSchema = z.union([
  z.object({ text: z.string().min(1).max(24_000) }).strict(),
  z
    .object({
      inlineData: z
        .object({
          mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
          data: z.instanceof(Uint8Array),
        })
        .strict(),
    })
    .strict(),
]);

const geminiPreparedPayloadSchema = z
  .object({
    endpoint: z.literal(
      "/v1beta/models/gemini-3-pro-image:generateContent",
    ),
    model: z.literal("gemini-3-pro-image"),
    contents: z
      .array(
        z
          .object({
            role: z.literal("user"),
            parts: z.array(geminiPartSchema).min(1).max(15),
          })
          .strict(),
      )
      .length(1),
    generationConfig: z
      .object({
        responseModalities: z.tuple([z.literal("TEXT"), z.literal("IMAGE")]),
        imageConfig: z
          .object({
            aspectRatio: z.enum(["1:1", "4:5", "9:16", "16:9"]),
          })
          .strict(),
        candidateCount: z.number().int().min(1).max(4),
      })
      .strict(),
  })
  .strict();

const allowedImageMimeSchema = z.enum([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const geminiResponseSchema = z
  .object({
    candidates: z.array(
      z
        .object({
          content: z
            .object({
              parts: z.array(
                z
                  .object({
                    thought: z.boolean().optional(),
                    inlineData: z
                      .object({
                        mimeType: allowedImageMimeSchema,
                        data: z.string().min(4),
                      })
                      .optional(),
                  })
                  .passthrough(),
              ),
            })
            .passthrough(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

function openAiEditForm(
  payload: z.infer<typeof openAiPreparedPayloadSchema>,
): FormData {
  const form = new FormData();
  form.set("model", payload.model);
  form.set("prompt", payload.prompt);
  form.set("size", payload.size);
  form.set("n", String(payload.n));
  form.set("output_format", "png");
  for (const reference of payload.references) {
    form.append(
      "image[]",
      new Blob([Buffer.from(reference.bytes)], { type: reference.mimeType }),
      safeFileName(reference.id, reference.mimeType),
    );
  }
  return form;
}

function safeFileName(id: string, mimeType: string): string {
  const stem = id.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 80) || "reference";
  const extension =
    mimeType === "image/jpeg" ? "jpg" : mimeType === "image/webp" ? "webp" : "png";
  return `${stem}.${extension}`;
}

function assertExactPreparedPrompt(
  request: PreparedProviderRequest,
  payloadPrompt: unknown,
): asserts payloadPrompt is string {
  if (
    typeof payloadPrompt !== "string" ||
    payloadPrompt !== request.cleanRenderPrompt
  ) {
    throw new Error(
      "Provider payload prompt differs from active CLEAN_RENDER_PROMPT",
    );
  }
}

async function fetchWithTimeout(
  fetchImplementation: FetchImplementation,
  input: string,
  init: RequestInit,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(signal.reason);
  signal.addEventListener("abort", abortFromCaller, { once: true });
  if (signal.aborted) abortFromCaller();
  const timeout = setTimeout(
    () => controller.abort(new DOMException("Provider request timed out", "TimeoutError")),
    timeoutMs,
  );
  try {
    return await fetchImplementation(input, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abortFromCaller);
  }
}

async function assertProviderResponse(
  response: Response,
  providerId: ImageProviderId,
): Promise<void> {
  if (response.ok) return;
  const message =
    response.status === 401 || response.status === 403
      ? `${providerLabel(providerId)} rejected the configured credential.`
      : response.status === 429
        ? `${providerLabel(providerId)} rate limit was reached.`
        : `${providerLabel(providerId)} request failed with status ${response.status}.`;
  throw new ProviderRequestError(providerId, response.status, message);
}

function decodeProviderImage(value: string): Uint8Array {
  if (
    value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 ||
    !BASE64_PATTERN.test(value)
  ) {
    throw new Error("Provider returned invalid or oversized image data");
  }
  const bytes = Buffer.from(value, "base64");
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Provider returned invalid or oversized image data");
  }
  return new Uint8Array(bytes);
}

function encodeProviderImage(value: Uint8Array): string {
  if (value.byteLength === 0 || value.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Reference image is empty or oversized");
  }
  return Buffer.from(value).toString("base64");
}

function hasCredential(value: string | undefined): boolean {
  return Boolean(value?.trim());
}

function providerLabel(providerId: ImageProviderId): string {
  return providerId === "chatgpt-images"
    ? "ChatGPT Images"
    : "Nano Banana Pro";
}

export function sha256Hex(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}
