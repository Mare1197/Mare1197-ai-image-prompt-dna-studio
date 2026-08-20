import { z } from "zod";

export const BANK_TYPES = [
  "style",
  "effect",
  "combination",
  "location",
  "camera",
  "lighting",
  "palette",
  "mood",
  "material",
  "wardrobe",
  "character",
  "creature",
  "vehicle",
  "wrap",
  "livery",
  "decal",
  "pose",
  "preset",
  "reframing",
  "alias",
] as const;

export type BankType = (typeof BANK_TYPES)[number];

export interface BankEntry {
  id: string;
  name: string;
  displayName: string;
  bank: BankType;
  category: string;
  subcategory?: string;
  description: string;
  promptFragment?: string;
  shortTags: string[];
  aliases: string[];
  compatibleItems: string[];
  conflictingItems: string[];
  defaultStrength?: number;
  allowedStrengthRange?: [number, number];
  lockableProperties: string[];
  randomizationWeight?: number;
  modelNotes?: Record<string, string>;
  isUserCreated: boolean;
  isFavorite: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export const bankEntryBaseSchema = z
  .object({
    id: z.string().min(1).max(256),
    name: z.string().min(1).max(256),
    displayName: z.string().min(1).max(256),
    bank: z.enum(BANK_TYPES),
    category: z.string().min(1).max(128),
    subcategory: z.string().min(1).max(128).optional(),
    description: z.string(),
    promptFragment: z.string().min(1).optional(),
    shortTags: z.array(z.string().min(1).max(64)),
    aliases: z.array(z.string().min(1).max(128)),
    compatibleItems: z.array(z.string().min(1).max(256)),
    conflictingItems: z.array(z.string().min(1).max(256)),
    defaultStrength: z.number().min(0).max(1).optional(),
    allowedStrengthRange: z
      .tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
      .optional(),
    lockableProperties: z.array(z.string().min(1).max(128)),
    randomizationWeight: z.number().min(0).max(100).optional(),
    modelNotes: z.record(z.string(), z.string()).optional(),
    isUserCreated: z.boolean(),
    isFavorite: z.boolean(),
    version: z.number().int().positive(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export function refineBankEntry(
  entry: z.infer<typeof bankEntryBaseSchema>,
  context: z.RefinementCtx,
): void {
  const range = entry.allowedStrengthRange;
  if (range && range[0] > range[1]) {
    context.addIssue({
      code: "custom",
      path: ["allowedStrengthRange"],
      message: "Strength range minimum cannot exceed maximum",
    });
  }
  if (
    range &&
    entry.defaultStrength !== undefined &&
    (entry.defaultStrength < range[0] || entry.defaultStrength > range[1])
  ) {
    context.addIssue({
      code: "custom",
      path: ["defaultStrength"],
      message: "Default strength must be inside the allowed range",
    });
  }
  if (entry.updatedAt < entry.createdAt) {
    context.addIssue({
      code: "custom",
      path: ["updatedAt"],
      message: "updatedAt cannot precede createdAt",
    });
  }
}

export const bankEntrySchema = bankEntryBaseSchema.superRefine(refineBankEntry);
