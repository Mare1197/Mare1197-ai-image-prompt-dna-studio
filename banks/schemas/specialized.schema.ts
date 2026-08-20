import { z } from "zod";
import {
  bankEntryBaseSchema,
  refineBankEntry,
  type BankEntry,
  type BankType,
} from "./bank-entry.schema";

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

export const characterDataSchema = z
  .object({
    profileType: z.string().min(1),
    adultOnly: z.boolean(),
    traits: z.array(z.string().min(1)),
  })
  .strict();

const simpleBanks = [
  "style",
  "effect",
  "combination",
  "location",
  "camera",
  "lighting",
  "palette",
  "mood",
  "material",
  "character",
  "pose",
  "preset",
  "reframing",
  "alias",
] as const;

export type SimpleBankType = (typeof simpleBanks)[number];

const simpleBankDataSchemas: Record<SimpleBankType, z.ZodTypeAny> = {
  style: z
    .object({
      family: z.string().min(1),
      hierarchy: z.enum(["primary", "secondary", "accent"]),
    })
    .strict(),
  effect: z
    .object({
      effectCategory: z.string().min(1),
      intensity: z.enum(["subtle", "moderate", "strong"]),
    })
    .strict(),
  combination: z
    .object({
      styleIds: z.array(z.string().min(1)),
      effectIds: z.array(z.string().min(1)),
    })
    .strict(),
  location: z
    .object({
      environmentType: z.string().min(1),
      spatialFeatures: z.array(z.string().min(1)),
      weatherCompatible: z.array(z.string().min(1)),
    })
    .strict(),
  camera: z
    .object({
      height: z.string().min(1),
      angle: z.string().min(1),
      framing: z.string().min(1),
      lensCharacter: z.string().optional(),
    })
    .strict(),
  lighting: z
    .object({
      system: z.string().min(1),
      direction: z.string().min(1),
      softness: z.string().min(1),
      contrast: z.string().min(1),
      colors: z.array(z.string().min(1)),
    })
    .strict(),
  palette: z
    .object({
      primary: z.string().min(1),
      secondary: z.string().min(1),
      accents: z.array(z.string().min(1)),
      saturation: z.string().min(1),
      temperature: z.string().min(1),
    })
    .strict(),
  mood: z
    .object({
      descriptors: z.array(z.string().min(1)),
      intensity: z.number().min(0).max(1),
    })
    .strict(),
  material: z
    .object({
      domain: z.enum(["vehicle", "fashion", "environment", "creature"]),
      surface: z.string().min(1),
      response: z.string().min(1),
    })
    .strict(),
  character: characterDataSchema,
  pose: z
    .object({
      subjectKinds: z.array(z.enum(["human", "creature", "vehicle"])).min(1),
      action: z.string().min(1),
      nonExplicit: z.boolean(),
    })
    .strict(),
  preset: z
    .object({
      targets: z.array(z.string().min(1)),
      values: z.record(z.string(), jsonValueSchema),
    })
    .strict(),
  reframing: z
    .object({
      trigger: z.string().min(1),
      positiveInstruction: z.string().min(1),
      priority: z.number().int().nonnegative(),
    })
    .strict(),
  alias: z
    .object({
      alias: z.string().min(1),
      targetEntryIds: z.array(z.string().min(1)).min(1),
    })
    .strict(),
};

export interface SpecializedBankEntry<
  Bank extends BankType,
  Data,
> extends BankEntry {
  bank: Bank;
  data: Data;
}

const simpleSchemas = Object.fromEntries(
  simpleBanks.map((bank) => [
    bank,
    bankEntryBaseSchema
      .extend({
        bank: z.literal(bank),
        data: simpleBankDataSchemas[bank],
      })
      .strict()
      .superRefine(refineBankEntry),
  ]),
) as unknown as Record<SimpleBankType, z.ZodTypeAny>;

export const wardrobeDataSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("garment"),
      garmentType: z.string().min(1),
      adultOnly: z.boolean(),
      editorialOnly: z.boolean(),
      layer: z.enum(["base", "top", "bottom", "outerwear", "accessory"]),
    })
    .strict(),
  z
    .object({
      kind: z.literal("lingerie"),
      garmentType: z.string().min(1),
      adultOnly: z.literal(true),
      editorialOnly: z.literal(true),
      layer: z.enum(["base", "top", "bottom", "outerwear", "accessory"]),
    })
    .strict(),
  z
    .object({
      kind: z.literal("footwear"),
      adultOnly: z.boolean(),
      silhouette: z.enum([
        "stiletto",
        "slim-pump",
        "slim-sandal",
        "slim-heeled-boot",
        "low-profile-sneaker",
        "flat-canvas",
        "slim-high-top",
        "minimal-leather",
      ]),
      soleProfile: z.enum(["thin", "standard-low"]),
    })
    .strict(),
]);

export const creatureDataSchema = z
  .object({
    creatureType: z.string().min(1),
    bodyPlan: z.string().min(1),
    scale: z.enum(["tiny", "human-scale", "large", "giant", "colossal"]),
    surfaceTags: z.array(z.string().min(1)),
    graphicGore: z.literal(false),
  })
  .strict();

export const vehicleDataSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("base-vehicle"),
      manufacturer: z.string().min(1),
      model: z.string().min(1),
      generation: z.string().nullable(),
      yearRange: z.string().nullable(),
      bodyStyle: z.string().min(1),
      generic: z.boolean(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("modification"),
      level: z.enum([
        "light",
        "moderate",
        "heavy",
        "drift-tuned",
        "track-tuned",
        "street-tuned",
        "widebody",
        "show-car",
        "custom-luxury",
        "off-road",
        "futuristic",
        "concept",
      ]),
      coherentFeatures: z.array(z.string().min(1)).min(1),
    })
    .strict(),
]);

export const wrapDataSchema = z
  .object({
    finish: z.string().min(1),
    coverage: z.enum(["full", "partial", "accent"]),
    pattern: z.string().nullable(),
  })
  .strict();

export const liveryDataSchema = z
  .object({
    pattern: z.string().min(1),
    placements: z.array(z.string().min(1)),
    fictionalSponsorsOnly: z.boolean(),
  })
  .strict();

export const decalDataSchema = z
  .object({
    decalType: z.string().min(1),
    placements: z.array(z.string().min(1)),
    textPolicy: z.enum(["none", "untrusted-user-text", "fictional-only"]),
  })
  .strict();

export const wardrobeEntrySchema = bankEntryBaseSchema
  .extend({
    bank: z.literal("wardrobe"),
    data: wardrobeDataSchema,
  })
  .strict()
  .superRefine(refineBankEntry);

export const creatureEntrySchema = bankEntryBaseSchema
  .extend({
    bank: z.literal("creature"),
    data: creatureDataSchema,
  })
  .strict()
  .superRefine(refineBankEntry);

export const vehicleEntrySchema = bankEntryBaseSchema
  .extend({
    bank: z.literal("vehicle"),
    data: vehicleDataSchema,
  })
  .strict()
  .superRefine(refineBankEntry);

export const wrapEntrySchema = bankEntryBaseSchema
  .extend({
    bank: z.literal("wrap"),
    data: wrapDataSchema,
  })
  .strict()
  .superRefine(refineBankEntry);

export const liveryEntrySchema = bankEntryBaseSchema
  .extend({
    bank: z.literal("livery"),
    data: liveryDataSchema,
  })
  .strict()
  .superRefine(refineBankEntry);

export const decalEntrySchema = bankEntryBaseSchema
  .extend({
    bank: z.literal("decal"),
    data: decalDataSchema,
  })
  .strict()
  .superRefine(refineBankEntry);

export const specializedBankSchemas: Record<BankType, z.ZodTypeAny> = {
  ...simpleSchemas,
  wardrobe: wardrobeEntrySchema,
  creature: creatureEntrySchema,
  vehicle: vehicleEntrySchema,
  wrap: wrapEntrySchema,
  livery: liveryEntrySchema,
  decal: decalEntrySchema,
};

export type WardrobeEntry = z.infer<typeof wardrobeEntrySchema>;
export type CharacterEntry = SpecializedBankEntry<
  "character",
  z.infer<typeof characterDataSchema>
>;
export type CreatureEntry = z.infer<typeof creatureEntrySchema>;
export type VehicleEntry = z.infer<typeof vehicleEntrySchema>;
export type WrapEntry = z.infer<typeof wrapEntrySchema>;
export type LiveryEntry = z.infer<typeof liveryEntrySchema>;
export type DecalEntry = z.infer<typeof decalEntrySchema>;
