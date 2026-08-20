import { z } from "zod";
import type {
  PromptDnaRecord,
  PromptRecord,
  PromptVersionRecord,
  SettingsRecord,
  StudioStorage,
} from "../../../database";
import type {
  IsoDateTime,
  JsonValue,
  PromptId,
  PromptVersionId,
} from "../../shared-types/src";
import {
  diffPromptDNA,
  validatePromptDNA,
  type PromptDNA,
} from "../../prompt-dna/src";
import type {
  HistoryDiff,
  HistoryQuery,
  HistoryTreeNode,
  InitializeHistoryInput,
  PromptHistoryExport,
  PromptHistoryMetadata,
  PromptHistoryVersion,
  SaveHistoryVersionInput,
  VersionAnnotations,
} from "./types";

const metadataSchema = z
  .object({
    type: z.literal("prompt-history-metadata"),
    promptVersionId: z.string().min(1),
    title: z.string(),
    favorite: z.boolean(),
    rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).nullable(),
    notes: z.string(),
    changedFields: z.array(z.string()),
    restoredFrom: z.string().nullable(),
    duplicatedFrom: z.string().nullable(),
  })
  .strict();

export class PromptHistoryService {
  private readonly storage: StudioStorage;

  constructor(storage: StudioStorage) {
    this.storage = storage;
  }

  async initialize(input: InitializeHistoryInput): Promise<PromptHistoryVersion> {
    if (await this.storage.prompts.get(input.promptId)) {
      throw new Error(`Prompt history ${input.promptId} already exists`);
    }
    const now = input.now ?? nowIso();
    const storageId = physicalId(input.promptId, "0P");
    const dna = prepareDna(input.dna, storageId, now);
    const prompt: PromptRecord = {
      id: input.promptId,
      kind: "prompt",
      promptId: input.promptId,
      projectId: input.projectId ?? null,
      title: input.title,
      originalText: input.originalText,
      activeVersionId: storageId,
      revision: 1,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    await this.storage.transaction(async (transaction) => {
      await transaction.prompts.save(prompt);
      await saveImmutableVersion(transaction, {
        promptId: input.promptId,
        storageId,
        label: "0P",
        parentStorageId: null,
        cleanRenderPrompt: null,
        dna,
        metadata: defaultMetadata("Original prompt"),
        now,
      });
    });
    return this.get(input.promptId, storageId);
  }

  async save(input: SaveHistoryVersionInput): Promise<PromptHistoryVersion> {
    const prompt = await requiredPrompt(this.storage, input.promptId);
    if (input.composition.kind !== "CLEAN_RENDER_PROMPT") {
      throw new Error("History accepts only CLEAN_RENDER_PROMPT compositions");
    }
    if (input.composition.dnaId !== input.dna.id) {
      throw new Error("Composition DNA ID does not match the saved DNA");
    }
    const parentStorageId =
      input.parentStorageId === undefined
        ? prompt.activeVersionId
        : input.parentStorageId;
    const parent = parentStorageId
      ? await this.get(input.promptId, parentStorageId)
      : null;
    const existing = await this.list(input.promptId);
    const label =
      input.kind === "major"
        ? nextMajorLabel(existing)
        : nextBranchLabel(
            parent?.versionId ??
              (() => {
                throw new Error("A branch requires a parent version");
              })(),
            input.direction ?? "Variation",
            existing,
          );
    const storageId = physicalId(input.promptId, label);
    const now = input.now ?? nowIso();
    const dna = prepareDna(input.dna, storageId, now);
    const changedFields = parent
      ? historyDnaDiff(parent.dna, dna).map((entry) => entry.path)
      : [];
    const metadata: PromptHistoryMetadata = {
      ...defaultMetadata(input.title),
      changedFields,
      restoredFrom: input.restoredFrom ?? null,
      duplicatedFrom: input.duplicatedFrom ?? null,
    };

    await this.storage.transaction(async (transaction) => {
      await saveImmutableVersion(transaction, {
        promptId: input.promptId,
        storageId,
        label,
        parentStorageId,
        cleanRenderPrompt: input.composition.cleanRenderPrompt,
        dna,
        metadata,
        now,
      });
      await transaction.prompts.save(
        {
          ...prompt,
          activeVersionId: storageId,
          revision: prompt.revision + 1,
          updatedAt: now,
        },
        { expectedRevision: prompt.revision },
      );
    });
    return this.get(input.promptId, storageId);
  }

  async list(
    promptId: PromptId,
    query: HistoryQuery = {},
  ): Promise<PromptHistoryVersion[]> {
    const prompt = await requiredPrompt(this.storage, promptId);
    const [records, dnaRecords, metadataRecords] = await Promise.all([
      this.storage.promptVersions.list({ includeArchived: true }),
      this.storage.promptDna.list({ includeArchived: true }),
      this.storage.settings.list({ includeArchived: true }),
    ]);
    const dnaByVersion = new Map(
      dnaRecords.map((record) => [record.promptVersionId, record.dna]),
    );
    const metadataByVersion = new Map<PromptVersionId, PromptHistoryMetadata>();
    for (const record of metadataRecords) {
      const metadata = parseMetadata(record);
      if (metadata) {
        metadataByVersion.set(
          metadata.promptVersionId as PromptVersionId,
          metadata,
        );
      }
    }
    const promptRecords = records.filter((record) => record.promptId === promptId);
    const labelById = new Map(
      promptRecords.map((record) => [record.promptVersionId, record.label]),
    );
    const search = query.search?.trim().toLowerCase();
    return promptRecords
      .map((record) => {
        const dna = dnaByVersion.get(record.promptVersionId);
        if (!dna) {
          throw new Error(`Missing Prompt DNA for ${record.promptVersionId}`);
        }
        const metadata =
          metadataByVersion.get(record.promptVersionId) ??
          defaultMetadata(record.label);
        return aggregate(record, dna, metadata, prompt.activeVersionId, labelById);
      })
      .filter((version) => {
        if (
          search &&
          !`${version.versionId} ${version.title} ${version.notes} ${version.cleanRenderPrompt ?? ""}`
            .toLowerCase()
            .includes(search)
        ) {
          return false;
        }
        if (
          query.favorite !== undefined &&
          version.favorite !== query.favorite
        ) {
          return false;
        }
        if (
          query.minimumRating !== undefined &&
          (version.rating ?? 0) < query.minimumRating
        ) {
          return false;
        }
        if (
          query.parentStorageId !== undefined &&
          version.parentStorageId !== query.parentStorageId
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (left, right) =>
          left.createdAt.localeCompare(right.createdAt) ||
          left.versionId.localeCompare(right.versionId),
      );
  }

  async get(
    promptId: PromptId,
    selector: PromptVersionId | string,
  ): Promise<PromptHistoryVersion> {
    const versions = await this.list(promptId);
    const direct = versions.filter(
      (version) =>
        version.storageId === selector ||
        version.versionId.toLowerCase() === selector.toLowerCase(),
    );
    if (direct.length === 1) return direct[0];
    const tokens = selector.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = versions.filter((version) => {
      const haystack = `${version.versionId} ${version.title}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new Error(`Version selector "${selector}" is ambiguous`);
    }
    throw new Error(`Version "${selector}" does not exist`);
  }

  async setActive(
    promptId: PromptId,
    selector: PromptVersionId | string,
    now = nowIso(),
  ): Promise<PromptHistoryVersion> {
    const [prompt, selected] = await Promise.all([
      requiredPrompt(this.storage, promptId),
      this.get(promptId, selector),
    ]);
    if (prompt.activeVersionId !== selected.storageId) {
      await this.storage.prompts.save(
        {
          ...prompt,
          activeVersionId: selected.storageId,
          revision: prompt.revision + 1,
          updatedAt: now,
        },
        { expectedRevision: prompt.revision },
      );
    }
    return this.get(promptId, selected.storageId);
  }

  async annotate(
    promptId: PromptId,
    selector: PromptVersionId | string,
    changes: VersionAnnotations,
  ): Promise<PromptHistoryVersion> {
    const version = await this.get(promptId, selector);
    const id = metadataId(version.storageId);
    const current = await this.storage.settings.get(id);
    if (!current) throw new Error(`History metadata ${id} is missing`);
    const metadata = parseMetadata(current);
    if (!metadata) throw new Error(`History metadata ${id} is invalid`);
    const next: PromptHistoryMetadata = {
      ...metadata,
      title: changes.title ?? metadata.title,
      favorite: changes.favorite ?? metadata.favorite,
      rating: changes.rating === undefined ? metadata.rating : changes.rating,
      notes: changes.notes ?? metadata.notes,
    };
    const now = changes.now ?? nowIso();
    await this.storage.settings.save(
      metadataRecord(version.storageId, next, now, current.revision + 1, current.createdAt),
      { expectedRevision: current.revision },
    );
    return this.get(promptId, version.storageId);
  }

  async diff(
    promptId: PromptId,
    from: PromptVersionId | string,
    to: PromptVersionId | string,
  ): Promise<HistoryDiff> {
    const [left, right] = await Promise.all([
      this.get(promptId, from),
      this.get(promptId, to),
    ]);
    const before = left.cleanRenderPrompt;
    const after = right.cleanRenderPrompt;
    return {
      from: left,
      to: right,
      dna: historyDnaDiff(left.dna, right.dna),
      prompt: {
        changed: before !== after,
        before,
        after,
        commonPrefixLength: commonPrefix(before ?? "", after ?? ""),
        commonSuffixLength: commonSuffix(before ?? "", after ?? ""),
      },
    };
  }

  async tree(promptId: PromptId): Promise<HistoryTreeNode[]> {
    const versions = await this.list(promptId);
    const nodes = new Map<PromptVersionId, HistoryTreeNode>(
      versions.map((version) => [
        version.storageId,
        { version, children: [] as HistoryTreeNode[] },
      ]),
    );
    const roots: HistoryTreeNode[] = [];
    for (const node of nodes.values()) {
      const parent = node.version.parentStorageId
        ? nodes.get(node.version.parentStorageId)
        : undefined;
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
    return roots;
  }

  async restore(
    promptId: PromptId,
    selector: PromptVersionId | string,
    composition: SaveHistoryVersionInput["composition"],
    now?: IsoDateTime,
  ): Promise<PromptHistoryVersion> {
    const source = await this.get(promptId, selector);
    return this.save({
      promptId,
      dna: source.dna,
      composition,
      title: `Restore ${source.versionId}`,
      kind: "major",
      now,
      restoredFrom: source.storageId,
    });
  }

  async duplicate(
    promptId: PromptId,
    selector: PromptVersionId | string,
    composition: SaveHistoryVersionInput["composition"],
    now?: IsoDateTime,
  ): Promise<PromptHistoryVersion> {
    const source = await this.get(promptId, selector);
    return this.save({
      promptId,
      dna: source.dna,
      composition,
      title: `Copy of ${source.title}`,
      kind: "branch",
      direction: "Copy",
      parentStorageId: source.storageId,
      now,
      duplicatedFrom: source.storageId,
    });
  }

  async export(
    promptId: PromptId,
    exportedAt = nowIso(),
  ): Promise<PromptHistoryExport> {
    const [prompt, versions] = await Promise.all([
      requiredPrompt(this.storage, promptId),
      this.list(promptId),
    ]);
    return {
      format: "prompt-dna-history",
      version: 1,
      exportedAt,
      prompt: {
        id: prompt.promptId,
        title: prompt.title,
        originalText: prompt.originalText,
        activeVersionId: prompt.activeVersionId,
      },
      versions,
    };
  }
}

async function saveImmutableVersion(
  storage: StudioStorage,
  input: {
    promptId: PromptId;
    storageId: PromptVersionId;
    label: string;
    parentStorageId: PromptVersionId | null;
    cleanRenderPrompt: string | null;
    dna: PromptDNA;
    metadata: PromptHistoryMetadata;
    now: IsoDateTime;
  },
): Promise<void> {
  const version: PromptVersionRecord = {
    id: input.storageId,
    kind: "prompt-version",
    promptVersionId: input.storageId,
    promptId: input.promptId,
    parentVersionId: input.parentStorageId,
    label: input.label,
    cleanRenderPrompt: input.cleanRenderPrompt,
    state: "draft",
    revision: 1,
    createdAt: input.now,
    updatedAt: input.now,
    archivedAt: null,
  };
  const dna: PromptDnaRecord = {
    id: `prompt-dna:${input.storageId}`,
    kind: "prompt-dna",
    promptVersionId: input.storageId,
    dna: input.dna,
    revision: 1,
    createdAt: input.now,
    updatedAt: input.now,
    archivedAt: null,
  };
  await storage.promptVersions.save(version);
  await storage.promptDna.save(dna);
  await storage.settings.save(
    metadataRecord(input.storageId, input.metadata, input.now),
  );
}

function metadataRecord(
  promptVersionId: PromptVersionId,
  metadata: PromptHistoryMetadata,
  now: IsoDateTime,
  revision = 1,
  createdAt = now,
): SettingsRecord {
  return {
    id: metadataId(promptVersionId),
    kind: "settings",
    name: `Prompt history metadata ${promptVersionId}`,
    data: {
      type: "prompt-history-metadata",
      promptVersionId,
      ...metadata,
    } as JsonValue,
    revision,
    createdAt,
    updatedAt: now,
    archivedAt: null,
  };
}

function parseMetadata(record: SettingsRecord): (PromptHistoryMetadata & { promptVersionId: string }) | null {
  const parsed = metadataSchema.safeParse(record.data);
  if (!parsed.success) return null;
  return {
    ...parsed.data,
    restoredFrom: parsed.data.restoredFrom as PromptVersionId | null,
    duplicatedFrom: parsed.data.duplicatedFrom as PromptVersionId | null,
  };
}

function aggregate(
  record: PromptVersionRecord,
  dna: PromptDNA,
  metadata: PromptHistoryMetadata,
  activeVersionId: PromptVersionId | null,
  labelById: ReadonlyMap<PromptVersionId, string>,
): PromptHistoryVersion {
  return {
    storageId: record.promptVersionId,
    versionId: record.label,
    promptId: record.promptId,
    title: metadata.title,
    parentStorageId: record.parentVersionId,
    parentVersionId: record.parentVersionId
      ? labelById.get(record.parentVersionId) ?? null
      : null,
    cleanRenderPrompt: record.cleanRenderPrompt,
    dna,
    adapterId: dna.modelAdapter?.adapterId ?? null,
    references: dna.references,
    locks: dna.directives.filter((directive) => directive.lock !== "none"),
    changedFields: metadata.changedFields,
    rating: metadata.rating,
    favorite: metadata.favorite,
    notes: metadata.notes,
    isActive: activeVersionId === record.promptVersionId,
    restoredFrom: metadata.restoredFrom,
    duplicatedFrom: metadata.duplicatedFrom,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function prepareDna(
  input: PromptDNA,
  activeVersionId: PromptVersionId,
  now: IsoDateTime,
): PromptDNA {
  const candidate = structuredClone(input);
  candidate.activeVersionId = activeVersionId;
  candidate.updatedAt = now;
  const validation = validatePromptDNA(candidate);
  if (!validation.value || validation.issues.some((issue) => issue.severity === "error")) {
    throw new Error(
      `Cannot save invalid Prompt DNA: ${validation.issues.map((issue) => issue.message).join("; ")}`,
    );
  }
  return validation.value;
}

function defaultMetadata(title: string): PromptHistoryMetadata {
  return {
    title,
    favorite: false,
    rating: null,
    notes: "",
    changedFields: [],
    restoredFrom: null,
    duplicatedFrom: null,
  };
}

function physicalId(promptId: PromptId, label: string): PromptVersionId {
  return `${promptId}::${label}` as PromptVersionId;
}

function metadataId(promptVersionId: PromptVersionId): string {
  return `prompt-history-meta:${promptVersionId}`;
}

function nextMajorLabel(versions: readonly PromptHistoryVersion[]): string {
  const maximum = versions.reduce((value, version) => {
    const match = /^V(\d+)$/.exec(version.versionId);
    return match ? Math.max(value, Number(match[1])) : value;
  }, 0);
  return `V${maximum + 1}`;
}

function nextBranchLabel(
  parentLabel: string,
  direction: string,
  versions: readonly PromptHistoryVersion[],
): string {
  const safeDirection =
    direction
      .trim()
      .replace(/[^A-Za-z0-9]+/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => `${part[0].toUpperCase()}${part.slice(1)}`)
      .join("")
      .slice(0, 32) || "Variation";
  const prefix = `${parentLabel}-${safeDirection}-`;
  const maximum = versions.reduce((value, version) => {
    if (!version.versionId.startsWith(prefix)) return value;
    const sequence = Number(version.versionId.slice(prefix.length));
    return Number.isInteger(sequence) ? Math.max(value, sequence) : value;
  }, 0);
  return `${prefix}${maximum + 1}`;
}

async function requiredPrompt(
  storage: StudioStorage,
  promptId: PromptId,
): Promise<PromptRecord> {
  const prompt = await storage.prompts.get(promptId);
  if (!prompt) throw new Error(`Prompt ${promptId} does not exist`);
  return prompt;
}

function commonPrefix(left: string, right: string): number {
  let index = 0;
  while (index < left.length && index < right.length && left[index] === right[index]) {
    index += 1;
  }
  return index;
}

function historyDnaDiff(left: PromptDNA, right: PromptDNA) {
  return diffPromptDNA(left, right).filter(
    (entry) =>
      entry.path !== "/activeVersionId" &&
      entry.path !== "/updatedAt" &&
      entry.path !== "/variation",
  );
}

function commonSuffix(left: string, right: string): number {
  let count = 0;
  while (
    count < left.length &&
    count < right.length &&
    left[left.length - count - 1] === right[right.length - count - 1]
  ) {
    count += 1;
  }
  return count;
}

function nowIso(): IsoDateTime {
  return new Date().toISOString() as IsoDateTime;
}
