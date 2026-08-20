import { z } from "zod";
import {
  NAMED_PRESET_SIZES,
  REFERENCE_ROLES,
} from "../../shared-types/src";
import { PROMPT_DNA_SCHEMA_VERSION } from "./types";

const idSchema = z.string().min(1).max(256);
const nullableIdSchema = idSchema.nullable();
const dateTimeSchema = z.string().datetime();
const fieldPathSchema = z
  .string()
  .regex(/^\/(?:[^~/]|~0|~1)*(?:\/(?:[^~/]|~0|~1)*)*$/);
const subjectRoleSchema = z.enum(["primary", "secondary", "background"]);
const bankEntryIdSchema = idSchema;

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

const weightedBankSelectionSchema = z
  .object({
    entryId: bankEntryIdSchema,
    strength: z.number().min(0).max(1),
    priority: z.number().int().min(0),
  })
  .strict();

const poseSchema = z
  .object({
    entryId: nullableIdSchema,
    description: z.string().nullable(),
    action: z.string().nullable(),
  })
  .strict();

const garmentSchema = z
  .object({
    entryId: bankEntryIdSchema,
    layer: z.enum(["base", "top", "bottom", "outerwear", "accessory"]),
    editorialAdultOnly: z.boolean(),
    notes: z.array(z.string()),
  })
  .strict();

const footwearSchema = z
  .object({
    entryId: bankEntryIdSchema,
    silhouette: z.enum([
      "heel",
      "low-profile-sneaker",
      "flat",
      "other-allowed",
    ]),
    soleProfile: z.enum(["thin", "standard-low"]),
    color: z.string().nullable(),
    materialId: nullableIdSchema,
  })
  .strict();

const humanSchema = z
  .object({
    id: idSchema,
    kind: z.literal("human"),
    role: subjectRoleSchema,
    identity: z
      .object({
        profileId: nullableIdSchema,
        name: z.string().nullable(),
        description: z.string().nullable(),
      })
      .strict(),
    adultStatus: z.enum(["adult-confirmed", "minor", "unknown"]),
    appearance: z
      .object({
        agePresentation: z.string().nullable(),
        hair: z.string().nullable(),
        features: z.array(z.string()),
      })
      .strict(),
    wardrobe: z
      .object({
        outfitId: nullableIdSchema,
        garments: z.array(garmentSchema),
        stylingNotes: z.array(z.string()),
      })
      .strict(),
    footwear: footwearSchema.nullable(),
    pose: poseSchema.nullable(),
    styleSelections: z.array(weightedBankSelectionSchema),
  })
  .strict();

const creatureSchema = z
  .object({
    id: idSchema,
    kind: z.literal("creature"),
    role: subjectRoleSchema,
    identity: z
      .object({
        profileId: nullableIdSchema,
        name: z.string().nullable(),
        creatureType: z.string().min(1),
        description: z.string().nullable(),
      })
      .strict(),
    anatomy: z
      .object({
        bodyPlan: z.string().nullable(),
        traits: z.array(z.string()),
      })
      .strict(),
    scale: z
      .object({
        label: z.enum(["tiny", "human-scale", "large", "giant", "colossal"]),
        relativeTo: z.string().nullable(),
      })
      .strict()
      .nullable(),
    surface: z
      .object({
        materialIds: z.array(bankEntryIdSchema),
        description: z.string().nullable(),
      })
      .strict()
      .nullable(),
    pose: poseSchema.nullable(),
    styleSelections: z.array(weightedBankSelectionSchema),
  })
  .strict();

const vehicleSchema = z
  .object({
    id: idSchema,
    role: subjectRoleSchema,
    baseVehicle: z
      .object({
        bankEntryId: nullableIdSchema,
        manufacturer: z.string(),
        model: z.string(),
        generation: z.string().nullable(),
        yearRange: z.string().nullable(),
        userCreated: z.boolean(),
      })
      .strict(),
    modification: z
      .object({
        level: z.enum([
          "stock",
          "street-tuned",
          "drift-tuned",
          "track-tuned",
          "widebody",
          "show-car",
          "heavily-modified",
          "custom-luxury",
          "futuristic",
        ]),
        bodyKitId: nullableIdSchema,
        aeroIds: z.array(bankEntryIdSchema),
        stance: z.string().nullable(),
        notes: z.array(z.string()),
      })
      .strict(),
    wheels: z
      .object({
        entryId: nullableIdSchema,
        description: z.string().nullable(),
        color: z.string().nullable(),
      })
      .strict()
      .nullable(),
    paint: z
      .object({
        entryId: nullableIdSchema,
        color: z.string().nullable(),
        finish: z.string().nullable(),
      })
      .strict()
      .nullable(),
    wrap: z
      .object({
        entryId: nullableIdSchema,
        description: z.string().nullable(),
        coverage: z.enum(["full", "partial", "accent"]),
      })
      .strict()
      .nullable(),
    livery: z
      .object({
        entryId: nullableIdSchema,
        description: z.string().nullable(),
        placement: z.array(z.string()),
      })
      .strict()
      .nullable(),
    decals: z.array(
      z
        .object({
          id: idSchema,
          entryId: nullableIdSchema,
          description: z.string().nullable(),
          placement: z.string(),
        })
        .strict(),
    ),
    styleSelections: z.array(weightedBankSelectionSchema),
  })
  .strict();

const describedBankDnaSchema = z
  .object({
    entryId: nullableIdSchema,
    description: z.string().nullable(),
    details: z.array(z.string()),
  })
  .strict();

const addressSchema = z.discriminatedUnion("scope", [
  z
    .object({
      scope: z.literal("document"),
      path: fieldPathSchema,
    })
    .strict(),
  z
    .object({
      scope: z.literal("human"),
      id: idSchema,
      path: fieldPathSchema,
    })
    .strict(),
  z
    .object({
      scope: z.literal("creature"),
      id: idSchema,
      path: fieldPathSchema,
    })
    .strict(),
  z
    .object({
      scope: z.literal("vehicle"),
      id: idSchema,
      path: fieldPathSchema,
    })
    .strict(),
]);

const normalizedRectSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().positive().max(1),
    height: z.number().positive().max(1),
  })
  .strict()
  .superRefine((rect, context) => {
    if (rect.x + rect.width > 1 || rect.y + rect.height > 1) {
      context.addIssue({
        code: "custom",
        message: "Normalized rectangle must remain within image bounds",
      });
    }
  });

export const promptDNASchema = z
  .object({
    schemaVersion: z.literal(PROMPT_DNA_SCHEMA_VERSION),
    id: idSchema,
    projectId: nullableIdSchema,
    goal: z
      .object({
        title: z.string(),
        intent: z.string(),
        audience: z.string().nullable(),
        usage: z.string().nullable(),
        priorities: z.array(
          z
            .object({
              id: idSchema,
              label: z.string().min(1),
              priority: z.number().int().min(0),
            })
            .strict(),
        ),
      })
      .strict(),
    originalPrompt: z.string(),
    activeVersionId: nullableIdSchema,
    humans: z.array(humanSchema),
    creatures: z.array(creatureSchema),
    vehicles: z.array(vehicleSchema),
    environment: describedBankDnaSchema.nullable(),
    camera: describedBankDnaSchema
      .extend({
        lens: z.string().nullable(),
        angle: z.string().nullable(),
      })
      .strict()
      .nullable(),
    composition: describedBankDnaSchema
      .extend({ framing: z.string().nullable() })
      .strict()
      .nullable(),
    lighting: describedBankDnaSchema
      .extend({
        direction: z.string().nullable(),
        contrast: z.string().nullable(),
      })
      .strict()
      .nullable(),
    palette: describedBankDnaSchema
      .extend({ colors: z.array(z.string()) })
      .strict()
      .nullable(),
    mood: describedBankDnaSchema.nullable(),
    styles: z.array(weightedBankSelectionSchema),
    effects: z.array(weightedBankSelectionSchema),
    materials: z.array(weightedBankSelectionSchema),
    references: z.array(
      z
        .object({
          referenceId: idSchema,
          roles: z.array(z.enum(REFERENCE_ROLES)),
          priority: z.number().int().min(0),
          weight: z.number().min(0).max(1),
          crop: normalizedRectSchema.nullable(),
          focusRegions: z.array(normalizedRectSchema),
          state: z.enum(["include", "ignore"]),
          locked: z.boolean(),
          notes: z.string(),
          populatedTargets: z.array(addressSchema),
        })
        .strict(),
    ),
    positiveReframing: z.array(
      z
        .object({
          id: idSchema,
          sourceRuleId: idSchema,
          originalRestriction: z.string(),
          positiveInstruction: z.string(),
          status: z.enum(["proposed", "accepted", "rejected"]),
        })
        .strict(),
    ),
    directives: z.array(
      z
        .object({
          id: idSchema,
          target: addressSchema,
          lock: z.enum(["none", "approximate", "exact"]),
          change: z.enum(["preserve", "flexible", "regenerate"]),
          randomization: z.enum(["disabled", "allowed", "required"]),
          priority: z.number().int().min(0),
          expectedValueHash: z
            .string()
            .regex(/^[0-9a-f]{64}$/)
            .nullable(),
          reason: z.string().nullable(),
        })
        .strict(),
    ),
    requestedChanges: z.array(
      z
        .object({
          id: idSchema,
          scope: z.array(addressSchema),
          instruction: z.string().min(1),
          mode: z.enum(["change-only", "prefer", "explore"]),
          status: z.enum(["pending", "applied", "rejected"]),
          createdAt: dateTimeSchema,
        })
        .strict(),
    ),
    exclusions: z.array(
      z
        .object({
          id: idSchema,
          target: addressSchema.nullable(),
          kind: z.enum(["bank-entry", "category", "term", "property"]),
          value: z.string().min(1),
          source: z.enum(["user", "policy", "compatibility"]),
          hard: z.boolean(),
        })
        .strict(),
    ),
    variation: z
      .object({
        parentDnaId: idSchema,
        parentVersionId: nullableIdSchema,
        branchName: z.string().min(1),
        variationNumber: z.number().int().positive(),
        changed: z.array(addressSchema),
        preserved: z.array(addressSchema),
        locked: z.array(addressSchema),
      })
      .strict()
      .nullable(),
    modelAdapter: z
      .object({
        adapterId: z.enum([
          "universal",
          "chatgpt-images",
          "nano-banana-pro",
        ]),
        modelId: z.string().nullable(),
      })
      .strict()
      .nullable(),
    outputSettings: z
      .object({
        presetSize: z.enum(NAMED_PRESET_SIZES),
        outputCount: z.number().int().min(1).max(16),
        promptMode: z.enum(["concise", "detailed"]),
      })
      .strict(),
    extensions: z.record(
      z.string().regex(/^[a-z][a-z0-9-]*:[A-Za-z0-9._-]+$/),
      jsonValueSchema,
    ),
    createdAt: dateTimeSchema,
    updatedAt: dateTimeSchema,
  })
  .strict();

export const legacyPromptDNAV0Schema = z
  .object({
    schemaVersion: z.literal(0),
    id: idSchema,
    projectId: nullableIdSchema.optional(),
    originalPrompt: z.string(),
    goal: z
      .object({
        title: z.string().optional(),
        intent: z.string().optional(),
      })
      .strict()
      .optional(),
    createdAt: dateTimeSchema,
    updatedAt: dateTimeSchema,
  })
  .strict();
