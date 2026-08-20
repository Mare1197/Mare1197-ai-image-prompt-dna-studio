import {
  characterDataSchema,
  creatureEntrySchema,
  validateBankEntry,
  type BankEntry,
  type CharacterEntry,
  type CreatureEntry,
} from "@studio/banks";
import type {
  CharacterRecord,
  CreatureRecord,
  StudioStorage,
} from "@studio/database";
import {
  addDnaEntity,
  createPromptDNA,
  mutatePromptDNA,
  type CreatureSubjectDNA,
  type DnaDirective,
  type HumanSubjectDNA,
  type PromptDNA,
} from "@studio/prompt-dna";
import type {
  BankEntryId,
  CreatureId,
  HumanId,
  JsonValue,
  PromptDNAId,
} from "@studio/shared-types";
import { z } from "zod";

export const SUBJECT_PROFILE_SCHEMA_VERSION = 1 as const;

export type SubjectProfileKind = "character" | "creature";

export interface ActivePromptDnaPersistence {
  load(): Promise<PromptDNA | null>;
  save(dna: PromptDNA): Promise<void>;
}

export interface SaveSubjectProfileOptions {
  exactIdentityLock?: boolean;
}

export interface SavedSubjectProfile {
  id: string;
  kind: SubjectProfileKind;
  name: string;
  sourceEntryId: string;
  sourceEntryVersion: number;
  exactIdentityLock: boolean;
  revision: number;
  updatedAt: string;
}

export interface AppliedSubjectProfile {
  profile: SavedSubjectProfile;
  dna: PromptDNA;
  addedEntityId: HumanId | CreatureId;
}

interface CharacterProfilePayload {
  type: "character-profile";
  schemaVersion: typeof SUBJECT_PROFILE_SCHEMA_VERSION;
  sourceEntryId: string;
  sourceEntryVersion: number;
  adultOnly: boolean;
  exactIdentityLock: boolean;
  subject: HumanSubjectDNA;
}

interface CreatureProfilePayload {
  type: "creature-profile";
  schemaVersion: typeof SUBJECT_PROFILE_SCHEMA_VERSION;
  sourceEntryId: string;
  sourceEntryVersion: number;
  graphicGore: false;
  exactIdentityLock: boolean;
  subject: CreatureSubjectDNA;
}

type SubjectProfilePayload =
  | CharacterProfilePayload
  | CreatureProfilePayload;

type SubjectProfileRecord = CharacterRecord | CreatureRecord;

interface SubjectProfileRepository {
  get(id: string): Promise<SubjectProfileRecord | null>;
  list(): Promise<SubjectProfileRecord[]>;
  save(
    record: SubjectProfileRecord,
    options?: { expectedRevision?: number | null },
  ): Promise<SubjectProfileRecord>;
}

const characterProfileEnvelopeSchema = z
  .object({
    type: z.literal("character-profile"),
    schemaVersion: z.literal(SUBJECT_PROFILE_SCHEMA_VERSION),
    sourceEntryId: z.string().min(1),
    sourceEntryVersion: z.number().int().positive(),
    adultOnly: z.boolean(),
    exactIdentityLock: z.boolean(),
    subject: z.unknown(),
  })
  .strict();

const creatureProfileEnvelopeSchema = z
  .object({
    type: z.literal("creature-profile"),
    schemaVersion: z.literal(SUBJECT_PROFILE_SCHEMA_VERSION),
    sourceEntryId: z.string().min(1),
    sourceEntryVersion: z.number().int().positive(),
    graphicGore: z.literal(false),
    exactIdentityLock: z.boolean(),
    subject: z.unknown(),
  })
  .strict();

export class SubjectProfileLifecycleService {
  constructor(
    private readonly storage: StudioStorage,
    private readonly activeDna: ActivePromptDnaPersistence,
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly createId: (prefix: string) => string = (prefix) =>
      `${prefix}-${crypto.randomUUID()}`,
  ) {}

  async saveBankEntryProfile(
    value: BankEntry,
    options: SaveSubjectProfileOptions = {},
  ): Promise<SavedSubjectProfile> {
    const entry = parseSubjectBankEntry(value);
    const kind: SubjectProfileKind =
      entry.bank === "character" ? "character" : "creature";
    const id = profileRecordId(kind, entry.id);
    const repository = repositoryFor(this.storage, kind);
    const existing = await repository.get(id);
    const timestamp = this.now();
    const payload =
      kind === "character"
        ? mapCharacterEntry(
            entry as CharacterEntry,
            options.exactIdentityLock ?? false,
          )
        : mapCreatureEntry(
            entry as CreatureEntry,
            options.exactIdentityLock ?? false,
          );
    validateSubjectProfilePayload(payload);

    await repository.save(
      {
        id,
        kind,
        revision: existing ? existing.revision + 1 : 1,
        createdAt: existing?.createdAt ?? timestamp,
        updatedAt: timestamp,
        archivedAt: null,
        name: entry.displayName,
        data: payload as unknown as JsonValue,
      } as SubjectProfileRecord,
      existing ? { expectedRevision: existing.revision } : undefined,
    );

    return this.loadSavedProfile(kind, id);
  }

  async listSavedProfiles(
    kind: SubjectProfileKind,
  ): Promise<SavedSubjectProfile[]> {
    const records = await repositoryFor(this.storage, kind).list();
    return records.map((record) =>
      summaryFromRecord(record, parseProfileRecord(record, kind)),
    );
  }

  async applySavedProfile(
    kind: SubjectProfileKind,
    profileId: string,
  ): Promise<AppliedSubjectProfile> {
    const record = await repositoryFor(this.storage, kind).get(profileId);
    if (!record) {
      throw new Error(`Saved ${kind} profile "${profileId}" was not found.`);
    }
    const payload = parseProfileRecord(record, kind);
    const current = await this.activeDna.load();
    if (!current) {
      throw new Error(
        "No active Prompt DNA exists. Create or save Prompt DNA before adding a profile.",
      );
    }

    const addedEntityId =
      kind === "character"
        ? (this.createId("human") as HumanId)
        : (this.createId("creature") as CreatureId);
    const subject =
      kind === "character"
        ? ({
            ...(payload as CharacterProfilePayload).subject,
            id: addedEntityId as HumanId,
          } satisfies HumanSubjectDNA)
        : ({
            ...(payload as CreatureProfilePayload).subject,
            id: addedEntityId as CreatureId,
          } satisfies CreatureSubjectDNA);
    const addition = addDnaEntity(
      current,
      kind === "character" ? "human" : "creature",
      subject,
      this.now(),
    );
    if (!addition.applied) {
      throw new Error(
        `Saved ${kind} profile could not be added: ${addition.issues
          .map((issue) => issue.message)
          .join("; ")}`,
      );
    }

    let next = addition.dna;
    if (payload.exactIdentityLock) {
      next = addExactIdentityLock(next, kind, addedEntityId, this.now());
    }
    await this.activeDna.save(next);
    const persisted = await this.activeDna.load();
    if (!persisted || !containsEntity(persisted, kind, addedEntityId)) {
      throw new Error(
        `The active Prompt DNA did not retain the added ${kind} profile.`,
      );
    }

    return {
      profile: summaryFromRecord(record, payload),
      dna: persisted,
      addedEntityId,
    };
  }

  private async loadSavedProfile(
    kind: SubjectProfileKind,
    id: string,
  ): Promise<SavedSubjectProfile> {
    const record = await repositoryFor(this.storage, kind).get(id);
    if (!record) {
      throw new Error(`Saved ${kind} profile "${id}" could not be reloaded.`);
    }
    return summaryFromRecord(record, parseProfileRecord(record, kind));
  }
}

function parseSubjectBankEntry(
  value: BankEntry,
): CharacterEntry | CreatureEntry {
  const validated = validateBankEntry(value);
  if (validated.bank === "character") {
    const candidate = {
      ...validated,
      data: (value as BankEntry & { data?: unknown }).data,
    };
    return {
      ...candidate,
      data: characterDataSchema.parse(candidate.data),
    } as CharacterEntry;
  }
  if (validated.bank === "creature") {
    return creatureEntrySchema.parse(value);
  }
  throw new Error(
    "Only character and creature bank entries can become subject profiles.",
  );
}

function mapCharacterEntry(
  entry: CharacterEntry,
  exactIdentityLock: boolean,
): CharacterProfilePayload {
  const sourceEntryId = entry.id as BankEntryId;
  return {
    type: "character-profile",
    schemaVersion: SUBJECT_PROFILE_SCHEMA_VERSION,
    sourceEntryId: entry.id,
    sourceEntryVersion: entry.version,
    adultOnly: entry.data.adultOnly,
    exactIdentityLock,
    subject: {
      id: `profile-template:${entry.id}` as HumanId,
      kind: "human",
      role: "primary",
      identity: {
        profileId: sourceEntryId,
        name: entry.displayName,
        description: entry.description || entry.data.profileType,
      },
      adultStatus: entry.data.adultOnly ? "adult-confirmed" : "unknown",
      appearance: {
        agePresentation: entry.data.adultOnly ? "clearly adult" : null,
        hair: null,
        features: [...entry.data.traits],
      },
      wardrobe: {
        outfitId: null,
        garments: [],
        stylingNotes: [],
      },
      footwear: null,
      pose: null,
      styleSelections: [],
    },
  };
}

function mapCreatureEntry(
  entry: CreatureEntry,
  exactIdentityLock: boolean,
): CreatureProfilePayload {
  const sourceEntryId = entry.id as BankEntryId;
  return {
    type: "creature-profile",
    schemaVersion: SUBJECT_PROFILE_SCHEMA_VERSION,
    sourceEntryId: entry.id,
    sourceEntryVersion: entry.version,
    graphicGore: entry.data.graphicGore,
    exactIdentityLock,
    subject: {
      id: `profile-template:${entry.id}` as CreatureId,
      kind: "creature",
      role: "primary",
      identity: {
        profileId: sourceEntryId,
        name: entry.displayName,
        creatureType: entry.data.creatureType,
        description: entry.description,
      },
      anatomy: {
        bodyPlan: entry.data.bodyPlan,
        traits: [...entry.data.surfaceTags],
      },
      scale: {
        label: entry.data.scale,
        relativeTo: null,
      },
      surface: {
        materialIds: [],
        description: entry.data.surfaceTags.join(", ") || null,
      },
      pose: null,
      styleSelections: [],
    },
  };
}

function parseProfileRecord(
  record: SubjectProfileRecord,
  expectedKind: SubjectProfileKind,
): SubjectProfilePayload {
  if (record.kind !== expectedKind) {
    throw new Error(
      `Profile ${record.id} is stored in the wrong subject repository.`,
    );
  }
  let payload: SubjectProfilePayload;
  if (expectedKind === "character") {
    const parsed = characterProfileEnvelopeSchema.parse(record.data);
    payload = {
      ...parsed,
      subject: parsed.subject as HumanSubjectDNA,
    };
  } else {
    const parsed = creatureProfileEnvelopeSchema.parse(record.data);
    payload = {
      ...parsed,
      subject: parsed.subject as CreatureSubjectDNA,
    };
  }
  validateSubjectProfilePayload(payload);
  return payload;
}

function validateSubjectProfilePayload(payload: SubjectProfilePayload): void {
  const validationDna = createPromptDNA({
    id: "dna-profile-validation" as PromptDNAId,
    now: "2026-01-01T00:00:00.000Z",
  });
  if (payload.type === "character-profile") {
    if (payload.subject.kind !== "human") {
      throw new Error("Character profiles must contain a human subject.");
    }
    if (payload.subject.identity.profileId !== payload.sourceEntryId) {
      throw new Error(
        "Character profile identity must match its source bank entry.",
      );
    }
    if (
      payload.adultOnly &&
      payload.subject.adultStatus !== "adult-confirmed"
    ) {
      throw new Error(
        "Adult-only character profiles require a clearly adult subject.",
      );
    }
    const result = addDnaEntity(
      validationDna,
      "human",
      payload.subject,
      validationDna.updatedAt,
    );
    assertValidProfileResult(result.applied, result.issues, "character");
    return;
  }

  if (payload.subject.kind !== "creature") {
    throw new Error("Creature profiles must contain a creature subject.");
  }
  if (payload.subject.identity.profileId !== payload.sourceEntryId) {
    throw new Error(
      "Creature profile identity must match its source bank entry.",
    );
  }
  if (payload.graphicGore !== false) {
    throw new Error("Creature profiles cannot enable graphic gore.");
  }
  const result = addDnaEntity(
    validationDna,
    "creature",
    payload.subject,
    validationDna.updatedAt,
  );
  assertValidProfileResult(result.applied, result.issues, "creature");
}

function assertValidProfileResult(
  applied: boolean,
  issues: readonly { message: string }[],
  kind: SubjectProfileKind,
): void {
  if (applied) return;
  throw new Error(
    `Invalid ${kind} profile: ${issues.map((issue) => issue.message).join("; ")}`,
  );
}

function addExactIdentityLock(
  dna: PromptDNA,
  kind: SubjectProfileKind,
  entityId: HumanId | CreatureId,
  now: string,
): PromptDNA {
  const scope = kind === "character" ? "human" : "creature";
  const directive: DnaDirective = {
    id: `profile-lock:${scope}:${entityId}`,
    target:
      scope === "human"
        ? { scope, id: entityId as HumanId, path: "/identity" }
        : { scope, id: entityId as CreatureId, path: "/identity" },
    lock: "exact",
    change: "preserve",
    randomization: "disabled",
    priority: 100,
    expectedValueHash: null,
    reason: "Exact identity lock saved with this subject profile.",
  };
  const mutation = mutatePromptDNA(
    dna,
    [
      {
        op: "set",
        target: { scope: "document", path: "/directives" },
        value: [...dna.directives, directive] as unknown as JsonValue,
      },
    ],
    { now },
  );
  if (!mutation.applied) {
    throw new Error(
      `Exact profile lock could not be applied: ${mutation.issues
        .map((issue) => issue.message)
        .join("; ")}`,
    );
  }
  return mutation.dna;
}

function containsEntity(
  dna: PromptDNA,
  kind: SubjectProfileKind,
  entityId: HumanId | CreatureId,
): boolean {
  return kind === "character"
    ? dna.humans.some((human) => human.id === entityId)
    : dna.creatures.some((creature) => creature.id === entityId);
}

function summaryFromRecord(
  record: SubjectProfileRecord,
  payload: SubjectProfilePayload,
): SavedSubjectProfile {
  return {
    id: record.id,
    kind: record.kind,
    name: record.name,
    sourceEntryId: payload.sourceEntryId,
    sourceEntryVersion: payload.sourceEntryVersion,
    exactIdentityLock: payload.exactIdentityLock,
    revision: record.revision,
    updatedAt: record.updatedAt,
  };
}

function repositoryFor(
  storage: StudioStorage,
  kind: SubjectProfileKind,
): SubjectProfileRepository {
  if (kind === "character") {
    return {
      get: (id) => storage.characters.get(id),
      list: () => storage.characters.list(),
      save: (record, options) => {
        if (record.kind !== "character") {
          throw new Error("Creature records cannot use the character repository.");
        }
        return storage.characters.save(record, options);
      },
    };
  }
  return {
    get: (id) => storage.creatures.get(id),
    list: () => storage.creatures.list(),
    save: (record, options) => {
      if (record.kind !== "creature") {
        throw new Error("Character records cannot use the creature repository.");
      }
      return storage.creatures.save(record, options);
    },
  };
}

function profileRecordId(
  kind: SubjectProfileKind,
  sourceEntryId: string,
): string {
  return `${kind}-profile:${sourceEntryId}`;
}
