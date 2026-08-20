import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { PromptComposition } from "../../../../packages/prompt-composer/src";
import {
  ChatGptImagesAdapter,
  NanoBananaProAdapter,
  type ImageProviderAdapter,
  type ImageProviderId,
  type ProviderTransport,
} from "../../../../packages/provider-adapters/src";
import {
  createServerProviderTransport,
  ProviderCredentialMissingError,
  ProviderRequestError,
  sha256Hex,
} from "@/infrastructure/providers/approved/server-provider-runtime";

const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;
const MAX_REFERENCE_TOTAL_BYTES = 40 * 1024 * 1024;
const MAX_REFERENCE_BASE64_LENGTH = Math.ceil(MAX_REFERENCE_BYTES / 3) * 4;
const BASE64_PATTERN =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

const dnaAddressSchema = z.discriminatedUnion("scope", [
  z
    .object({
      scope: z.literal("document"),
      path: z.string().startsWith("/").max(1_024),
    })
    .strict(),
  z
    .object({
      scope: z.literal("human"),
      id: z.string().min(1).max(256),
      path: z.string().startsWith("/").max(1_024),
    })
    .strict(),
  z
    .object({
      scope: z.literal("creature"),
      id: z.string().min(1).max(256),
      path: z.string().startsWith("/").max(1_024),
    })
    .strict(),
  z
    .object({
      scope: z.literal("vehicle"),
      id: z.string().min(1).max(256),
      path: z.string().startsWith("/").max(1_024),
    })
    .strict(),
]);

const promptCompositionSchema = z
  .object({
    kind: z.literal("CLEAN_RENDER_PROMPT"),
    dnaId: z.string().min(1).max(256),
    mode: z.enum(["concise", "detailed"]),
    cleanRenderPrompt: z
      .string()
      .min(1)
      .max(24_000)
      .refine((value) => value.trim().length > 0),
    concisePrompt: z.string().max(24_000),
    detailedPrompt: z.string().max(48_000),
    structuredText: z.string().max(64_000),
    sections: z
      .array(
        z
          .object({
            id: z.enum([
              "goal",
              "humans",
              "creatures",
              "vehicles",
              "environment",
              "camera-composition",
              "lighting-color-mood",
              "visual-direction",
              "critical-constraints",
              "finish",
            ]),
            title: z.string().max(256),
            text: z.string().max(24_000),
          })
          .strict(),
      )
      .max(20),
    preservedLocks: z.array(dnaAddressSchema).max(512),
    acceptedReframingIds: z.array(z.string().min(1).max(256)).max(512),
  })
  .strict();

const referenceInputSchema = z
  .object({
    id: z.string().min(1).max(256),
    mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
    bytesBase64: z
      .string()
      .min(4)
      .max(MAX_REFERENCE_BASE64_LENGTH)
      .regex(BASE64_PATTERN),
  })
  .strict();

const generationRequestSchema = z
  .object({
    providerId: z.enum(["chatgpt-images", "nano-banana-pro"]),
    activeComposition: promptCompositionSchema,
    reviewedPrompt: z.string().min(1).max(24_000),
    promptSha256: z.string().regex(/^[0-9a-f]{64}$/),
    presetSize: z.enum(["square", "portrait", "story", "landscape"]),
    outputCount: z.number().int().min(1).max(4).default(1),
    references: z.array(referenceInputSchema).max(14).default([]),
    confirmed: z.literal(true),
  })
  .strict();

export interface GenerationRouteDependencies {
  resolveTransport?: (
    providerId: ImageProviderId,
  ) => ProviderTransport | null | Promise<ProviderTransport | null>;
  createRunId?: () => string;
}

export function createGenerationPostHandler(
  dependencies: GenerationRouteDependencies = {},
) {
  const resolveTransport =
    dependencies.resolveTransport ??
    ((providerId: ImageProviderId) =>
      createServerProviderTransport(providerId));
  const createRunId = dependencies.createRunId ?? randomUUID;

  return async function generationPost(request: Request): Promise<Response> {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      return NextResponse.json(
        { error: "Cross-origin generation request rejected" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    try {
      const input = generationRequestSchema.parse(await request.json());
      const cleanPrompt = input.activeComposition.cleanRenderPrompt;
      if (input.reviewedPrompt !== cleanPrompt) {
        return exactPromptConflict(
          "The reviewed prompt is not the active CLEAN_RENDER_PROMPT.",
        );
      }
      if (sha256Hex(cleanPrompt) !== input.promptSha256) {
        return exactPromptConflict(
          "The active CLEAN_RENDER_PROMPT no longer matches its checksum.",
        );
      }

      const references = input.references.map((reference) => ({
        id: reference.id,
        mimeType: reference.mimeType,
        bytes: new Uint8Array(Buffer.from(reference.bytesBase64, "base64")),
      }));
      if (
        references.some(
          (reference) =>
            reference.bytes.byteLength === 0 ||
            reference.bytes.byteLength > MAX_REFERENCE_BYTES,
        ) ||
        references.reduce(
          (total, reference) => total + reference.bytes.byteLength,
          0,
        ) > MAX_REFERENCE_TOTAL_BYTES
      ) {
        return NextResponse.json(
          { error: "Reference image payload is empty or too large" },
          { status: 413, headers: { "Cache-Control": "no-store" } },
        );
      }

      const adapter = adapterFor(input.providerId);
      const prepared = adapter.prepare({
        composition: input.activeComposition as PromptComposition,
        presetSize: input.presetSize,
        outputCount: input.outputCount,
        references,
      });
      if (prepared.cleanRenderPrompt !== cleanPrompt) {
        return exactPromptConflict(
          "The provider request differs from the active CLEAN_RENDER_PROMPT.",
        );
      }

      const transport = await resolveTransport(input.providerId);
      if (!transport) {
        throw new ProviderCredentialMissingError(input.providerId);
      }
      const outputs = await adapter.submit(
        prepared,
        transport,
        request.signal,
      );

      return NextResponse.json(
        {
          runId: createRunId(),
          providerId: prepared.providerId,
          modelId: prepared.modelId,
          promptSha256: input.promptSha256,
          providerRequestSha256: sha256Hex(
            JSON.stringify({
              providerId: prepared.providerId,
              modelId: prepared.modelId,
              promptSha256: input.promptSha256,
              presetSize: prepared.presetSize,
              outputCount: prepared.outputCount,
              referenceIds: prepared.referenceIds,
            }),
          ),
          outputs: outputs.map((output) => ({
            mimeType: output.mimeType,
            bytesBase64: Buffer.from(output.bytes).toString("base64"),
            providerSha256: sha256Hex(output.bytes),
          })),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          {
            error:
              "Generation request must contain one complete active CLEAN_RENDER_PROMPT composition.",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
      if (error instanceof ProviderCredentialMissingError) {
        return NextResponse.json(
          {
            error: error.message,
            code: "provider-not-connected",
            promptOnly: true,
          },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      }
      if (error instanceof ProviderRequestError) {
        const status =
          error.status === 401 || error.status === 403
            ? 401
            : error.status === 429
              ? 429
              : 502;
        return NextResponse.json(
          { error: error.message, code: "provider-request-failed" },
          { status, headers: { "Cache-Control": "no-store" } },
        );
      }
      if (error instanceof DOMException && error.name === "AbortError") {
        return NextResponse.json(
          { error: "Generation cancelled" },
          { status: 499, headers: { "Cache-Control": "no-store" } },
        );
      }
      if (error instanceof DOMException && error.name === "TimeoutError") {
        return NextResponse.json(
          { error: "Provider request timed out" },
          { status: 504, headers: { "Cache-Control": "no-store" } },
        );
      }
      const message =
        error instanceof Error ? error.message : "Hosted generation failed";
      return NextResponse.json(
        { error: message },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }
  };
}

export const POST = createGenerationPostHandler();

function adapterFor(providerId: ImageProviderId): ImageProviderAdapter {
  if (providerId === "chatgpt-images") {
    return new ChatGptImagesAdapter();
  }
  return new NanoBananaProAdapter();
}

function exactPromptConflict(message: string): Response {
  return NextResponse.json(
    { error: message, code: "exact-prompt-mismatch" },
    { status: 409, headers: { "Cache-Control": "no-store" } },
  );
}
