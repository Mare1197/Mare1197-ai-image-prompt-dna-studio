import type {
  ActorRef,
  AssetEdge,
  AssetHead,
  AssetId,
  AssetVersion,
  AssetVersionId,
  CommandId,
  ContentRef,
  IsoDateTime,
} from "@/domain/assets/types";
import type {
  GenerationRun,
  GenerationRunId,
  ProviderEndpoint,
  ReferenceRole,
} from "@/domain/generations/types";
import type { FinalPromptSnapshot } from "@/domain/prompts/final-prompt";
import type { PromptComposition } from "@studio/prompt-composer";
import type { PromptDNA } from "@studio/prompt-dna";
import type { JsonValue } from "@studio/shared-types";
import { DexieAssetRepository } from "@/infrastructure/local/dexie-asset-repository";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";
import {
  announceWorkspaceChange,
  withWorkspaceWriteLock,
} from "@/infrastructure/local/cross-tab-lock";
import type {
  PresetSize,
  SelectedReference,
  StudioContext,
} from "./studio-store";

const actor: ActorRef = { type: "user", id: "local-user" };
const DRAFT_KEY = "studio:draft";

export interface StudioDraft {
  prompt: string;
  context: StudioContext;
  preset: PresetSize;
  selectedEndpointId: string | null;
  references: SelectedReference[];
}

export interface ProviderGenerationResponse {
  runId: string;
  providerRequestSha256: string;
  outputs: Array<{
    mimeType: string;
    width: number;
    height: number;
    bytesBase64: string;
    providerSha256: string | null;
  }>;
}

export interface RecentLocalImage {
  assetId: string;
  title: string;
  createdAt: string;
  exactPrompt: string;
  mimeType: string;
  width: number;
  height: number;
  objectKey: string;
}

export async function saveStudioDraft(draft: StudioDraft): Promise<void> {
  const { database } = getLocalRuntime();
  await database.workspaceRecords.put({
    key: DRAFT_KEY,
    value: draft,
    updatedAt: new Date().toISOString(),
  });
}

export async function loadStudioDraft(): Promise<StudioDraft | null> {
  const { database } = getLocalRuntime();
  const record = await database.workspaceRecords.get(DRAFT_KEY);
  if (!record || !isStudioDraft(record.value)) return null;
  return record.value;
}

export async function persistGenerationResult(input: {
  activeComposition: PromptComposition;
  activeDna?: PromptDNA;
  sourcePrompt: string;
  finalPrompt: FinalPromptSnapshot;
  preset: PresetSize;
  endpoint: ProviderEndpoint;
  references: readonly SelectedReference[];
  response: ProviderGenerationResponse;
}): Promise<RecentLocalImage[]> {
  const { database, objectStore } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);

  return withWorkspaceWriteLock(async () => {
    const now = new Date().toISOString() as IsoDateTime;
    const promptAssetId = id<AssetId>("prompt");
    const promptVersionId = id<AssetVersionId>("prompt-version");
    const commandId = id<CommandId>("command");

    const promptHead: AssetHead<"prompt"> = {
      id: promptAssetId,
      kind: "prompt",
      currentVersionId: promptVersionId,
      projectIds: [],
      title: titleFromPrompt(input.sourcePrompt),
      tags: [],
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    const promptVersion: AssetVersion<"prompt"> = {
      id: promptVersionId,
      assetId: promptAssetId,
      kind: "prompt",
      revision: 1,
      payload: {
        orderedBlockVersionIds: [],
        exactComposedText: input.finalPrompt.providerBoundText,
        negativeText: null,
        language: "en",
        compositionMetadata: {
          sourceText: input.sourcePrompt,
          presetSize: input.preset,
          exactPromptSha256: input.finalPrompt.sha256,
          promptDnaId: input.activeComposition.dnaId,
          promptMode: input.activeComposition.mode,
          referenceVersionIds: input.references.map(
            (reference) => reference.versionId,
          ),
          ...(input.activeDna
            ? {
                promptDna: input.activeDna as unknown as JsonValue,
              }
            : {}),
        },
      },
      contentRefs: [],
      parentVersionIds: [],
      changeReason: "Generated from Studio",
      actor,
      createdAt: now,
    };
    await repository.commitAssetMutation({
      head: promptHead,
      version: promptVersion,
      edges: [],
      events: [
        eventFor(promptAssetId, promptVersionId, commandId, now, "prompt.created"),
      ],
    });

    const recentImages: RecentLocalImage[] = [];
    const imageAssetIds: AssetId[] = [];
    const validReferences = (
      await Promise.all(
        input.references.map(async (reference) => {
          const version = await database.assetVersions.get(
            reference.versionId as AssetVersionId,
          );
          return version?.kind === "reference"
            ? {
                assetId: version.assetId,
                versionId: version.id,
                role: reference.role,
              }
            : null;
        }),
      )
    ).filter(
      (
        reference,
      ): reference is {
        assetId: AssetId;
        versionId: AssetVersionId;
        role: ReferenceRole;
      } => reference !== null,
    );

    for (const [index, output] of input.response.outputs.entries()) {
      const bytes = base64ToBytes(output.bytesBase64);
      const stored = await objectStore.put({
        bytes,
        extension: extensionForMimeType(output.mimeType),
        mimeType: output.mimeType,
      });
      const imageAssetId = id<AssetId>("image");
      const imageVersionId = id<AssetVersionId>("image-version");
      const imageCommandId = id<CommandId>("command");
      const contentRef: ContentRef = { ...stored };
      const imageTitle = `${titleFromPrompt(input.sourcePrompt)} ${index + 1}`;

      await repository.commitAssetMutation({
        head: {
          id: imageAssetId,
          kind: "image",
          currentVersionId: imageVersionId,
          projectIds: [],
          title: imageTitle,
          tags: [],
          createdAt: now,
          updatedAt: now,
          archivedAt: null,
        },
        version: {
          id: imageVersionId,
          assetId: imageAssetId,
          kind: "image",
          revision: 1,
          payload: {
            width: output.width,
            height: output.height,
            mimeType: output.mimeType,
            contentSha256: stored.sha256,
            thumbnailRef: null,
            generationRunId: input.response.runId,
            sourceMetadata: {
              providerId: input.endpoint.providerId,
              endpointId: input.endpoint.id,
              modelId: input.endpoint.modelId,
              exactPrompt: input.finalPrompt.providerBoundText,
              exactPromptSha256: input.finalPrompt.sha256,
              promptDnaId: input.activeComposition.dnaId,
              providerSha256: output.providerSha256,
              presetSize: input.preset,
              referenceVersionIds: validReferences.map(
                (reference) => reference.versionId,
              ),
              ...(input.activeDna
                ? {
                    promptDna: input.activeDna as unknown as JsonValue,
                  }
                : {}),
            },
            visualAnalysisStatus: "not-requested",
          },
          contentRefs: [contentRef],
          parentVersionIds: [],
          changeReason: "Hosted generation completed",
          actor,
          createdAt: now,
        },
        edges: [
          edgeFromImageToPrompt(
            imageAssetId,
            imageVersionId,
            promptAssetId,
            promptVersionId,
            now,
          ),
          ...validReferences.map((reference) => ({
            id: crypto.randomUUID(),
            relation: "usesReference" as const,
            fromAssetId: imageAssetId,
            fromVersionId: imageVersionId,
            toAssetId: reference.assetId,
            toVersionId: reference.versionId,
            metadata: { role: reference.role },
            createdAt: now,
          })),
        ],
        events: [
          eventFor(
            imageAssetId,
            imageVersionId,
            imageCommandId,
            now,
            "image.generated",
          ),
        ],
      });
      imageAssetIds.push(imageAssetId);
      recentImages.push({
        assetId: imageAssetId,
        title: imageTitle,
        createdAt: now,
        exactPrompt: input.finalPrompt.providerBoundText,
        mimeType: output.mimeType,
        width: output.width,
        height: output.height,
        objectKey: stored.objectKey,
      });
    }

    const batchAssetId = id<AssetId>("batch");
    const batchVersionId = id<AssetVersionId>("batch-version");
    const batchCommandId = id<CommandId>("command");
    await repository.commitAssetMutation({
      head: {
        id: batchAssetId,
        kind: "batch",
        currentVersionId: batchVersionId,
        projectIds: [],
        title: titleFromPrompt(input.sourcePrompt),
        tags: [],
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      },
      version: {
        id: batchVersionId,
        assetId: batchAssetId,
        kind: "batch",
        revision: 1,
        payload: {
          orderedGenerationRunIds: [input.response.runId],
          selectedAssetIds: [],
          comparisonState: {},
          intent: input.sourcePrompt,
        },
        contentRefs: [],
        parentVersionIds: [],
        changeReason: "Hosted generation batch completed",
        actor,
        createdAt: now,
      },
      edges: imageAssetIds.map((imageAssetId) => ({
        id: crypto.randomUUID(),
        relation: "belongsToBatch",
        fromAssetId: batchAssetId,
        fromVersionId: batchVersionId,
        toAssetId: imageAssetId,
        toVersionId: null,
        metadata: {},
        createdAt: now,
      })),
      events: [
        eventFor(
          batchAssetId,
          batchVersionId,
          batchCommandId,
          now,
          "batch.created",
        ),
      ],
    });

    const generationRun: GenerationRun = {
      id: input.response.runId as GenerationRunId,
      providerEndpointId: input.endpoint.id,
      modelId: input.endpoint.modelId,
      promptAssetVersionId: promptVersionId,
      exactFinalPrompt: input.finalPrompt.providerBoundText,
      exactFinalPromptSha256: input.finalPrompt.sha256,
      normalizedControls: {
        presetSize: input.preset,
        outputCount: input.response.outputs.length,
        references: validReferences.map((reference) => ({
          versionId: reference.versionId,
          role: reference.role,
        })),
        variationStrength: null,
        safetyAcknowledged: true,
      },
      providerRequestSha256: input.response.providerRequestSha256,
      referenceVersionIds: validReferences.map(
        (reference) => reference.versionId,
      ),
      status: "completed",
      quotaClass: input.endpoint.quotaClass,
      remoteJobId: null,
      outputAssetIds: imageAssetIds,
      error: null,
      startedAt: now,
      completedAt: now,
    };
    await database.generationRuns.put(generationRun);
    announceWorkspaceChange("generation-completed");
    return recentImages;
  });
}

export async function listRecentLocalImages(
  limit = 12,
): Promise<RecentLocalImage[]> {
  const { database } = getLocalRuntime();
  const heads = await database.assetHeads
    .where("kind")
    .equals("image")
    .toArray();
  heads.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const recent: RecentLocalImage[] = [];

  for (const head of heads.slice(0, limit)) {
    const version = await database.assetVersions.get(head.currentVersionId);
    if (!version || version.kind !== "image" || !version.contentRefs[0]) continue;
    const sourceMetadata = version.payload.sourceMetadata;
    recent.push({
      assetId: head.id,
      title: head.title,
      createdAt: String(head.createdAt),
      exactPrompt:
        typeof sourceMetadata.exactPrompt === "string"
          ? sourceMetadata.exactPrompt
          : "",
      mimeType: version.payload.mimeType,
      width: version.payload.width,
      height: version.payload.height,
      objectKey: version.contentRefs[0].objectKey,
    });
  }
  return recent;
}

export async function imageObjectUrl(
  image: RecentLocalImage,
): Promise<string | null> {
  const { objectStore } = getLocalRuntime();
  const bytes = await objectStore.get(image.objectKey);
  return bytes ? URL.createObjectURL(new Blob([bytes], { type: image.mimeType })) : null;
}

function eventFor(
  assetId: AssetId,
  versionId: AssetVersionId,
  commandId: CommandId,
  occurredAt: IsoDateTime,
  type: string,
) {
  return {
    id: crypto.randomUUID(),
    assetId,
    type,
    commandId,
    actor,
    occurredAt,
    affectedVersionIds: [versionId],
    confirmationEvidence: null,
    inverseCommand: null,
    metadata: {},
  };
}

function edgeFromImageToPrompt(
  imageAssetId: AssetId,
  imageVersionId: AssetVersionId,
  promptAssetId: AssetId,
  promptVersionId: AssetVersionId,
  createdAt: IsoDateTime,
): AssetEdge {
  return {
    id: crypto.randomUUID(),
    relation: "generatedFrom",
    fromAssetId: imageAssetId,
    fromVersionId: imageVersionId,
    toAssetId: promptAssetId,
    toVersionId: promptVersionId,
    metadata: {},
    createdAt,
  };
}

function id<T extends string>(prefix: string): T {
  return `${prefix}-${crypto.randomUUID()}` as T;
}

function titleFromPrompt(prompt: string): string {
  const title = prompt.trim().replace(/\s+/g, " ").slice(0, 54);
  return title || "Untitled generation";
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function extensionForMimeType(mimeType: string): string {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  return "png";
}

function isStudioDraft(value: unknown): value is StudioDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<StudioDraft>;
  const referencesValid =
    draft.references === undefined ||
    (Array.isArray(draft.references) &&
      draft.references.every(
        (reference) =>
          reference &&
          typeof reference.assetId === "string" &&
          typeof reference.versionId === "string" &&
          typeof reference.title === "string" &&
          typeof reference.role === "string",
      ));
  if (draft.references === undefined) draft.references = [];
  return (
    typeof draft.prompt === "string" &&
    typeof draft.context?.projectIntent === "string" &&
    typeof draft.context.visualDirection === "string" &&
    ["square", "portrait", "story", "landscape"].includes(
      draft.preset ?? "",
    ) &&
    (draft.selectedEndpointId === null ||
      typeof draft.selectedEndpointId === "string") &&
    referencesValid
  );
}
