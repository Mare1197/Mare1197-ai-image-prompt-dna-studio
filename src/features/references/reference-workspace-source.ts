import {
  IndexedDbStudioStorage,
  type ReferenceRecord,
  type StudioStorage,
} from "@studio/database";
import {
  analyzeReferenceConfiguration,
  applyReferenceExtractions,
  createReferenceEngineState,
  linkReferencesToPromptVersion,
  proposeReferenceExtractions,
  referenceRoleAllowsTarget,
  registerReference,
  removeReference,
  setReferenceLock,
  updateReference,
  type ReferenceAssetVersionId,
  type ReferenceEngineIssue,
  type ReferenceEngineState,
  type ReferenceExtractionCandidate,
  type ReferenceExtractionReport,
  type ReferenceUpdate,
} from "@studio/reference-engine";
import {
  REFERENCE_ROLES,
  type JsonValue,
  type PromptVersionId,
  type ReferenceId,
  type ReferenceRole,
} from "@studio/shared-types";
import {
  addressKey,
  createPromptDNAFromRoughInput,
  readAddress,
  type DnaAddress,
  type NormalizedRect,
  type PromptDNA,
  type PromptDNAReference,
} from "@studio/prompt-dna";
import {
  createReferenceAsset,
  listSavedReferences,
  localAssetObjectUrl,
  type LocalReferenceSummary,
} from "@/features/assets/local-assets";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";
import {
  StudioPromptDnaWorkspacePersistence,
  type PromptDnaWorkspacePersistence,
} from "@/features/prompt-dna/prompt-dna-workspace-persistence";

export const REFERENCE_WORKSPACE_MINIMUM_CAPACITY = 6 as const;

const RECORD_TYPE = "reference-workspace-entry" as const;

export interface ReferenceWorkspaceTarget {
  key: string;
  label: string;
  role: ReferenceRole;
  target: DnaAddress;
}

export interface ReferenceWorkspaceItem {
  referenceId: ReferenceId;
  assetId: string;
  assetVersionId: ReferenceAssetVersionId;
  title: string;
  previewUrl: string | null;
  roles: ReferenceRole[];
  priority: number;
  weight: number;
  crop: NormalizedRect | null;
  focusRegions: NormalizedRect[];
  state: "include" | "ignore";
  locked: boolean;
  notes: string;
  promptVersionId: PromptVersionId | null;
  populatedTargets: DnaAddress[];
  extractionTargets: ReferenceWorkspaceTarget[];
}

export interface ReferenceWorkspaceSnapshot {
  dnaId: string;
  dnaUpdatedAt: string;
  items: ReferenceWorkspaceItem[];
  issues: ReferenceEngineIssue[];
  activeCount: number;
  minimumCapacity: typeof REFERENCE_WORKSPACE_MINIMUM_CAPACITY;
}

export interface ReferenceExtractionRequest {
  referenceId: ReferenceId;
  targetKey: string;
}

export interface ReferenceWorkspacePreview {
  report: ReferenceExtractionReport;
  proposals: Array<
    ReferenceExtractionReport["proposals"][number] & {
      label: string;
      referenceTitle: string;
    }
  >;
}

export interface ReferenceAssetGateway {
  list(): Promise<LocalReferenceSummary[]>;
  import(files: readonly File[]): Promise<LocalReferenceSummary[]>;
  previewUrl(asset: LocalReferenceSummary): Promise<string | null>;
}

export interface ReferenceWorkspaceSource {
  load(): Promise<ReferenceWorkspaceSnapshot>;
  importFiles(files: readonly File[]): Promise<ReferenceWorkspaceSnapshot>;
  update(
    referenceId: ReferenceId,
    update: ReferenceUpdate,
  ): Promise<ReferenceWorkspaceSnapshot>;
  setLocked(
    referenceId: ReferenceId,
    locked: boolean,
  ): Promise<ReferenceWorkspaceSnapshot>;
  remove(referenceId: ReferenceId): Promise<ReferenceWorkspaceSnapshot>;
  linkPromptVersion(
    referenceId: ReferenceId,
    promptVersionId: PromptVersionId,
  ): Promise<ReferenceWorkspaceSnapshot>;
  previewExtractions(
    requests: readonly ReferenceExtractionRequest[],
  ): Promise<ReferenceWorkspacePreview>;
  applyExtractions(
    report: ReferenceExtractionReport,
    proposalIds: readonly string[],
  ): Promise<ReferenceWorkspaceSnapshot>;
}

interface StoredReferenceWorkspaceData {
  type: typeof RECORD_TYPE;
  referenceId: ReferenceId;
  assetId: string;
  assetVersionId: ReferenceAssetVersionId;
  promptVersionId: PromptVersionId | null;
  title: string;
  reference: PromptDNAReference;
}

interface LoadedWorkspace {
  state: ReferenceEngineState;
  records: Map<ReferenceId, ReferenceRecord>;
  titles: Map<ReferenceId, string>;
}

export function createReferenceWorkspaceSource(
  storage: StudioStorage,
  assets: ReferenceAssetGateway,
  dnaPersistence: PromptDnaWorkspacePersistence =
    new StudioPromptDnaWorkspacePersistence(storage),
): ReferenceWorkspaceSource {
  const loadWorkspace = async (): Promise<LoadedWorkspace> => {
    let dna = await dnaPersistence.load();
    if (!dna) {
      dna = createPromptDNAFromRoughInput(
        "Reference-led still image concept",
      );
      await dnaPersistence.save(dna);
    }
    const records = (await storage.references.list())
      .map((record) => [record, parseStoredData(record.data)] as const)
      .filter(
        (
          pair,
        ): pair is readonly [ReferenceRecord, StoredReferenceWorkspaceData] =>
          pair[1] !== null,
      );
    const recordByReference = new Map<ReferenceId, ReferenceRecord>();
    const links: ReferenceEngineState["versionLinks"] = [];
    const titles = new Map<ReferenceId, string>();
    const storedReferences = new Map<ReferenceId, PromptDNAReference>();
    for (const [record, data] of records) {
      recordByReference.set(data.referenceId, record);
      storedReferences.set(data.referenceId, data.reference);
      links.push({
        referenceId: data.referenceId,
        assetId: data.assetId,
        assetVersionId: data.assetVersionId,
        promptVersionId: data.promptVersionId,
      });
      titles.set(data.referenceId, data.title);
    }

    const dnaReferenceIds = new Set(
      dna.references.map((reference) => reference.referenceId),
    );
    for (const [referenceId, reference] of storedReferences) {
      if (!dnaReferenceIds.has(referenceId)) {
        dna.references.push(structuredClone(reference));
      }
    }

    // Preserve Prompt DNA references created by another workspace even when
    // an older build did not persist the richer source-version link.
    for (const reference of dna.references) {
      if (links.some((link) => link.referenceId === reference.referenceId)) {
        continue;
      }
      links.push({
        referenceId: reference.referenceId,
        assetId: String(reference.referenceId),
        assetVersionId:
          `${String(reference.referenceId)}:unresolved-version` as ReferenceAssetVersionId,
        promptVersionId: dna.activeVersionId,
      });
      titles.set(reference.referenceId, "Imported reference");
    }
    return {
      state: createReferenceEngineState(dna, links),
      records: recordByReference,
      titles,
    };
  };

  const persistState = async (
    loaded: LoadedWorkspace,
    state: ReferenceEngineState,
    titleOverrides: ReadonlyMap<ReferenceId, string> = new Map(),
  ) => {
    const currentIds = new Set(
      state.dna.references.map((reference) => reference.referenceId),
    );
    const linkById = new Map(
      state.versionLinks.map((link) => [link.referenceId, link]),
    );
    const now = new Date().toISOString();
    for (const reference of state.dna.references) {
      const link = linkById.get(reference.referenceId);
      if (!link) continue;
      const existing = loaded.records.get(reference.referenceId);
      const data: StoredReferenceWorkspaceData = {
        type: RECORD_TYPE,
        referenceId: reference.referenceId,
        assetId: link.assetId,
        assetVersionId: link.assetVersionId,
        promptVersionId: link.promptVersionId,
        title:
          titleOverrides.get(reference.referenceId) ??
          loaded.titles.get(reference.referenceId) ??
          existing?.name ??
          "Untitled reference",
        reference: structuredClone(reference),
      };
      if (existing && sameJson(existing.data, data as unknown as JsonValue)) {
        continue;
      }
      await storage.references.save(
        {
          id: recordId(reference.referenceId),
          kind: "reference",
          name: data.title,
          data: data as unknown as JsonValue,
          revision: existing ? existing.revision + 1 : 1,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          archivedAt: null,
        },
        { expectedRevision: existing?.revision ?? null },
      );
    }
    for (const [referenceId, existing] of loaded.records) {
      if (!currentIds.has(referenceId) && existing.archivedAt === null) {
        await storage.references.archive(existing.id, {
          expectedRevision: existing.revision,
          now,
        });
      }
    }
    await dnaPersistence.save(state.dna);
  };

  const snapshot = async (
    loaded: LoadedWorkspace,
  ): Promise<ReferenceWorkspaceSnapshot> => {
    const availableAssets = await assets.list();
    const assetById = new Map(
      availableAssets.map((asset) => [asset.assetId, asset]),
    );
    const linkById = new Map(
      loaded.state.versionLinks.map((link) => [link.referenceId, link]),
    );
    const items = await Promise.all(
      loaded.state.dna.references.map(async (reference) => {
        const link = linkById.get(reference.referenceId)!;
        const asset = assetById.get(link.assetId) ?? null;
        return {
          ...structuredClone(reference),
          assetId: link.assetId,
          assetVersionId: link.assetVersionId,
          promptVersionId: link.promptVersionId,
          title:
            asset?.title ??
            loaded.titles.get(reference.referenceId) ??
            "Untitled reference",
          previewUrl: asset ? await assets.previewUrl(asset) : null,
          extractionTargets: targetsFor(loaded.state.dna, reference),
        } satisfies ReferenceWorkspaceItem;
      }),
    );
    items.sort(
      (left, right) =>
        right.priority - left.priority ||
        right.weight - left.weight ||
        left.title.localeCompare(right.title),
    );
    return {
      dnaId: loaded.state.dna.id,
      dnaUpdatedAt: loaded.state.dna.updatedAt,
      items,
      issues: analyzeReferenceConfiguration(loaded.state),
      activeCount: items.filter((item) => item.state === "include").length,
      minimumCapacity: REFERENCE_WORKSPACE_MINIMUM_CAPACITY,
    };
  };

  const mutate = async (
    action: (loaded: LoadedWorkspace) => {
      applied: boolean;
      state: ReferenceEngineState;
      issues: ReferenceEngineIssue[];
    },
  ) => {
    const loaded = await loadWorkspace();
    const result = action(loaded);
    if (!result.applied) {
      throw new Error(
        result.issues.map((issue) => issue.message).join(" ") ||
          "The reference change could not be applied.",
      );
    }
    await persistState(loaded, result.state);
    return snapshot(await loadWorkspace());
  };

  return {
    async load() {
      return snapshot(await loadWorkspace());
    },

    async importFiles(files) {
      if (files.length === 0) return snapshot(await loadWorkspace());
      const imported = await assets.import(files);
      const loaded = await loadWorkspace();
      let next = loaded.state;
      const titles = new Map<ReferenceId, string>();
      for (const asset of imported) {
        const referenceId = asset.assetId as ReferenceId;
        if (
          next.dna.references.some(
            (reference) => reference.referenceId === referenceId,
          )
        ) {
          continue;
        }
        const result = registerReference(next, {
          referenceId,
          assetId: asset.assetId,
          assetVersionId: asset.versionId as ReferenceAssetVersionId,
          promptVersionId: next.dna.activeVersionId,
          roles: ["generalInspiration"],
          priority: Math.max(0, 100 - next.dna.references.length * 5),
          weight: 0.7,
          crop: null,
          focusRegions: [],
          state: "include",
          locked: false,
          notes: "",
        });
        if (!result.applied) {
          throw new Error(result.issues.map((issue) => issue.message).join(" "));
        }
        next = result.state;
        titles.set(referenceId, asset.title);
      }
      await persistState(loaded, next, titles);
      return snapshot(await loadWorkspace());
    },

    update: (referenceId, update) =>
      mutate((loaded) =>
        updateReference(loaded.state, referenceId, update),
      ),

    setLocked: (referenceId, locked) =>
      mutate((loaded) =>
        setReferenceLock(loaded.state, referenceId, locked),
      ),

    remove: (referenceId) =>
      mutate((loaded) => removeReference(loaded.state, referenceId)),

    linkPromptVersion: (referenceId, promptVersionId) =>
      mutate((loaded) =>
        linkReferencesToPromptVersion(loaded.state, promptVersionId, [
          referenceId,
        ]),
      ),

    async previewExtractions(requests) {
      const loaded = await loadWorkspace();
      const items = await snapshot(loaded);
      const itemById = new Map(
        items.items.map((item) => [item.referenceId, item]),
      );
      const candidates: ReferenceExtractionCandidate[] = [];
      const labels = new Map<string, string>();
      for (const request of requests) {
        const item = itemById.get(request.referenceId);
        const target = item?.extractionTargets.find(
          (candidate) => candidate.key === request.targetKey,
        );
        const link = loaded.state.versionLinks.find(
          (candidate) => candidate.referenceId === request.referenceId,
        );
        if (!item || !target || !link) continue;
        const id = proposalId(request.referenceId, target.key);
        candidates.push({
          id,
          referenceId: request.referenceId,
          assetVersionId: link.assetVersionId,
          role: target.role,
          target: target.target,
          value: proposedValue(
            loaded.state.dna,
            target.target,
            target.role,
            item.title,
          ),
          confidence: 0.74,
          explanation: `Use ${item.title} for ${target.label.toLocaleLowerCase("en")}.`,
        });
        labels.set(id, target.label);
      }
      const report = proposeReferenceExtractions(loaded.state, candidates, {
        allowedTargets: candidates.map((candidate) => candidate.target),
      });
      return {
        report,
        proposals: report.proposals.map((proposal) => ({
          ...proposal,
          label: labels.get(proposal.id) ?? addressKey(proposal.target),
          referenceTitle:
            itemById.get(proposal.referenceId)?.title ?? "Reference",
        })),
      };
    },

    async applyExtractions(report, proposalIds) {
      const loaded = await loadWorkspace();
      const result = applyReferenceExtractions(
        loaded.state,
        report,
        proposalIds,
      );
      if (!result.applied) {
        throw new Error(
          result.issues.map((issue) => issue.message).join(" ") ||
            "The selected extraction proposals could not be applied.",
        );
      }
      await persistState(loaded, result.state);
      return snapshot(await loadWorkspace());
    },
  };
}

const documentTargetDefinitions: Array<{
  label: string;
  target: DnaAddress;
}> = [
  { label: "Whole composition", target: { scope: "document", path: "/composition" } },
  { label: "Camera", target: { scope: "document", path: "/camera" } },
  { label: "Lighting", target: { scope: "document", path: "/lighting" } },
  { label: "Palette", target: { scope: "document", path: "/palette" } },
  { label: "Environment", target: { scope: "document", path: "/environment" } },
  { label: "Mood", target: { scope: "document", path: "/mood" } },
  { label: "Style selections", target: { scope: "document", path: "/styles" } },
  { label: "Material selections", target: { scope: "document", path: "/materials" } },
];

function targetsFor(
  dna: PromptDNA,
  reference: PromptDNAReference,
): ReferenceWorkspaceTarget[] {
  const definitions = [...documentTargetDefinitions];
  for (const human of dna.humans) {
    definitions.push(
      { label: `${human.identity.name ?? "Human"} identity`, target: { scope: "human", id: human.id, path: "/identity" } },
      { label: `${human.identity.name ?? "Human"} appearance`, target: { scope: "human", id: human.id, path: "/appearance" } },
      { label: `${human.identity.name ?? "Human"} wardrobe`, target: { scope: "human", id: human.id, path: "/wardrobe" } },
      { label: `${human.identity.name ?? "Human"} footwear`, target: { scope: "human", id: human.id, path: "/footwear" } },
      { label: `${human.identity.name ?? "Human"} pose`, target: { scope: "human", id: human.id, path: "/pose" } },
    );
  }
  for (const creature of dna.creatures) {
    definitions.push(
      { label: `${creature.identity.name ?? "Creature"} design`, target: { scope: "creature", id: creature.id, path: "/identity" } },
      { label: `${creature.identity.name ?? "Creature"} anatomy`, target: { scope: "creature", id: creature.id, path: "/anatomy" } },
      { label: `${creature.identity.name ?? "Creature"} scale`, target: { scope: "creature", id: creature.id, path: "/scale" } },
      { label: `${creature.identity.name ?? "Creature"} surface`, target: { scope: "creature", id: creature.id, path: "/surface" } },
      { label: `${creature.identity.name ?? "Creature"} pose`, target: { scope: "creature", id: creature.id, path: "/pose" } },
    );
  }
  for (const vehicle of dna.vehicles) {
    const vehicleName = `${vehicle.baseVehicle.manufacturer} ${vehicle.baseVehicle.model}`.trim() || "Vehicle";
    definitions.push(
      { label: `${vehicleName} model`, target: { scope: "vehicle", id: vehicle.id, path: "/baseVehicle" } },
      { label: `${vehicleName} modifications`, target: { scope: "vehicle", id: vehicle.id, path: "/modification" } },
      { label: `${vehicleName} wheels`, target: { scope: "vehicle", id: vehicle.id, path: "/wheels" } },
      { label: `${vehicleName} paint`, target: { scope: "vehicle", id: vehicle.id, path: "/paint" } },
      { label: `${vehicleName} wrap`, target: { scope: "vehicle", id: vehicle.id, path: "/wrap" } },
      { label: `${vehicleName} livery`, target: { scope: "vehicle", id: vehicle.id, path: "/livery" } },
      { label: `${vehicleName} decals`, target: { scope: "vehicle", id: vehicle.id, path: "/decals" } },
    );
  }

  return definitions.flatMap((definition) => {
    const target = definition.target;
    const role = reference.roles.find((candidate) =>
      referenceRoleAllowsTarget(candidate, target),
    );
    if (!role || !readAddress(dna, target).found) return [];
    if (
      role === "lingerie" &&
      target.scope === "human" &&
      dna.humans.find((human) => human.id === target.id)
        ?.adultStatus !== "adult-confirmed"
    ) {
      return [];
    }
    return [
      {
        key: addressKey(target),
        label: definition.label,
        role,
        target,
      },
    ];
  });
}

function proposedValue(
  dna: PromptDNA,
  target: DnaAddress,
  role: ReferenceRole,
  title: string,
): JsonValue {
  const cue = `reference-guided ${roleLabel(role).toLocaleLowerCase("en")} from ${title}`;
  const existing = structuredClone(readAddress(dna, target).value ?? null);
  if (target.path === "/styles" || target.path === "/materials") {
    return [
      {
        entryId: `reference:${stableKey(title)}:${role}`,
        strength: 0.7,
        priority: 50,
      },
    ];
  }
  if (target.path === "/footwear") {
    return {
      entryId: `reference:${stableKey(title)}:low-profile-footwear`,
      silhouette: "low-profile-sneaker",
      soleProfile: "thin",
      color: null,
      materialId: null,
    };
  }
  if (target.path === "/wrap") {
    return { entryId: null, description: cue, coverage: "full" };
  }
  if (target.path === "/livery") {
    return { entryId: null, description: cue, placement: [] };
  }
  if (target.path === "/decals") {
    return [
      {
        id: `reference-decal:${stableKey(title)}`,
        entryId: null,
        description: cue,
        placement: "review placement",
      },
    ];
  }
  if (target.path === "/scale") {
    return { label: "large", relativeTo: "primary human subject" };
  }
  if (existing && !Array.isArray(existing) && typeof existing === "object") {
    const value = existing as Record<string, JsonValue>;
    if ("description" in value) value.description = cue;
    else if ("stylingNotes" in value) {
      value.stylingNotes = [
        ...((Array.isArray(value.stylingNotes)
          ? value.stylingNotes
          : []) as JsonValue[]),
        cue,
      ];
    } else if ("notes" in value) {
      value.notes = [
        ...((Array.isArray(value.notes) ? value.notes : []) as JsonValue[]),
        cue,
      ];
    } else if ("traits" in value) {
      value.traits = [
        ...((Array.isArray(value.traits) ? value.traits : []) as JsonValue[]),
        cue,
      ];
    } else if ("features" in value) {
      value.features = [
        ...((Array.isArray(value.features)
          ? value.features
          : []) as JsonValue[]),
        cue,
      ];
    } else {
      value.description = cue;
    }
    return value;
  }
  return cue;
}

function parseStoredData(
  value: JsonValue | undefined,
): StoredReferenceWorkspaceData | null {
  if (
    !value ||
    Array.isArray(value) ||
    typeof value !== "object" ||
    value.type !== RECORD_TYPE ||
    typeof value.referenceId !== "string" ||
    typeof value.assetId !== "string" ||
    typeof value.assetVersionId !== "string" ||
    (value.promptVersionId !== null &&
      typeof value.promptVersionId !== "string") ||
    typeof value.title !== "string"
  ) {
    return null;
  }
  const reference = parseStoredReference(value.reference);
  if (!reference || reference.referenceId !== value.referenceId) return null;
  return {
    type: RECORD_TYPE,
    referenceId: value.referenceId as ReferenceId,
    assetId: value.assetId,
    assetVersionId: value.assetVersionId as ReferenceAssetVersionId,
    promptVersionId: value.promptVersionId as PromptVersionId | null,
    title: value.title,
    reference,
  };
}

function parseStoredReference(value: JsonValue | undefined): PromptDNAReference | null {
  if (!value || Array.isArray(value) || typeof value !== "object") return null;
  if (
    typeof value.referenceId !== "string" ||
    !Array.isArray(value.roles) ||
    value.roles.length === 0 ||
    !value.roles.every(
      (role) =>
        typeof role === "string" &&
        (REFERENCE_ROLES as readonly string[]).includes(role),
    ) ||
    typeof value.priority !== "number" ||
    typeof value.weight !== "number" ||
    (value.state !== "include" && value.state !== "ignore") ||
    typeof value.locked !== "boolean" ||
    typeof value.notes !== "string" ||
    !Array.isArray(value.focusRegions) ||
    !value.focusRegions.every(isNormalizedRect) ||
    (value.crop !== null && !isNormalizedRect(value.crop)) ||
    !Array.isArray(value.populatedTargets)
  ) {
    return null;
  }
  return structuredClone(value) as unknown as PromptDNAReference;
}

function isNormalizedRect(value: JsonValue | undefined): value is JsonValue & NormalizedRect {
  if (!value || Array.isArray(value) || typeof value !== "object") return false;
  return (
    typeof value.x === "number" &&
    typeof value.y === "number" &&
    typeof value.width === "number" &&
    typeof value.height === "number"
  );
}

function recordId(referenceId: ReferenceId) {
  return `reference-workspace:${referenceId}`;
}

function proposalId(referenceId: ReferenceId, targetKey: string) {
  return `reference-extraction:${referenceId}:${targetKey}`;
}

function roleLabel(role: ReferenceRole) {
  return role.replace(/([A-Z])/g, " $1").replace(/^./, (value) =>
    value.toUpperCase(),
  );
}

function stableKey(value: string) {
  return (
    value
      .toLocaleLowerCase("en")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "reference"
  );
}

function sameJson(left: JsonValue, right: JsonValue) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export const localReferenceAssetGateway: ReferenceAssetGateway = {
  list: listSavedReferences,
  import: (files) => Promise.all(files.map(createReferenceAsset)),
  previewUrl: localAssetObjectUrl,
};

async function openIndexedDbSource() {
  const storage = await IndexedDbStudioStorage.open(
    getLocalRuntime().database,
  );
  return createReferenceWorkspaceSource(storage, localReferenceAssetGateway);
}

export const indexedDbReferenceWorkspaceSource: ReferenceWorkspaceSource = {
  load: async () => (await openIndexedDbSource()).load(),
  importFiles: async (files) =>
    (await openIndexedDbSource()).importFiles(files),
  update: async (referenceId, update) =>
    (await openIndexedDbSource()).update(referenceId, update),
  setLocked: async (referenceId, locked) =>
    (await openIndexedDbSource()).setLocked(referenceId, locked),
  remove: async (referenceId) =>
    (await openIndexedDbSource()).remove(referenceId),
  linkPromptVersion: async (referenceId, promptVersionId) =>
    (await openIndexedDbSource()).linkPromptVersion(
      referenceId,
      promptVersionId,
    ),
  previewExtractions: async (requests) =>
    (await openIndexedDbSource()).previewExtractions(requests),
  applyExtractions: async (report, proposalIds) =>
    (await openIndexedDbSource()).applyExtractions(report, proposalIds),
};

export { REFERENCE_ROLES };
