import type {
  ActorRef,
  AssetHead,
  AssetId,
  AssetPayloadByKind,
  AssetVersion,
  AssetVersionId,
  CommandId,
  ContentRef,
} from "./types";
import type { AssetMutation } from "@/application/ports/asset-repository";

const assetId = "asset" as AssetId;
const versionId = "version" as AssetVersionId;
const actor: ActorRef = { type: "user", id: "local-user" };
const localContent: ContentRef = {
  sha256: "a".repeat(64),
  mimeType: "image/png",
  byteLength: 12,
  objectKey: `/objects/aa/${"a".repeat(64)}.png`,
};

const promptHead: AssetHead<"prompt"> = {
  id: assetId,
  kind: "prompt",
  currentVersionId: versionId,
  projectIds: [],
  title: "Prompt",
  tags: [],
  createdAt: "2026-07-22T00:00:00.000Z",
  updatedAt: "2026-07-22T00:00:00.000Z",
  archivedAt: null,
};

const promptVersion: AssetVersion<"prompt"> = {
  id: versionId,
  assetId,
  kind: "prompt",
  revision: 1,
  payload: {
    orderedBlockVersionIds: [],
    exactComposedText: "Prompt",
    negativeText: null,
    language: "en",
    compositionMetadata: {},
  },
  contentRefs: [],
  parentVersionIds: [],
  changeReason: "created",
  actor,
  createdAt: "2026-07-22T00:00:00.000Z",
};

const referencePayload: AssetPayloadByKind["reference"] = {
  label: "Reference",
  description: "Uploaded reference",
  source: { kind: "local", content: localContent },
  crop: { x: 0, y: 0, width: 1, height: 1 },
  focus: { x: 0.5, y: 0.5 },
  roleConstraints: ["style", "composition"],
  strength: { minimum: 0, default: 0.5, maximum: 1 },
  rights: {
    license: "user-provided",
    attribution: null,
    usageNotes: "Project use",
  },
};

const chatPayload: AssetPayloadByKind["chat"] = {
  messages: [
    {
      id: "message-1",
      role: "user",
      text: "Keep the composition",
      createdAt: "2026-07-22T00:00:00.000Z",
      citedVersionIds: [versionId],
    },
  ],
  proposals: [
    {
      id: "proposal-1",
      commandId: "command-proposal" as CommandId,
      summary: "Preserve composition",
      status: "approved",
    },
  ],
  approvals: [
    {
      proposalId: "proposal-1",
      commandId: "command-proposal" as CommandId,
      approvedBy: actor,
      approvedAt: "2026-07-22T00:01:00.000Z",
    },
  ],
  appliedCommandIds: ["command-proposal" as CommandId],
  revertedCommandIds: [],
};

const validMutation: AssetMutation = {
  head: promptHead,
  version: promptVersion,
  events: [],
  edges: [],
};

// @ts-expect-error a prompt head cannot be paired with an image version
const mismatchedMutation: AssetMutation = {
  head: promptHead,
  version: {
    ...promptVersion,
    kind: "image",
    payload: {
      width: 1,
      height: 1,
      mimeType: "image/png",
      contentSha256: "a".repeat(64),
      thumbnailRef: null,
      generationRunId: null,
      sourceMetadata: {},
      visualAnalysisStatus: "not-requested",
    },
  },
  events: [],
  edges: [],
};

describe("asset type discrimination", () => {
  it("constructs typed reusable and chat payloads", () => {
    expect(referencePayload.source.kind).toBe("local");
    expect(chatPayload.approvals).toHaveLength(1);
    expect(validMutation.head.kind).toBe("prompt");
    expect(mismatchedMutation.head.kind).toBe("prompt");
  });
});
