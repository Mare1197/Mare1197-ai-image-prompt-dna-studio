import { NextResponse } from "next/server";
import { z } from "zod";
import {
  verifyPreparedSubmission,
  type HostedGenerationProvider,
} from "@/application/ports/hosted-generation-provider";
import type {
  GenerationIntent,
  ProviderEndpoint,
} from "@/domain/generations/types";
import type { AssetVersionId } from "@/domain/assets/types";
import { readProviderAccessToken } from "@/infrastructure/auth/provider-session-reader";
import {
  createCatalogForRequest,
} from "@/app/api/providers/catalog/route";
import { HuggingFaceInferenceAdapter } from "@/infrastructure/providers/huggingface-inference/adapter";
import { HuggingFaceSpaceAdapter } from "@/infrastructure/providers/huggingface-spaces/adapter";
import { sha256Hex } from "@/infrastructure/providers/errors";

const generationRequestSchema = z.object({
  endpointId: z.string().min(3).max(512),
  sourcePrompt: z.string().trim().min(1).max(20_000),
  providerBoundPrompt: z.string().trim().min(1).max(24_000),
  promptSha256: z.string().regex(/^[0-9a-f]{64}$/),
  preset: z.enum(["square", "portrait", "story", "landscape"]),
  references: z
    .array(
      z.object({
        versionId: z.string().min(3).max(256),
        role: z.enum([
          "style",
          "characterIdentity",
          "productIdentity",
          "pose",
          "composition",
          "cameraAngle",
          "lighting",
          "colorPalette",
          "background",
          "texture",
          "material",
          "selectedDetail",
          "generalInspiration",
        ]),
      }),
    )
    .max(8)
    .default([]),
  confirmed: z.literal(true),
});

export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json(
      { error: "Cross-origin generation request rejected" },
      { status: 403 },
    );
  }

  try {
    const input = generationRequestSchema.parse(await request.json());
    if ((await sha256Hex(input.providerBoundPrompt)) !== input.promptSha256) {
      return NextResponse.json(
        { error: "The reviewed prompt no longer matches its checksum" },
        { status: 409 },
      );
    }
    if (input.references.length > 0) {
      return NextResponse.json(
        {
          error:
            "This hosted text-to-image route does not accept reference images. Your saved references were not uploaded.",
          code: "unsupported-reference-input",
          retryable: false,
        },
        { status: 422 },
      );
    }

    const catalog = await createCatalogForRequest(request);
    const endpoint = await catalog.get(input.endpointId, request.signal);
    if (!endpoint?.enabled || endpoint.health !== "live") {
      return NextResponse.json(
        { error: "The selected hosted model is no longer available" },
        { status: 409 },
      );
    }

    const provider = await providerForEndpoint(endpoint, request);
    const intent: GenerationIntent = {
      promptAssetVersionId:
        `pending-prompt-${crypto.randomUUID()}` as AssetVersionId,
      finalPrompt: {
        sourceText: input.sourcePrompt,
        providerBoundText: input.providerBoundPrompt,
        sha256: input.promptSha256,
        createdAt: new Date().toISOString(),
      },
      controls: {
        presetSize: input.preset,
        outputCount: 1,
        references: [],
        variationStrength: null,
        safetyAcknowledged: true,
      },
    };
    const prepared = await provider.prepare(intent);
    const verified = await verifyPreparedSubmission(prepared, {
      displayedText: input.providerBoundPrompt,
      providerBoundText: input.providerBoundPrompt,
    });
    const submitted = await provider.submit(verified, request.signal);

    return NextResponse.json(
      {
        runId: submitted.runId,
        providerRequestSha256: prepared.providerPayloadSha256,
        outputs: submitted.outputs.map((output) => {
          if (output.source.kind !== "inline-bytes") {
            throw new Error("Hosted adapter did not return validated image bytes");
          }
          return {
            mimeType: output.mimeType,
            width: output.width,
            height: output.height,
            bytesBase64: Buffer.from(output.source.bytes).toString("base64"),
            providerSha256: output.providerSha256,
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Generation request is incomplete or invalid" },
        { status: 400 },
      );
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      return NextResponse.json({ error: "Generation cancelled" }, { status: 499 });
    }
    const message =
      error instanceof Error ? error.message : "Hosted generation failed";
    const status = /credential|authentication/i.test(message) ? 401 : 502;
    return NextResponse.json(
      { error: message },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}

async function providerForEndpoint(
  endpoint: ProviderEndpoint,
  request: Request,
): Promise<HostedGenerationProvider> {
  if (endpoint.providerId === "huggingface-inference") {
    const accessToken = await readProviderAccessToken(request);
    if (!accessToken) {
      throw new Error("A Hugging Face credential is required for generation");
    }
    return new HuggingFaceInferenceAdapter({ endpoint, accessToken });
  }

  if (endpoint.providerId === "huggingface-space") {
    const provider = new HuggingFaceSpaceAdapter({
      spaceId: process.env.HF_PUBLIC_SPACE_ID,
      apiName: process.env.HF_PUBLIC_SPACE_API_NAME,
    });
    const discovered = await provider.discover(request.signal);
    if (!discovered.some((candidate) => candidate.id === endpoint.id && candidate.enabled)) {
      throw new Error("The selected hosted Space is no longer compatible");
    }
    return provider;
  }

  throw new Error("Unsupported hosted provider");
}
