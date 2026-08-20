import { z } from "zod";
import { validatePromptDNA } from "../../packages/prompt-dna/src";
import { hasValidationErrors } from "../../packages/validation/src";
import {
  STUDIO_RECORD_KINDS,
  type StudioDatabaseSnapshot,
  type StudioRecord,
} from "../schema/records";

const jsonValueSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

const baseSchema = z.object({
  id: z.string().min(1).max(256),
  kind: z.enum(STUDIO_RECORD_KINDS),
  revision: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  archivedAt: z.string().datetime().nullable(),
});

const dataSchema = baseSchema.extend({
  name: z.string(),
  data: jsonValueSchema,
});

const recordSchema = z.discriminatedUnion("kind", [
  baseSchema.extend({
    kind: z.literal("project"),
    projectId: z.string().min(1),
    name: z.string(),
    description: z.string(),
  }),
  baseSchema.extend({
    kind: z.literal("prompt"),
    promptId: z.string().min(1),
    projectId: z.string().min(1).nullable(),
    title: z.string(),
    originalText: z.string(),
    activeVersionId: z.string().min(1).nullable(),
  }),
  baseSchema.extend({
    kind: z.literal("prompt-version"),
    promptVersionId: z.string().min(1),
    promptId: z.string().min(1),
    parentVersionId: z.string().min(1).nullable(),
    label: z.string(),
    cleanRenderPrompt: z.string().nullable(),
    state: z.enum(["draft", "active", "superseded"]),
  }),
  baseSchema.extend({
    kind: z.literal("prompt-dna"),
    promptVersionId: z.string().min(1),
    dna: z.unknown(),
  }),
  dataSchema.extend({
    kind: z.literal("bank"),
    bank: z.string().min(1),
    category: z.string().min(1),
    source: z.enum(["built-in-metadata", "user"]),
  }),
  dataSchema.extend({ kind: z.literal("preset") }),
  dataSchema.extend({ kind: z.literal("character") }),
  dataSchema.extend({ kind: z.literal("creature") }),
  dataSchema.extend({ kind: z.literal("vehicle") }),
  dataSchema.extend({ kind: z.literal("reference") }),
  dataSchema.extend({ kind: z.literal("result") }),
  dataSchema.extend({ kind: z.literal("workflow") }),
  dataSchema.extend({ kind: z.literal("settings") }),
  baseSchema.extend({
    kind: z.literal("audit"),
    action: z.string().min(1),
    actorId: z.string().min(1),
    targetKind: z.enum(STUDIO_RECORD_KINDS).nullable(),
    targetId: z.string().min(1).nullable(),
    details: jsonValueSchema,
  }),
]);

export function validateStudioRecord(value: unknown): StudioRecord {
  const record = recordSchema.parse(value) as StudioRecord;
  if (record.kind === "prompt-dna") {
    const result = validatePromptDNA(record.dna);
    if (!result.value || hasValidationErrors(result.issues)) {
      throw new Error(
        `Prompt DNA storage boundary rejected record: ${result.issues
          .map((issue) => issue.message)
          .join("; ")}`,
      );
    }
    return { ...record, dna: result.value };
  }
  return record;
}

export function validateStudioSnapshot(
  value: unknown,
): StudioDatabaseSnapshot {
  const envelope = z
    .object({
      schemaVersion: z.number().int().nonnegative(),
      createdAt: z.string().datetime(),
      records: z.array(z.unknown()),
    })
    .strict()
    .parse(value);
  return {
    ...envelope,
    records: envelope.records.map(validateStudioRecord),
  };
}
