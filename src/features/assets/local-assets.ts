import type { AssetMutation } from "@/application/ports/asset-repository";
import type {
  ActorRef,
  AssetEdge,
  AssetEvent,
  AssetHead,
  AssetId,
  AssetKind,
  AssetVersion,
  AssetVersionId,
  CommandId,
  ContentRef,
  IsoDateTime,
  JsonValue,
  ProjectId,
} from "@/domain/assets/types";
import type { ReferenceRole } from "@/domain/generations/types";
import {
  announceWorkspaceChange,
  withWorkspaceWriteLock,
} from "@/infrastructure/local/cross-tab-lock";
import { DexieAssetRepository } from "@/infrastructure/local/dexie-asset-repository";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";
import type { StudioContext } from "@/features/studio/studio-store";

const actor: ActorRef = { type: "user", id: "local-user" };
const MAX_REFERENCE_BYTES = 20 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export interface LocalAssetSummary {
  assetId: string;
  versionId: string;
  kind: AssetKind;
  title: string;
  tags: string[];
  projectIds: string[];
  revision: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  detail: string;
  objectKey: string | null;
  mimeType: string | null;
}

export interface LocalReferenceSummary extends LocalAssetSummary {
  kind: "reference";
}

export interface LocalAssetVersionSummary {
  id: string;
  revision: number;
  changeReason: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface LocalAssetEventSummary {
  id: string;
  type: string;
  occurredAt: string;
}

export interface LocalAssetRelationshipSummary {
  id: string;
  relation: string;
  direction: "incoming" | "outgoing";
  relatedAssetId: string;
  relatedKind: AssetKind | null;
  relatedTitle: string;
}

export interface LocalAssetDetail {
  summary: LocalAssetSummary;
  versions: LocalAssetVersionSummary[];
  events: LocalAssetEventSummary[];
  relationships: LocalAssetRelationshipSummary[];
  projects: LocalAssetSummary[];
  members: LocalAssetSummary[];
}

export interface LocalAssetListOptions {
  includeArchived?: boolean;
  limit?: number;
}

export async function listLocalAssets(
  kinds?: readonly AssetKind[],
  options: LocalAssetListOptions = {},
): Promise<LocalAssetSummary[]> {
  const { database } = getLocalRuntime();
  const heads =
    kinds && kinds.length > 0
      ? await database.assetHeads.where("kind").anyOf([...kinds]).toArray()
      : await database.assetHeads.toArray();
  const allowedKinds = kinds ? new Set<AssetKind>(kinds) : null;
  const visible = heads.filter(
    (head) =>
      (options.includeArchived || !head.archivedAt) &&
      (!allowedKinds || allowedKinds.has(head.kind)),
  );
  visible.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const limited = visible.slice(
    0,
    Math.max(0, options.limit ?? Number.MAX_SAFE_INTEGER),
  );
  const versions = await database.assetVersions.bulkGet(
    limited.map((head) => head.currentVersionId),
  );
  const summaries = limited.map((head, index) => {
    const version = versions[index];
    return version ? summaryFor(head, version) : null;
  });
  return summaries.filter(
    (summary): summary is LocalAssetSummary => summary !== null,
  );
}

export async function listSavedReferences(): Promise<LocalReferenceSummary[]> {
  return (await listLocalAssets(["reference"])) as LocalReferenceSummary[];
}

export async function getLocalAssetDetail(
  assetIdValue: string,
): Promise<LocalAssetDetail> {
  const { database } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);
  const assetId = assetIdValue as AssetId;
  const head = await repository.getHead(assetId);
  if (!head) throw new Error("The local asset is no longer available.");

  const [current, versions, events, edges] = await Promise.all([
    repository.getVersion(head.currentVersionId),
    repository.listVersions(assetId),
    repository.listEvents(assetId),
    repository.listEdges(assetId),
  ]);
  if (!current) throw new Error("The current asset version is missing.");

  const projectIds = head.projectIds as unknown as AssetId[];
  const memberIds =
    current.kind === "project"
      ? (current.payload.memberAssetIds as AssetId[])
      : [];
  const relatedIds = Array.from(
    new Set([
      ...projectIds,
      ...memberIds,
      ...edges.map((edge) =>
        edge.fromAssetId === assetId ? edge.toAssetId : edge.fromAssetId,
      ),
    ]),
  );
  const relatedHeads = await database.assetHeads.bulkGet(relatedIds);
  const relatedHeadById = new Map(
    relatedHeads
      .filter((item): item is AssetHead => Boolean(item))
      .map((item) => [item.id, item]),
  );
  const relatedVersions = await database.assetVersions.bulkGet(
    relatedHeads
      .filter((item): item is AssetHead => Boolean(item))
      .map((item) => item.currentVersionId),
  );
  const relatedVersionByAssetId = new Map(
    relatedVersions
      .filter((item): item is AssetVersion => Boolean(item))
      .map((item) => [item.assetId, item]),
  );
  const toSummary = (idValue: AssetId) => {
    const relatedHead = relatedHeadById.get(idValue);
    const relatedVersion = relatedVersionByAssetId.get(idValue);
    return relatedHead && relatedVersion
      ? summaryFor(relatedHead, relatedVersion)
      : null;
  };

  return {
    summary: summaryFor(head, current),
    versions: versions
      .slice()
      .sort((left, right) => right.revision - left.revision)
      .map((version) => ({
        id: version.id,
        revision: version.revision,
        changeReason: version.changeReason,
        createdAt: String(version.createdAt),
        isCurrent: version.id === head.currentVersionId,
      })),
    events: events
      .slice()
      .sort((left, right) =>
        String(right.occurredAt).localeCompare(String(left.occurredAt)),
      )
      .map(eventSummary),
    relationships: edges.map((edge) =>
      relationshipSummary(edge, assetId, relatedHeadById),
    ),
    projects: projectIds
      .map(toSummary)
      .filter((item): item is LocalAssetSummary => item !== null),
    members: memberIds
      .map(toSummary)
      .filter((item): item is LocalAssetSummary => item !== null),
  };
}

export async function createReferenceAsset(
  file: File,
): Promise<LocalReferenceSummary> {
  if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Choose a PNG, JPEG, WebP, or GIF reference image.");
  }
  if (file.size === 0 || file.size > MAX_REFERENCE_BYTES) {
    throw new Error("Reference images must be between 1 byte and 20 MB.");
  }

  const { database, objectStore } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);
  const stored = await objectStore.put({
    bytes: await fileBytes(file),
    extension: extensionForMimeType(file.type),
    mimeType: file.type,
  });

  return withWorkspaceWriteLock(async () => {
    const now = new Date().toISOString() as IsoDateTime;
    const assetId = id<AssetId>("reference");
    const versionId = id<AssetVersionId>("reference-version");
    const commandId = id<CommandId>("command");
    const title = titleFromFile(file.name);
    const contentRef: ContentRef = { ...stored };
    const head: AssetHead<"reference"> = {
      id: assetId,
      kind: "reference",
      currentVersionId: versionId,
      projectIds: [],
      title,
      tags: [],
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    const version: AssetVersion<"reference"> = {
      id: versionId,
      assetId,
      kind: "reference",
      revision: 1,
      payload: {
        label: title,
        description: "Imported from this device",
        source: { kind: "local", content: contentRef },
        crop: null,
        focus: null,
        roleConstraints: [],
        strength: { minimum: 0, default: 0.7, maximum: 1 },
        rights: {
          license: "user-provided",
          attribution: null,
          usageNotes: "Rights and provider eligibility are the user's responsibility.",
        },
      },
      contentRefs: [contentRef],
      parentVersionIds: [],
      changeReason: "Reference imported from device",
      actor,
      createdAt: now,
    };
    await repository.commitAssetMutation({
      head,
      version,
      edges: [],
      events: [eventFor(assetId, versionId, commandId, now, "reference.created")],
    });
    announceWorkspaceChange("reference-created");
    return summaryFor(head, version) as LocalReferenceSummary;
  });
}

export async function createReferenceFromImage(
  imageAssetId: string,
): Promise<LocalReferenceSummary> {
  const { database } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);
  const imageHead = await database.assetHeads.get(imageAssetId as AssetId);
  if (!imageHead || imageHead.kind !== "image") {
    throw new Error("The selected local image is no longer available.");
  }
  const imageVersion = await database.assetVersions.get(
    imageHead.currentVersionId,
  );
  if (
    !imageVersion ||
    imageVersion.kind !== "image" ||
    !imageVersion.contentRefs[0]
  ) {
    throw new Error("The selected image bytes are unavailable.");
  }

  return withWorkspaceWriteLock(async () => {
    const now = new Date().toISOString() as IsoDateTime;
    const assetId = id<AssetId>("reference");
    const versionId = id<AssetVersionId>("reference-version");
    const commandId = id<CommandId>("command");
    const title = `${imageHead.title} reference`;
    const head: AssetHead<"reference"> = {
      id: assetId,
      kind: "reference",
      currentVersionId: versionId,
      projectIds: imageHead.projectIds,
      title,
      tags: [],
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    const version: AssetVersion<"reference"> = {
      id: versionId,
      assetId,
      kind: "reference",
      revision: 1,
      payload: {
        label: title,
        description: "Reusable reference created from a local result",
        source: { kind: "generated", imageVersionId: imageVersion.id },
        crop: null,
        focus: null,
        roleConstraints: [],
        strength: { minimum: 0, default: 0.7, maximum: 1 },
        rights: {
          license: "inherits-source",
          attribution: null,
          usageNotes: "Created from a generated local asset.",
        },
      },
      contentRefs: [imageVersion.contentRefs[0]],
      parentVersionIds: [],
      changeReason: "Created from generated image",
      actor,
      createdAt: now,
    };
    await repository.commitAssetMutation({
      head,
      version,
      edges: [
        {
          id: crypto.randomUUID(),
          relation: "derivedFrom",
          fromAssetId: assetId,
          fromVersionId: versionId,
          toAssetId: imageHead.id,
          toVersionId: imageVersion.id,
          metadata: {},
          createdAt: now,
        },
      ],
      events: [eventFor(assetId, versionId, commandId, now, "reference.created")],
    });
    announceWorkspaceChange("reference-created");
    return summaryFor(head, version) as LocalReferenceSummary;
  });
}

export async function preservePromptDraft(input: {
  prompt: string;
  exactPrompt: string;
  context: StudioContext;
  preset: string;
  references: readonly { versionId: string; role: ReferenceRole }[];
}): Promise<void> {
  if (!input.prompt.trim()) return;
  const { database } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);

  await withWorkspaceWriteLock(async () => {
    const now = new Date().toISOString() as IsoDateTime;
    const assetId = id<AssetId>("prompt");
    const versionId = id<AssetVersionId>("prompt-version");
    const commandId = id<CommandId>("command");
    const title = titleFromText(input.prompt);
    await repository.commitAssetMutation({
      head: {
        id: assetId,
        kind: "prompt",
        currentVersionId: versionId,
        projectIds: [],
        title,
        tags: ["draft"],
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      },
      version: {
        id: versionId,
        assetId,
        kind: "prompt",
        revision: 1,
        payload: {
          orderedBlockVersionIds: [],
          exactComposedText: input.exactPrompt,
          negativeText: null,
          language: "en",
          compositionMetadata: {
            sourceText: input.prompt,
            presetSize: input.preset,
            projectIntent: input.context.projectIntent,
            visualDirection: input.context.visualDirection,
            state: "preserved-draft",
            references: input.references as unknown as JsonValue,
          },
        },
        contentRefs: [],
        parentVersionIds: [],
        changeReason: "Preserved before starting a new Studio session",
        actor,
        createdAt: now,
      },
      edges: [],
      events: [eventFor(assetId, versionId, commandId, now, "prompt.preserved")],
    });
    announceWorkspaceChange("prompt-preserved");
  });
}

export async function createProject(
  titleValue: string,
  description: string,
): Promise<LocalAssetSummary> {
  const title = titleValue.trim();
  if (!title) throw new Error("Project name is required.");
  const { database } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);
  return withWorkspaceWriteLock(async () => {
    const now = new Date().toISOString() as IsoDateTime;
    const assetId = id<AssetId>("project");
    const versionId = id<AssetVersionId>("project-version");
    const commandId = id<CommandId>("command");
    const head: AssetHead<"project"> = {
      id: assetId,
      kind: "project",
      currentVersionId: versionId,
      projectIds: [],
      title: title.slice(0, 120),
      tags: [],
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    const version: AssetVersion<"project"> = {
      id: versionId,
      assetId,
      kind: "project",
      revision: 1,
      payload: {
        label: head.title,
        description: description.trim().slice(0, 500),
        metadata: {},
        memberAssetIds: [],
      },
      contentRefs: [],
      parentVersionIds: [],
      changeReason: "Project created",
      actor,
      createdAt: now,
    };
    await repository.commitAssetMutation({
      head,
      version,
      edges: [],
      events: [eventFor(assetId, versionId, commandId, now, "project.created")],
    });
    announceWorkspaceChange("project-created");
    return summaryFor(head, version);
  });
}

export async function toggleFavoriteAsset(assetIdValue: string): Promise<void> {
  const { database } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);
  await withWorkspaceWriteLock(async () => {
    const head = await database.assetHeads.get(assetIdValue as AssetId);
    if (!head) throw new Error("The local asset is no longer available.");
    const current = await database.assetVersions.get(head.currentVersionId);
    if (!current) throw new Error("The current asset version is missing.");
    const now = new Date().toISOString() as IsoDateTime;
    const versionId = id<AssetVersionId>(`${head.kind}-version`);
    const tags = head.tags.includes("favorite")
      ? head.tags.filter((tag) => tag !== "favorite")
      : [...head.tags, "favorite"];
    const nextHead = {
      ...head,
      tags,
      currentVersionId: versionId,
      updatedAt: now,
    } as AssetHead;
    const nextVersion = {
      ...current,
      id: versionId,
      revision: current.revision + 1,
      parentVersionIds: [current.id],
      changeReason: tags.includes("favorite")
        ? "Marked as favorite"
        : "Removed from favorites",
      createdAt: now,
    } as AssetVersion;
    await repository.commitAssetMutation({
      head: nextHead,
      version: nextVersion,
      edges: [],
      events: [
        eventFor(
          head.id,
          versionId,
          id<CommandId>("command"),
          now,
          "asset.favorite-changed",
        ),
      ],
    } as AssetMutation);
    announceWorkspaceChange("asset-favorite-changed");
  });
}

export async function setAssetArchived(
  assetIdValue: string,
  archived: boolean,
): Promise<void> {
  const { database } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);
  await withWorkspaceWriteLock(async () => {
    const head = await database.assetHeads.get(assetIdValue as AssetId);
    if (!head) throw new Error("The local asset is no longer available.");
    if (Boolean(head.archivedAt) === archived) return;
    const current = await database.assetVersions.get(head.currentVersionId);
    if (!current) throw new Error("The current asset version is missing.");
    const now = new Date().toISOString() as IsoDateTime;
    const versionId = id<AssetVersionId>(`${head.kind}-version`);
    await repository.commitAssetMutation({
      head: {
        ...head,
        archivedAt: archived ? now : null,
        currentVersionId: versionId,
        updatedAt: now,
      } as AssetHead,
      version: {
        ...current,
        id: versionId,
        revision: current.revision + 1,
        parentVersionIds: [current.id],
        changeReason: archived ? "Archived asset" : "Restored asset",
        createdAt: now,
      } as AssetVersion,
      edges: [],
      events: [
        eventFor(
          head.id,
          versionId,
          id<CommandId>("command"),
          now,
          archived ? "asset.archived" : "asset.restored",
          archived ? { confirmedBy: "asset-detail" } : null,
        ),
      ],
    } as AssetMutation);
    announceWorkspaceChange(archived ? "asset-archived" : "asset-restored");
  });
}

export async function setAssetProjectMembership(
  assetIdValue: string,
  projectAssetIdValue: string,
  assigned: boolean,
): Promise<void> {
  if (assetIdValue === projectAssetIdValue) {
    throw new Error("A project cannot contain itself.");
  }
  const { database } = getLocalRuntime();
  const repository = new DexieAssetRepository(database);
  await withWorkspaceWriteLock(async () => {
    const assetId = assetIdValue as AssetId;
    const projectAssetId = projectAssetIdValue as AssetId;
    const [assetHead, projectHead] = await Promise.all([
      database.assetHeads.get(assetId),
      database.assetHeads.get(projectAssetId),
    ]);
    if (!assetHead) throw new Error("The local asset is no longer available.");
    if (!projectHead || projectHead.kind !== "project" || projectHead.archivedAt) {
      throw new Error("Choose an active local project.");
    }
    const [assetCurrent, projectCurrent] = await Promise.all([
      database.assetVersions.get(assetHead.currentVersionId),
      database.assetVersions.get(projectHead.currentVersionId),
    ]);
    if (!assetCurrent) throw new Error("The current asset version is missing.");
    if (!projectCurrent || projectCurrent.kind !== "project") {
      throw new Error("The current project version is missing.");
    }

    const currentlyAssigned =
      assetHead.projectIds.includes(projectAssetIdValue as ProjectId) ||
      projectCurrent.payload.memberAssetIds.includes(assetId);
    if (currentlyAssigned === assigned) return;

    const now = new Date().toISOString() as IsoDateTime;
    const projectVersionId = id<AssetVersionId>("project-version");
    const assetVersionId = id<AssetVersionId>(`${assetHead.kind}-version`);
    const nextMemberIds = assigned
      ? [...projectCurrent.payload.memberAssetIds, assetId]
      : projectCurrent.payload.memberAssetIds.filter((idValue) => idValue !== assetId);
    const projectId = projectHead.id as unknown as ProjectId;
    const nextProjectIds = assigned
      ? [...assetHead.projectIds, projectId]
      : assetHead.projectIds.filter((idValue) => idValue !== projectId);
    const action = assigned ? "Assigned asset to project" : "Removed asset from project";

    await database.transaction(
      "rw",
      [
        database.assetHeads,
        database.assetVersions,
        database.assetEdges,
        database.assetEvents,
      ],
      async () => {
        await repository.commitAssetMutation({
          head: {
            ...projectHead,
            currentVersionId: projectVersionId,
            updatedAt: now,
          },
          version: {
            ...projectCurrent,
            id: projectVersionId,
            revision: projectCurrent.revision + 1,
            payload: {
              ...projectCurrent.payload,
              memberAssetIds: nextMemberIds,
            },
            parentVersionIds: [projectCurrent.id],
            changeReason: action,
            createdAt: now,
          },
          edges: [],
          events: [
            eventFor(
              projectHead.id,
              projectVersionId,
              id<CommandId>("command"),
              now,
              assigned ? "project.member-added" : "project.member-removed",
            ),
          ],
        });
        await repository.commitAssetMutation({
          head: {
            ...assetHead,
            currentVersionId: assetVersionId,
            projectIds: nextProjectIds,
            updatedAt: now,
          } as AssetHead,
          version: {
            ...assetCurrent,
            id: assetVersionId,
            revision: assetCurrent.revision + 1,
            parentVersionIds: [assetCurrent.id],
            changeReason: action,
            createdAt: now,
          } as AssetVersion,
          edges: assigned
            ? [
                {
                  id: crypto.randomUUID(),
                  relation: "belongsToProject",
                  fromAssetId: assetHead.id,
                  fromVersionId: assetVersionId,
                  toAssetId: projectHead.id,
                  toVersionId: projectVersionId,
                  metadata: { active: true },
                  createdAt: now,
                },
              ]
            : [],
          events: [
            eventFor(
              assetHead.id,
              assetVersionId,
              id<CommandId>("command"),
              now,
              assigned ? "asset.project-assigned" : "asset.project-removed",
            ),
          ],
        } as AssetMutation);
      },
    );
    announceWorkspaceChange(
      assigned ? "asset-project-assigned" : "asset-project-removed",
    );
  });
}

export async function localAssetObjectUrl(
  asset: Pick<LocalAssetSummary, "objectKey" | "mimeType">,
): Promise<string | null> {
  if (!asset.objectKey || !asset.mimeType) return null;
  const { objectStore } = getLocalRuntime();
  const bytes = await objectStore.get(asset.objectKey);
  return bytes
    ? URL.createObjectURL(new Blob([bytes], { type: asset.mimeType }))
    : null;
}

export async function loadLocalAssetBinary(
  versionId: string,
): Promise<{
  id: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  bytes: Uint8Array;
}> {
  const { database, objectStore } = getLocalRuntime();
  const version = await database.assetVersions.get(versionId as AssetVersionId);
  const content = version?.contentRefs[0];
  if (!content) {
    throw new Error(`Reference version ${versionId} has no local image data`);
  }
  if (
    content.mimeType !== "image/png" &&
    content.mimeType !== "image/jpeg" &&
    content.mimeType !== "image/webp"
  ) {
    throw new Error(
      `Reference version ${versionId} uses an unsupported image format`,
    );
  }
  const bytes = await objectStore.get(content.objectKey);
  if (!bytes?.byteLength) {
    throw new Error(`Reference version ${versionId} image data is unavailable`);
  }
  return {
    id: versionId,
    mimeType: content.mimeType,
    bytes,
  };
}

function summaryFor(
  head: AssetHead,
  version: AssetVersion,
): LocalAssetSummary {
  let detail = `${head.kind} · revision ${version.revision}`;
  let objectKey: string | null = version.contentRefs[0]?.objectKey ?? null;
  let mimeType: string | null = version.contentRefs[0]?.mimeType ?? null;

  if (version.kind === "prompt") {
    const source = version.payload.compositionMetadata.sourceText;
    detail = typeof source === "string" ? source : version.payload.exactComposedText;
    objectKey = null;
    mimeType = null;
  } else if (version.kind === "image") {
    detail = `${version.payload.width} × ${version.payload.height} · local result`;
  } else if (version.kind === "reference") {
    detail = version.payload.description || "Reusable visual reference";
  } else if (version.kind === "project") {
    detail =
      version.payload.description ||
      `${version.payload.memberAssetIds.length} linked assets`;
  } else if (version.kind === "batch") {
    detail = `${version.payload.orderedGenerationRunIds.length} generation run`;
  }

  return {
    assetId: head.id,
    versionId: version.id,
    kind: head.kind,
    title: head.title,
    tags: [...head.tags],
    projectIds: [...head.projectIds],
    revision: version.revision,
    createdAt: String(head.createdAt),
    updatedAt: String(head.updatedAt),
    archivedAt: head.archivedAt ? String(head.archivedAt) : null,
    detail,
    objectKey,
    mimeType,
  };
}

function eventSummary(event: AssetEvent): LocalAssetEventSummary {
  return {
    id: String(event.id),
    type: event.type,
    occurredAt: String(event.occurredAt),
  };
}

function relationshipSummary(
  edge: AssetEdge,
  assetId: AssetId,
  relatedHeads: ReadonlyMap<AssetId, AssetHead>,
): LocalAssetRelationshipSummary {
  const outgoing = edge.fromAssetId === assetId;
  const relatedAssetId = outgoing ? edge.toAssetId : edge.fromAssetId;
  const related = relatedHeads.get(relatedAssetId);
  return {
    id: String(edge.id),
    relation: edge.relation,
    direction: outgoing ? "outgoing" : "incoming",
    relatedAssetId,
    relatedKind: related?.kind ?? null,
    relatedTitle: related?.title ?? "Unavailable local asset",
  };
}

function eventFor(
  assetId: AssetId,
  versionId: AssetVersionId,
  commandId: CommandId,
  occurredAt: IsoDateTime,
  type: string,
  confirmationEvidence: JsonValue = null,
) {
  return {
    id: crypto.randomUUID(),
    assetId,
    type,
    commandId,
    actor,
    occurredAt,
    affectedVersionIds: [versionId],
    confirmationEvidence,
    inverseCommand: null,
    metadata: {},
  };
}

function id<T extends string>(prefix: string): T {
  return `${prefix}-${crypto.randomUUID()}` as T;
}

function titleFromFile(name: string): string {
  return name.replace(/\.[^.]+$/, "").trim().slice(0, 120) || "Untitled reference";
}

function titleFromText(text: string): string {
  return text.trim().replace(/\s+/g, " ").slice(0, 54) || "Untitled prompt";
}

function extensionForMimeType(mimeType: string): string {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  return "png";
}

async function fileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === "function") {
    return new Uint8Array(await file.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(reader.error ?? new Error("Reference image could not be read."));
    reader.onload = () => {
      if (!(reader.result instanceof ArrayBuffer)) {
        reject(new Error("Reference image could not be read."));
        return;
      }
      resolve(new Uint8Array(reader.result));
    };
    reader.readAsArrayBuffer(file);
  });
}
